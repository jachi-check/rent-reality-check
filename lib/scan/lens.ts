import { type Frame, REACH } from "./frame.ts";
import type { Axes, Vec } from "./pose.ts";

/** 밝기 그림의 칸 수 */
export const DIM_COLS = 73, DIM_ROWS = 98;
const LENSES = Array.from({ length: 19 }, (_, i) => 0.35 + i * 0.025), STEP = 0.025;
/** 사진이 모자라 재지 못할 때 쓰는 값 */
export const USUAL_LENS = 0.62;

/** 화각을 재려고 사진을 작은 밝기 그림(로그)으로 줄인다. px는 RGBA다. */
export function dimmed(px: Uint8ClampedArray, width: number, height: number): Float32Array {
  const out = new Float32Array(DIM_COLS * DIM_ROWS);
  for (let row = 0; row < DIM_ROWS; row++) for (let col = 0; col < DIM_COLS; col++) {
    const left = Math.floor((col * width) / DIM_COLS), top = Math.floor((row * height) / DIM_ROWS);
    let sum = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const at = (Math.min(height - 1, top + j) * width + Math.min(width - 1, left + i)) * 4;
      sum += 0.3 * px[at]! + 0.59 * px[at + 1]! + 0.11 * px[at + 2]!;
    }
    out[row * DIM_COLS + col] = Math.log(sum / 16 + 8);
  }
  return out;
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 길이는 휴대폰에서 천장까지가 1이고, 벽은 몸을 둘러싼 둥근 벽으로 어림한다. */
const AWAY = 1.9, ARM = REACH / 0.87;
/** 겹쳐 볼 사진과 휴대폰이 있던 자리 */
type View = Axes & { dim: Float32Array; x: number; y: number };
const viewsOf = (frames: Frame[]): View[] => frames.filter(({ axes, extra }) => !extra && axes.ahead[2] > -0.2).map(({ axes, dim }) => {
  const flat = Math.hypot(axes.ahead[0], axes.ahead[1]);
  return { ...axes, dim, x: (ARM * axes.ahead[0]) / flat, y: (ARM * axes.ahead[1]) / flat };
});
/** 겹치는 곳이 있을 만큼 가깝고, 견줄 것이 있을 만큼 다른 쪽을 본 두 사진인지 */
const areNear = (a: View, b: View) => { const facing = dot(a.ahead, b.ahead); return facing > 0.83 && facing < 0.99; };
/** 이 화각으로 a를 b에 겹쳤을 때 두 사진의 밝기가 얼마나 같이 움직이는지(상관 계수). 겹친 곳이 좁거나 밋밋하면 null이다. */
function overlap(a: View, b: View, lens: number): number | null {
  const focal = lens * DIM_ROWS;
  let n = 0, sumA = 0, sumB = 0, sumAA = 0, sumBB = 0, sumAB = 0;
  for (let row = 0; row < DIM_ROWS; row += 2) for (let col = 0; col < DIM_COLS; col += 2) {
    const p = (col + 0.5 - DIM_COLS / 2) / focal, q = (DIM_ROWS / 2 - row - 0.5) / focal;
    const vx = a.right[0] * p + a.up[0] * q + a.ahead[0], vy = a.right[1] * p + a.up[1] * q + a.ahead[1], vz = a.right[2] * p + a.up[2] * q + a.ahead[2];
    const flat = Math.hypot(vx, vy), ux = vx / flat, uy = vy / flat, along = ux * a.x + uy * a.y;
    let t = -along + Math.sqrt(along * along + AWAY * AWAY - ARM * ARM);
    if ((vz / flat) * t > 1) t = flat / vz;
    // a의 점을 b의 사진으로 옮긴다
    const x = a.x + ux * t - b.x, y = a.y + uy * t - b.y, z = (vz / flat) * t, depth = x * b.ahead[0] + y * b.ahead[1] + z * b.ahead[2];
    if (depth < 0.1) continue;
    const u = DIM_COLS / 2 - 0.5 + (focal * (x * b.right[0] + y * b.right[1] + z * b.right[2])) / depth;
    const v = DIM_ROWS / 2 - 0.5 - (focal * (x * b.up[0] + y * b.up[1] + z * b.up[2])) / depth;
    if (!(u >= 0 && u < DIM_COLS - 1.01 && v >= 0 && v < DIM_ROWS - 1.01)) continue;
    const i = Math.floor(u), j = Math.floor(v), s = u - i, r = v - j, w = b.dim, at = j * DIM_COLS + i;
    const lightB = (w[at]! * (1 - s) + w[at + 1]! * s) * (1 - r) + (w[at + DIM_COLS]! * (1 - s) + w[at + DIM_COLS + 1]! * s) * r;
    const lightA = a.dim[row * DIM_COLS + col]!;
    n++; sumA += lightA; sumB += lightB; sumAA += lightA * lightA; sumBB += lightB * lightB; sumAB += lightA * lightB;
  }
  if (n < 210) return null;
  const varA = sumAA - (sumA * sumA) / n, varB = sumBB - (sumB * sumB) / n;
  return varA < 1 || varB < 1 ? null : (sumAB - (sumA * sumB) / n) / Math.sqrt(varA * varB);
}

