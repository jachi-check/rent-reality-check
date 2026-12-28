import type { Axes, Vec } from "./lay.ts";

/** 카메라 화면 한 장을 작게 줄여 모서리의 세기만 남긴 것. axes는 그때 휴대폰이 향한 쪽 */
export type Still = { edges: Float32Array; w: number; h: number; axes: Axes };

/** 밝기가 바뀌는 곳만 남긴다. 천장 조명 하나가 결과를 정하지 않게 세기에 끝을 둔다. */
export function edgesOf({ data, width: w, height: h }: { data: Uint8ClampedArray; width: number; height: number }): Float32Array {
  const edges = new Float32Array(w * h), grey = (x: number, y: number) => { const i = (y * w + x) * 4; return (data[i]! + data[i + 1]! + data[i + 2]!) / 3; };
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) edges[y * w + x] = Math.min(40, Math.hypot(grey(x + 1, y) - grey(x - 1, y), grey(x, y + 1) - grey(x, y - 1)));
  return edges;
}

const RAD = Math.PI / 180;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 휴대폰을 위로 pitch도, 오른쪽으로 yaw도 더 돌린 쪽 */
function turned({ right, up, ahead }: Axes, pitch: number, yaw: number): Axes {
  const [c, s, cy, sy] = [Math.cos(pitch * RAD), Math.sin(pitch * RAD), Math.cos(yaw * RAD), Math.sin(yaw * RAD)];
  const mix = (a: Vec, m: number, b: Vec, n: number): Vec => [a[0] * m + b[0] * n, a[1] * m + b[1] * n, a[2] * m + b[2] * n];
  const about = ([x, y, z]: Vec): Vec => [x * cy + y * sy, y * cy - x * sy, z];
  return { right: about(right), up: about(mix(up, c, ahead, -s)), ahead: about(mix(ahead, c, up, s)) };
}

/** 초점 거리가 f일 때 b의 화면을 a의 화면에 포갠 정도. match는 상관 계수이고, sure는 겹친 넓이까지 친 값이다. 좁게 겹치면 우연히도 잘 맞아서 sure로 고른다. */
function overlap(a: Still, to: Axes, b: Still, from: Axes, f: number) {
  const turn = [to.right, to.up, to.ahead].map((t) => [from.right, from.up, from.ahead].map((d) => dot(t, d))) as [Vec, Vec, Vec];
  const [[m0, m1, m2], [m3, m4, m5], [m6, m7, m8]] = turn;
  let n = 0, p = 0, q = 0, pp = 0, qq = 0, pq = 0;
  for (let y = 2; y < b.h - 1; y += 3) for (let x = 2; x < b.w - 1; x += 3) {
    const dx = (x + 0.5 - b.w / 2) / f, dy = (b.h / 2 - y - 0.5) / f, z = m6 * dx + m7 * dy + m8;
    if (z < 0.1) continue;
    const ax = Math.floor(a.w / 2 + (f * (m0 * dx + m1 * dy + m2)) / z), ay = Math.floor(a.h / 2 - (f * (m3 * dx + m4 * dy + m5)) / z);
    if (ax < 1 || ay < 1 || ax >= a.w - 1 || ay >= a.h - 1) continue;
    const u = a.edges[ay * a.w + ax]!, v = b.edges[y * b.w + x]!;
    n++; p += u; q += v; pp += u * u; qq += v * v; pq += u * v;
  }
  const match = Math.max(0, Math.min(0.999, (n * pq - p * q) / Math.sqrt((n * pp - p * p) * (n * qq - q * q) + 1e-6)));
  return { match, sure: -n * Math.log(1 - match * match) };
}
/** 도는 동안 방위가 조금 밀릴 수 있어서 4도까지 돌려 보며 가장 잘 포개지는 때를 찾는다. */
const best = (a: Still, to: Axes, b: Still, from: Axes, f: number) => [-4, -2, 0, 2, 4].map((yaw) => overlap(a, to, b, turned(from, 0, yaw), f)).reduce((x, y) => (y.sure > x.sure ? y : x));

/** 찾아볼 긴 쪽 화각(도) */
const [NARROW, WIDE] = [54, 102];
/**
 * 한자리에서 바닥 선(low)부터 천장 선(top)까지 고개를 든 화면들이 가장 잘 이어지는 초점 거리를 화면 긴 쪽의 몇 배인지로 낸다. 화각은 기기마다 다른데 브라우저가 알려 주지 않는다. 이어지지 않으면 null이다.
 * mid는 고개를 드는 중간의 화면이다. 움직이는 동안에는 센서와 카메라의 때가 어긋나서, 그때의 기울기는 어림으로만 쓰고 화면으로 다시 찾는다.
 */
export function fitLens(low: Still, mid: Still, top: Still): number | null {
  let found = { sure: 0, match: 0, wide: 0, late: 0 };
  const search = (wides: number[], lates: number[]) => {
    for (const wide of wides) {
      const f = Math.max(low.w, low.h) / 2 / Math.tan((wide / 2) * RAD), whole = best(low, low.axes, top, top.axes, f);
      for (const late of lates) {
        const at = turned(mid.axes, late, 0), one = best(low, low.axes, mid, at, f), two = best(top, top.axes, mid, at, f);
        const sure = one.sure + two.sure + whole.sure;
        if (sure > found.sure) found = { sure, match: Math.max(whole.match, Math.min(one.match, two.match)), wide, late };
      }
    }
  };
  const steps = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
  search(steps(NARROW, WIDE, 3), steps(-12, 12, 2));
  search(steps(found.wide - 2, found.wide + 2, 1), steps(found.late - 1, found.late + 1, 1));
  if (found.match < 0.4 || found.wide <= NARROW || found.wide >= WIDE) return null;
  return 1 / 2 / Math.tan((found.wide / 2) * RAD);
}
