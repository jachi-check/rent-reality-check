import { type Frame, REACH } from "./frame.ts";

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

type Vec = readonly [number, number, number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 초점 거리가 사진의 긴 쪽의 몇 배인지. 기기가 알려 주지 않으므로, 이웃한 사진 두 장을 방향 센서대로 겹쳤을 때 가장 잘 포개지는 값을 찾는다. near를 주면 그 언저리만 본다. */
export function lensFrom(frames: Frame[], near?: number): number {
  // 길이는 휴대폰에서 천장까지가 1이고, 벽은 몸을 둘러싼 둥근 벽으로 어림한다
  const away = 1.9, reach = REACH / 0.87;
  const lenses = near ? LENSES.filter((lens) => Math.abs(lens - near) < 0.06) : LENSES;
  const shots = frames.filter(({ axes, extra }) => !extra && axes.ahead[2] > -0.2).map(({ axes, dim }) => {
    const flat = Math.hypot(axes.ahead[0], axes.ahead[1]);
    return { ...axes, dim, x: (reach * axes.ahead[0]) / flat, y: (reach * axes.ahead[1]) / flat };
  });
  const pairs = shots.flatMap((a) => shots.filter((b) => { const facing = dot(a.ahead, b.ahead); return a !== b && facing > 0.83 && facing < 0.99; }).map((b) => [a, b] as const));

  /** 이 화각으로 겹쳤을 때 두 사진의 밝기가 얼마나 같이 움직이는지(상관 계수의 평균) */
  const match = (lens: number) => {
    const focal = lens * DIM_ROWS;
    let total = 0, counted = 0;
    for (const [a, b] of pairs) {
      let n = 0, sumA = 0, sumB = 0, sumAA = 0, sumBB = 0, sumAB = 0;
      for (let row = 0; row < DIM_ROWS; row += 2) for (let col = 0; col < DIM_COLS; col += 2) {
        const p = (col + 0.5 - DIM_COLS / 2) / focal, q = (DIM_ROWS / 2 - row - 0.5) / focal;
        const vx = a.right[0] * p + a.up[0] * q + a.ahead[0], vy = a.right[1] * p + a.up[1] * q + a.ahead[1], vz = a.right[2] * p + a.up[2] * q + a.ahead[2];
        const flat = Math.hypot(vx, vy), ux = vx / flat, uy = vy / flat, along = ux * a.x + uy * a.y;
        let t = -along + Math.sqrt(along * along + away * away - reach * reach);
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
      if (n < 210) continue;
      const varA = sumAA - (sumA * sumA) / n, varB = sumBB - (sumB * sumB) / n;
      if (varA < 1 || varB < 1) continue;
      total += (sumAB - (sumA * sumB) / n) / Math.sqrt(varA * varB);
      counted++;
    }
    return counted > 3 ? total / counted : -1;
  };

  const scores = lenses.map(match), top = Math.max(...scores), i = scores.indexOf(top);
  if (top < 0.3) return near ?? USUAL_LENS;
  // 이웃한 두 값까지 이은 포물선의 꼭대기
  const before = scores[i - 1] ?? -1, after = scores[i + 1] ?? -1;
  return lenses[i]! + (before > -1 && after > -1 ? (before - after) / (2 * (before + after - 2 * top)) : 0) * STEP;
}