/** 초점 거리가 사진의 긴 쪽의 몇 배인지. 기기가 알려 주지 않으므로, 이웃한 사진 두 장을 방향 센서대로 겹쳤을 때 가장 잘 포개지는 값을 찾는다. near를 주면 그 언저리만 본다. */
export function lensFrom(frames: Frame[], near?: number): number {
  const lenses = near ? LENSES.filter((lens) => Math.abs(lens - near) < 0.06) : LENSES;
  const views = viewsOf(frames), pairs = views.flatMap((a) => views.filter((b) => a !== b && areNear(a, b)).map((b) => [a, b] as const));
  /** 이 화각으로 겹쳤을 때 상관 계수의 평균 */
  const match = (lens: number) => {
    const list = pairs.map(([a, b]) => overlap(a, b, lens)).filter((r) => r !== null);
    return list.length > 3 ? list.reduce((sum, r) => sum + r, 0) / list.length : -1;
  };

  const scores = lenses.map(match), top = Math.max(...scores), i = scores.indexOf(top);
  if (top < 0.3) return near ?? USUAL_LENS;
  // 이웃한 두 값까지 이은 포물선의 꼭대기
  const before = scores[i - 1] ?? -1, after = scores[i + 1] ?? -1;
  return lenses[i]! + (before > -1 && after > -1 ? (before - after) / (2 * (before + after - 2 * top)) : 0) * STEP;
}

/** 사진을 땅에 세운 채 오른쪽으로 by도 돌려 놓는다. */
function turned(view: View, by: number): View {
  const cos = Math.cos((by * Math.PI) / 180), sin = Math.sin((by * Math.PI) / 180), spin = ([x, y, z]: Vec): Vec => [x * cos + y * sin, y * cos - x * sin, z], [x, y] = spin([view.x, view.y, 0]);
  return { ...view, right: spin(view.right), up: spin(view.up), ahead: spin(view.ahead), x, y };
}
/** 이웃한 사진끼리 방향 센서대로 이어지지 않는지. 영상이 센서보다 몇 초 늦게 오면 사진이 엉뚱한 벽에 놓여서 넓이가 크게 틀리는데, 벽과 문의 선만 봐서는 알 수 없다. 8~40도 돌려 놓아야 훨씬 잘 겹치는 쌍이 둘 이상이면 그렇게 본다. 벽이 밋밋해서 견줄 수 없는 쌍은 뺀다. */
export function isAskew(frames: Frame[]): boolean {
  const lens = frames[0]!.focal / frames[0]!.height, turns = Array.from({ length: 9 }, (_, i) => 8 + i * 4).flatMap((by) => [by, -by]);
  const views = viewsOf(frames).toSorted((a, b) => Math.atan2(a.x, a.y) - Math.atan2(b.x, b.y));
  return views.filter((a, i) => {
    const b = views[(i + 1) % views.length]!, told = overlap(a, b, lens);
    return told !== null && areNear(a, b) && turns.some((by) => (overlap(a, turned(b, by), lens) ?? -1) > told + 0.3);
  }).length > 1;
}
