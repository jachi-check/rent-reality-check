import { CEILING } from "./pose.ts";
import { DOOR, edgesIn, type Edge, type Frame, rayAt, REACH, WINDOW } from "./frame.ts";

/** AI가 가른 벽, 바닥, 천장으로 방의 평면도를 낸다. 벽끼리 직각이라고만 보고 벽의 수는 정하지 않아서 꺾인 방도 그려진다. 선 자리가 원점이고 길이는 m다. */
export type Point = [x: number, y: number];
export type Wall = {
  /** 바깥을 향하는 쪽과, 선 자리에서 벽까지의 거리(m) */
  normal: Point; away: number;
  /** 천장이 낮아서 멀어 보인 비율. 1이면 다른 벽과 천장 높이가 같다. */
  lower: number;
};
export type Opening = { name: "창" | "문"; /** 방 안에서 본 방향의 범위(라디안) */ from: number; to: number };
export type Plan = {
  /** 시계 방향으로 도는 모서리. walls의 i번째 벽이 i번째 모서리에서 다음 모서리까지다. */
  corners: Point[];
  walls: Wall[];
  /** ㎡ */
  area: number;
  /** 방의 벽이 북쪽에서 돌아간 각도(라디안) */
  tilt: number;
  /** 휴대폰을 든 높이(m)와, 그것을 잰 바닥 선이 보인 방향의 수. 0이면 재지 못해서 보통 높이로 본 것이다. door면 문의 천장 선과 바닥 선을 한 사진에서 보고 재서 믿을 만하다. */
  held: number; floors: number; door: boolean;
  openings: Opening[];
  /** 찾은 벽과 맞는 점의 비율(0~1) */
  known: number;
  /** 다음에 찾을 때 여기서 시작하게 건네는 값 */
  shape: Shape;
};
/** 사람이 고른 모양 */
export type Choice = "네모" | "꺾임";

/** 찾고 있는 방. 한 번에 한 값씩 움직여 보므로 숫자만 납작하게 둔다. */
export type Shape = {
  /** 선 자리에서 네 벽까지(m) */
  right: number; top: number; left: number; bottom: number;
  tilt: number;
  /** 천장 높이와 휴대폰을 든 높이(m) */
  high: number; held: number;
  /** 안으로 들어온 모서리(CORNERS의 번호, 없으면 -1)와 그 가로세로 */
  dent: number; dentX: number; dentY: number;
  /** 한쪽 구역의 천장이 한 단 낮을 때 멀어 보이는 비율(로그), 그쪽 벽(SIDES의 번호), 벽에서부터의 깊이. low가 0이면 없다. */
  low: number; lowSide: number; lowDeep: number;
  /** 모서리를 비스듬히 자른 벽 둘의 방향과 거리. 거리가 0이면 없다. */
  turnA: number; awayA: number; turnB: number; awayB: number;
  /** 벽에서 바깥으로 네모나게 파인 곳(통로, 움푹한 부엌) 둘. 어느 벽인지(SIDES의 번호), 그 벽을 따라 어디서 어디까지인지, 벽에서부터의 깊이. 깊이가 0이면 없다. */
  nookA: number; fromA: number; toA: number; deepA: number; nookB: number; fromB: number; toB: number; deepB: number;
};

const RAD = Math.PI / 180, FULL = Math.PI * 2;
/** 한 바퀴를 나누는 칸 */
const BINS = 120;
const SIDES = ["right", "top", "left", "bottom"] as const, CORNERS = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
const CUTS = [["turnA", "awayA"], ["turnB", "awayB"]] as const;
const NOOKS = [["nookA", "fromA", "toA", "deepA"], ["nookB", "fromB", "toB", "deepB"]] as const;
const LENGTHS = [...SIDES, "dentX", "dentY", "lowDeep", "awayA", "awayB", "fromA", "toA", "deepA", "fromB", "toB", "deepB"] as const;
/** 벽 하나나 구역의 천장이 낮은 것, 한 번 꺾인 것, 비스듬한 벽이 있는 것, 벽이 움푹 파인 것을 인정하려면 설명되는 점이 이 값(비율)보다 더 늘어야 한다. */
const BEND = 0.06, STEP = 0.05, ZONE = 0.05, SLANT = 0.05, NOOK = 0.04;
/** 보통 휴대폰을 드는 높이(m) */
const EYE = 1.45;

const binOf = (turn: number) => Math.floor(((((turn % FULL) + FULL) % FULL) / FULL) * BINS) % BINS;
const median = (list: number[]) => { const s = list.toSorted((a, b) => a - b); return (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2; };
const cross = (corners: Point[]) => corners.reduce((sum, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]!; return sum + x * v - u * y; }, 0);

/** 방향마다 하나씩, 천장 선과 바닥 선을 따로 모은 점 */
type Spot = {
  ceiling: boolean; door: boolean; across: number; tall: number; x: number; y: number;
  /** 휴대폰이 있는 자리 */
  fromX: number; fromY: number;
  /** 천장이나 바닥까지의 높이를 1로 본 거리의 로그 */
  far: number;
  /** AI 선은 각도로 1.5도쯤 흔들리므로, 눈높이에 가까운 선일수록 거리의 오차가 크다. */
  soft: number;
};
const spotOf = ({ kind, door, across, tall, turn, reach, front }: Edge): Spot => ({ ceiling: kind === "ceiling", door, across, tall, x: Math.sin(turn), y: Math.cos(turn), fromX: REACH * Math.sin(front), fromY: REACH * Math.cos(front), far: Math.log(reach), soft: 0.05 + 0.026 * (reach + 1 / reach) });
function spotsOf(edges: Edge[]): Spot[] {
  const bins = Array.from({ length: BINS * 2 }, (): Edge[] => []);
  for (const edge of edges) bins[(edge.kind === "ceiling" ? 0 : BINS) + binOf(edge.turn)]!.push(edge);
  return bins.filter((bin) => bin.length).map((bin) => {
    // 문의 천장 선까지 한 사진에 보인 것, 문 아래의 선, 나머지 순서로 있는 것만 본다. 뚜렷한 만큼 무게를 둔 가운데 값이다
    const doors = bin.filter(({ door }) => door), whole = doors.filter(({ across }) => across), sorted = (whole.length ? whole : doors.length ? doors : bin).toSorted((a, b) => a.reach - b.reach), half = sorted.reduce((sum, e) => sum + e.sure, 0) / 2;
    let sum = 0;
    return spotOf(sorted.find((e) => (sum += e.sure) >= half) ?? sorted.at(-1)!);
  });
}

/** 점이 벽에서 soft만큼 벗어나면 반쯤 틀린 것으로 본다. */
const badness = (off: number, soft: number) => (off * off) / (off * off + soft * soft);

/** 움푹 파인 곳마다 벽을 따라 어디서 어디까지인지. 벽 끝에 거의 닿으면 끝까지 파인 것으로 본다. */
const nooksOf = (s: Shape) => NOOKS.flatMap(([on, a, b, far], i) => {
  if (!s[far]) return [];
  const side = s[on], flat = side % 2, sign = side < 2 ? 1 : -1;
  let low = -(flat ? s.left : s.bottom), top = flat ? s.right : s.top;
  if (s.dent >= 0) {
    const [sx, sy] = CORNERS[s.dent]!, size = flat ? s.dentX : s.dentY;
    if ((flat ? sy : sx) === sign) { if ((flat ? sx : sy) > 0) top -= size; else low += size; }
  }
  return [{ side, flat, sign, from: s[a] < low + 0.3 ? low : s[a], to: s[b] > top - 0.3 ? top : s[b], deep: s[far], first: 8 + i * 3 }];
});

/** 자리 (fromX, fromY)에서 (x, y) 쪽을 보면 닿는 거리와 벽. 벽 번호는 SIDES의 0~3, 안으로 들어온 모서리의 두 벽 4와 5, 비스듬한 벽 6과 7, 움푹 파인 곳마다 안쪽 벽과 옆의 두 벽 8~10과 11~13이다. */
function look(s: Shape, x: number, y: number, fromX = 0, fromY = 0, nooks = nooksOf(s)): [away: number, wall: number] {
  const a = x > 0 ? (s.right - fromX) / x : -(s.left + fromX) / x, b = y > 0 ? (s.top - fromY) / y : -(s.bottom + fromY) / y;
  let away = a < b ? a : b, wall = a < b ? (x > 0 ? 0 : 2) : y > 0 ? 1 : 3;
  if (s.dent >= 0) {
    const [sx, sy] = CORNERS[s.dent]!, dx = sx * x, dy = sy * y;
    const px = (sx > 0 ? s.right : s.left) - s.dentX - sx * fromX, py = (sy > 0 ? s.top : s.bottom) - s.dentY - sy * fromY;
    const p = px <= 0 ? 0 : dx > 0 ? px / dx : Infinity, q = py <= 0 ? 0 : dy > 0 ? py / dy : Infinity, t = Math.max(p, q);
    if (t > 0 && t < away && t * dx >= px - 1e-9 && t * dy >= py - 1e-9) { away = t; wall = p > q ? 4 : 5; }
  }
  CUTS.forEach(([turn, far], i) => {
    if (!s[far]) return;
    const east = Math.sin(s[turn]), north = Math.cos(s[turn]), toward = east * x + north * y, t = (s[far] - east * fromX - north * fromY) / toward;
    if (toward > 0 && t < away) { away = t; wall = 6 + i; }
  });
  for (const { side, flat, sign, from, to, deep, first } of nooks) {
    const [out, along, start] = flat ? [y * sign, x, fromX] : [x * sign, y, fromY], at = start + away * along;
    if (wall !== side || at <= from || at >= to) continue;
    const back = away + deep / out, edge = along ? ((along > 0 ? to : from) - start) / along : Infinity;
    [away, wall] = back < edge ? [back, first] : [edge, along > 0 ? first + 2 : first + 1];
    break;
  }
  return [Math.max(0.05, away), wall];
}

/** 비스듬한 벽이 네모의 모서리를 0.15m 넘게 자르고, 네모의 벽과 12도 넘게 기울었는지 */
const cutsCorner = (s: Shape, turn: number, away: number) => away > 0.3 && Math.abs(Math.sin(2 * turn)) > 0.4
  && Math.abs(Math.sin(turn)) * (Math.sin(turn) > 0 ? s.right : s.left) + Math.abs(Math.cos(turn)) * (Math.cos(turn) > 0 ? s.top : s.bottom) - away > 0.15;
/** 사람이 서서 찍은 방으로 있을 수 있는 모양인지 */
function possible(s: Shape): boolean {
  if (s.awayA && !cutsCorner(s, s.turnA, s.awayA)) return false;
  if (s.awayB && (!cutsCorner(s, s.turnB, s.awayB) || Math.cos(s.turnA - s.turnB) > 0.9)) return false;
  if (Math.min(s.left, s.right, s.bottom, s.top) < 0.3 || Math.max(s.left, s.right, s.bottom, s.top) > 9 || s.held < 1 || s.held > s.high - 0.3) return false;
  if (s.low && (s.low < 0.1 || s.low > 0.9 || s.lowDeep < 0.05 || s.lowDeep > 0.75 * (s[SIDES[s.lowSide]!] + s[SIDES[(s.lowSide + 2) % 4]!]))) return false;
  const nooks = nooksOf(s), [a, b] = nooks;
  if (nooks.some(({ side, from, to, deep }) => to - from < 0.6 || deep < 0.4 || deep + s[SIDES[side]!] > 9) || (a && b && a.side === b.side && a.from < b.to && b.from < a.to)) return false;
  if (s.dent < 0) return true;
  const [sx, sy] = CORNERS[s.dent]!;
  return s.dentX > 0.5 && s.dentY > 0.5 && s.dentX < s.left + s.right - 0.6 && s.dentY < s.bottom + s.top - 0.6
    && Math.max((sx > 0 ? s.right : s.left) - s.dentX, (sy > 0 ? s.top : s.bottom) - s.dentY) > 0.2;
}

/** 점마다 방 s의 벽에서 벗어난 정도(로그 거리)와 그 벽. 낮은 구역이 있으면 그 안의 천장 선만 같은 비율로 멀어 보인다. 바닥 선은 천장과 상관없이 맞아야 한다. */
function offsets(s: Shape, spots: Spot[]): { off: number; wall: number; /** 낮은 구역 안이라 뺀 비율(로그) */ drop: number; spot: Spot }[] {
  const cos = Math.cos(s.tilt), sin = Math.sin(s.tilt), up = Math.log(s.high - s.held), down = Math.log(s.held);
  const edge = s.low ? s[SIDES[s.lowSide]!] - s.lowDeep : 0, sign = s.lowSide < 2 ? 1 : -1;
  const nooks = nooksOf(s);
  return spots.map((spot) => {
    const x = spot.x * cos - spot.y * sin, y = spot.y * cos + spot.x * sin, fromX = spot.fromX * cos - spot.fromY * sin, fromY = spot.fromY * cos + spot.fromX * sin;
    const [away, wall] = look(s, x, y, fromX, fromY, nooks);
    const drop = s.low && spot.ceiling && (s.lowSide % 2 ? fromY + away * y : fromX + away * x) * sign > edge ? s.low : 0;
    return { off: spot.far + (spot.ceiling ? up : down) - Math.log(away) - drop, wall, drop, spot };
  });
}

/** 점이 찾은 벽에서 이만큼(로그 거리)보다 덜 벗어나면 맞는 것으로 본다. */
const FITS = 0.15;
type Fit = { shape: Shape; /** 설명하지 못한 점의 비율에 모양의 값을 더한 것 */ cost: number; /** 벽마다 천장이 낮아서 멀어 보인 비율 */ lower: number[] };
/** 낮은 구역이 없는 모양에서도 벽 하나의 천장이 통째로 낮은 것은 둘까지 인정한다. */
function judge(shape: Shape, spots: Spot[]): Fit {
  const list = offsets(shape, spots), n = spots.length, lower = Array<number>(14).fill(1);
  let cost = (shape.dent >= 0 ? BEND : 0) + (shape.low ? ZONE : 0) + (shape.awayA ? SLANT : 0) + (shape.awayB ? SLANT : 0) + (shape.deepA ? NOOK : 0) + (shape.deepB ? NOOK : 0);
  for (const { off, spot } of list) cost += badness(off, spot.soft) / n;
  if (shape.low) { lower[shape.lowSide] = Math.exp(shape.low); return { shape, cost, lower }; }
  const byWall = lower.slice(0, 8).map((_, wall) => list.filter((q) => q.wall === wall && q.spot.ceiling));
  const gains = byWall.flatMap((on, wall) => {
    if (on.length < 5) return [];
    const drop = median(on.map(({ off }) => off));
    if (drop < 0.1 || drop > 0.8) return [];
    const gain = on.reduce((sum, { off, spot: { soft } }) => sum + badness(off, soft) - badness(off - drop, soft), 0) / n - STEP;
    return gain > 0 ? [{ wall, drop, gain }] : [];
  }).sort((a, b) => b.gain - a.gain).slice(0, 2);
  for (const { wall, drop, gain } of gains) { lower[wall] = Math.exp(drop); cost -= gain; }
  return { shape, cost, lower };
}

const resized = (s: Shape, by: number, more: Partial<Shape>): Shape => ({ ...s, ...Object.fromEntries(LENGTHS.map((k) => [k, s[k] * by])), ...more });
/** 값을 하나씩 조금 늘리고 줄여 보면서 더 잘 맞는 쪽으로 옮긴다. 천장 선만으로는 높이 들고 작은 방에 선 것과 낮게 들고 큰 방에 선 것을 가를 수 없으므로, 든 높이는 바닥 선이 있을 때만 움직인다. */
function settle(shape: Shape, spots: Spot[], sizes: number[], only?: string[]): Fit {
  let best = judge(shape, spots);
  const keys = [...SIDES, "tilt", ...(spots.every(({ ceiling }) => ceiling) ? [] : ["held"] as const), ...(shape.dent < 0 ? [] : ["dentX", "dentY"] as const), ...(shape.low ? ["low", "lowDeep"] as const : []), ...CUTS.flatMap(([turn, away]) => (shape[away] ? [away, turn] : [])), ...NOOKS.flatMap(([, from, to, deep]) => (shape[deep] ? [from, to, deep] : []))] as const;
  const moved = (s: Shape, key: (typeof keys)[number], by: number): Shape => {
    if (key === "tilt" || key === "turnA" || key === "turnB") return { ...s, [key]: s[key] + by * 0.35 };
    if (key === "fromA" || key === "toA" || key === "fromB" || key === "toB") return { ...s, [key]: s[key] + by * 2 };
    if (key !== "held") return { ...s, [key]: s[key] * Math.exp(by) };
    // 든 높이를 바꾸면 천장 선이 계속 맞도록 방의 크기도 같이 바꾼다
    const held = s.held * Math.exp(by * 0.5);
    return resized(s, (s.high - held) / (s.high - s.held), { held });
  };
  for (const size of sizes) for (let round = 0, better = true; better && round < 8; round++) {
    better = false;
    for (const key of keys) if (!only || only.includes(key)) for (const sign of [1, -1]) {
      const next = moved(best.shape, key, sign * size);
      if (!possible(next)) continue;
      const fit = judge(next, spots);
      if (fit.cost < best.cost - 1e-6) { best = fit; better = true; }
    }
  }
  return best;
}

const ROUGH = [0.16, 0.07], FINE = [0.03, 0.012];
const cheapest = (fits: Fit[]) => fits.toSorted((a, b) => a.cost - b.cost);
/** 천장 선만으로 찾는다. 네모에서 시작해, 뚜렷하게 더 잘 맞을 때만 한 모서리가 들어온 방이나 비스듬한 벽이 있는 방으로 본다. 천장만 한쪽이 낮은 네모 방이 꺾인 방처럼 보이므로 그쪽이 더 잘 맞는지도 견준다. */
function search(spots: Spot[], high: number, as?: Choice): Fit {
  /** (sx, sy) 쪽 벽까지의 거리를 어림한다. */
  const guess = (tilt: number, sx: number, sy: number) => {
    const cos = Math.cos(tilt), sin = Math.sin(tilt);
    const far = spots.flatMap((p) => {
      const facing = (p.x * cos - p.y * sin) * sx + (p.y * cos + p.x * sin) * sy;
      return facing > 0.93 ? [(p.fromX * cos - p.fromY * sin) * sx + (p.fromY * cos + p.fromX * sin) * sy + facing * Math.exp(p.far) * (high - EYE)] : [];
    }).sort((a, b) => a - b);
    return far.length ? Math.min(6, Math.max(0.4, far[Math.floor(far.length * 0.4)]!)) : 1.8;
  };
  const start = (tilt: number): Shape => ({
    right: guess(tilt, 1, 0), top: guess(tilt, 0, 1), left: guess(tilt, -1, 0), bottom: guess(tilt, 0, -1), tilt, high, held: EYE,
    dent: -1, dentX: 0, dentY: 0, low: 0, lowSide: 0, lowDeep: 0, turnA: 0, awayA: 0, turnB: 0, awayB: 0,
    nookA: 0, fromA: 0, toA: 0, deepA: 0, nookB: 0, fromB: 0, toB: 0, deepB: 0,
  });
  const boxes = cheapest(Array.from({ length: 15 }, (_, i) => settle(start(i * 6 * RAD), spots, ROUGH))), box = settle(boxes[0]!.shape, spots, FINE);
  // 낮은 천장 쪽 벽은 그만큼 멀어 보이므로 당겨 놓고 찾기 시작한다
  const lows = cheapest(boxes.slice(0, 3).flatMap(({ shape: { tilt } }) => SIDES.map((side, lowSide) => {
    const s = start(tilt), near = s[side] / 1.5;
    return settle({ ...s, [side]: near, low: 0.4, lowSide, lowDeep: near * 0.6 }, spots, ROUGH);
  })));
  const low = settle(lows[0]!.shape, spots, FINE), four = low.cost < box.cost ? low : box;
  if (as === "네모") return four;

  let bent: Fit | null = as ? null : box;
  for (const { shape: s } of [box, boxes[1]!, boxes[2]!]) for (const [dent, [sx, sy]] of CORNERS.entries()) {
    const kx = sx > 0 ? "right" : "left", ky = sy > 0 ? "top" : "bottom", wide = s.left + s.right, deep = s.bottom + s.top;
    for (const tried of [{ dentX: wide * 0.35, dentY: deep * 0.35 }, { [kx]: s[kx] * 1.5, dentX: s[kx] * 0.5, dentY: deep * 0.4 }, { [ky]: s[ky] * 1.5, dentY: s[ky] * 0.5, dentX: wide * 0.4 }]) {
      const next = { ...s, dent, ...tried };
      if (!possible(next)) continue;
      const rough = settle(next, spots, ROUGH);
      if (bent && rough.cost >= bent.cost + 0.02) continue;
      const fit = settle(rough.shape, spots, FINE);
      if (!bent || fit.cost < bent.cost) bent = fit;
    }
  }

  /** 벽마다 한 곳을 파 보고 가장 잘 맞는 것을 고른다. 넓게 파인 벽은 파인 안쪽까지 밀려나 있으므로, 가까운 점에 맞춰 당겨 놓고도 판다. */
  const dig = ({ shape, cost }: Fit, [on, from, to, deep]: (typeof NOOKS)[number]): Fit | undefined => {
    const cos = Math.cos(shape.tilt), sin = Math.sin(shape.tilt), seen = offsets(shape, spots).map(({ wall, spot }) => {
      const away = Math.exp(spot.far) * (high - shape.held), x = spot.fromX + away * spot.x, y = spot.fromY + away * spot.y;
      return { wall, x: x * cos - y * sin, y: y * cos + x * sin };
    });
    const tries = SIDES.flatMap((side, wall) => {
      const list = seen.map((p) => ({ here: p.wall === wall, along: wall % 2 ? p.x : p.y, out: (wall % 2 ? p.y : p.x) * (wall < 2 ? 1 : -1) }));
      const first = list.findIndex(({ here }) => !here), outs = list.filter(({ here }) => here).map(({ out }) => out).sort((a, b) => a - b);
      return outs.length < 5 ? [] : [shape[side], outs[outs.length >> 2]!, outs[outs.length >> 3]!].flatMap((line) => {
        // 벽 너머의 점이 이어진 곳을 찾는다. 한 칸(3도) 빠진 것은 이어진 것으로 본다
        const runs: { mouth: number; out: number }[][] = [];
        let quiet = 9;
        for (const { here, along, out } of [...list.slice(first), ...list.slice(0, first)]) {
          if (!here || out < line * 1.15) { quiet++; continue; }
          if (quiet > 1) runs.push([]);
          runs.at(-1)!.push({ mouth: (along * line) / out, out });
          quiet = 0;
        }
        return runs.filter((run) => run.length > 4).map((run) => {
          const mouths = run.map(({ mouth }) => mouth);
          return { ...shape, [side]: line, [on]: wall, [from]: Math.min(...mouths), [to]: Math.max(...mouths), [deep]: median(run.map(({ out }) => out)) - line };
        }).filter(possible).map((s) => settle(s, spots, ROUGH, [side, from, to, deep]));
      });
    });
    const rough = cheapest(tries)[0];
    return rough && rough.cost < cost + 0.02 ? settle(rough.shape, spots, [0.07, ...FINE]) : undefined;
  };
  const dug = (bent && bent !== box ? [box, bent] : [box]).flatMap((fit) => {
    const one = dig(fit, NOOKS[0]), two = one && dig(one, NOOKS[1]);
    // 한쪽 천장이 낮은 방도 파인 방처럼 보이므로, 그렇게 봐서는 뚜렷하게 덜 맞을 때만 파인 것으로 본다. 모서리가 여섯이면 한 번 꺾인 방과 같은 모양이라 bent에 맡긴다
    return [one, two].filter((q) => q !== undefined && build(q.shape).corners.length > 6 && (as || q.cost < low.cost - 0.03)) as Fit[];
  });

  /** 모서리를 비스듬히 자른 방(오각형, 육각형). 네모에서 한 번, 거기서 한 번 더 잘라 본다. */
  const cut = (s: Shape, [turnKey, awayKey]: (typeof CUTS)[number]) => {
    const tries = cheapest(Array.from({ length: 12 }, (_, i) => {
      const turn = i * 30 * RAD + 15 * RAD;
      return { ...s, [turnKey]: turn, [awayKey]: guess(s.tilt, Math.sin(turn), Math.cos(turn)) };
    }).filter(possible).map((q) => settle(q, spots, ROUGH)));
    return tries[0] && settle(tries[0].shape, spots, FINE);
  };
  let slant: Fit | null = as ? null : four;
  for (const { shape } of [four, boxes[1]!]) {
    const one = cut(shape, CUTS[0]), two = one && cut(one.shape, CUTS[1]);
    for (const fit of [one, two]) if (fit && (!slant || fit.cost < slant.cost)) slant = fit;
  }
  return cheapest([slant, bent, ...dug].filter((fit) => fit !== null))[0] ?? four;
}

/** 모서리와 벽. 벽은 look()의 번호 차례다. */
function build(s: Shape): { corners: Point[]; walls: (Omit<Wall, "lower"> | undefined)[] } {
  const walls: (Omit<Wall, "lower"> | undefined)[] = [{ normal: [1, 0], away: s.right }, { normal: [0, 1], away: s.top }, { normal: [-1, 0], away: s.left }, { normal: [0, -1], away: s.bottom }];
  let corners = CORNERS.flatMap(([sx, sy], i): Point[] => {
    const x = sx > 0 ? s.right : -s.left, y = sy > 0 ? s.top : -s.bottom;
    if (i !== s.dent) return [[x, y]];
    const inX = (sx > 0 ? s.right : s.left) - s.dentX, inY = (sy > 0 ? s.top : s.bottom) - s.dentY, u = sx * inX, v = sy * inY;
    walls.push({ normal: [sx, 0], away: inX }, { normal: [0, sy], away: inY });
    const three: Point[] = [[u, y], [u, v], [x, v]];
    return sx * sy > 0 ? three : three.reverse();
  });
  CUTS.forEach(([turn, far], i) => {
    const away = s[far];
    if (!away) return;
    const normal: Point = [Math.sin(s[turn]), Math.cos(s[turn])], over = ([x, y]: Point) => x * normal[0] + y * normal[1] - away;
    walls[6 + i] = { normal, away };
    corners = corners.flatMap((p, k): Point[] => {
      const q = corners[(k + 1) % corners.length]!, a = over(p), b = over(q), r = a / (a - b);
      return [...(a <= 0 ? [p] : []), ...(a * b < 0 ? [[p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r] as Point] : [])];
    });
  });
  for (const { side, flat, sign, from, to, deep, first } of nooksOf(s)) {
    const line = sign * s[SIDES[side]!], at = (along: number, out: number): Point => (flat ? [along, line + sign * out] : [line + sign * out, along]);
    const [p, q] = side === 1 || side === 2 ? [from, to] : [to, from], k = flat ? 0 : 1, i = corners.findIndex((a, j) => {
      const b = corners[(j + 1) % corners.length]!;
      return Math.abs(a[1 - k]! - line) + Math.abs(b[1 - k]! - line) < 1e-9 && Math.min(a[k]!, b[k]!) < from + 1e-9 && Math.max(a[k]!, b[k]!) > to - 1e-9;
    });
    walls[first] = { normal: at(0, 1).map((v, j) => v - at(0, 0)[j]!) as Point, away: s[SIDES[side]!] + deep };
    walls[first + 1] = { normal: flat ? [-1, 0] : [0, -1], away: -from };
    walls[first + 2] = { normal: flat ? [1, 0] : [0, 1], away: to };
    // 벽 끝까지 파였으면 옆 벽과 한 줄이 되므로 그 사이의 모서리를 뺀다
    corners = corners.toSpliced(i + 1, 0, at(p, 0), at(p, deep), at(q, deep), at(q, 0)).filter(([x, y], j, all) => { const [u, v] = all.at(j - 1)!, [m, n] = all[(j + 1) % all.length]!; return Math.abs((x - u) * (n - y) - (y - v) * (m - x)) > 1e-9; });
  }
  return { corners, walls };
}
/** 모서리마다 거기서 시작하는 벽의 번호 */
function numbersOf({ corners, walls }: ReturnType<typeof build>): number[] {
  const on = ({ normal: [x, y], away }: Omit<Wall, "lower">, p: Point) => Math.abs(p[0] * x + p[1] * y - away) < 1e-6;
  return corners.map((p, i) => walls.findIndex((wall) => wall && on(wall, p) && on(wall, corners[(i + 1) % corners.length]!)));
}

/** 창과 문이 보인 방향들. 그쪽을 비춘 사진의 반 넘게에서 세로로 길게 보여야 한다. */
function openingsIn(frames: Frame[], tilt: number): Opening[] {
  const seen = Array<number>(BINS).fill(0), near = { 창: Array<number>(BINS).fill(0), 문: Array<number>(BINS).fill(0) }, kinds = [["창", WINDOW], ["문", DOOR]] as const;
  for (const frame of frames) for (let col = 0; col < frame.cols; col++) {
    const { chances, cols, rows, width, height } = frame, bin = binOf(rayAt(frame, ((col + 0.5) * width) / cols, height / 2).turn);
    seen[bin]!++;
    for (const [name, kind] of kinds) {
      let tall = 0;
      for (let row = 0; row < rows; row++) if (chances[(kind * rows + row) * cols + col]! > 0.5) tall++;
      if (tall >= rows * 0.18) near[name][bin]!++;
    }
  }
  return kinds.flatMap(([name]) => {
    const on = near[name].map((n, i) => seen[i]! > 0 && n / seen[i]! >= 0.5), first = on.findIndex((yes, i) => yes && !on[(i + BINS - 1) % BINS]);
    if (first < 0) return [];
    // 이어진 칸끼리 묶는다. 세 칸(9도)보다 좁은 것은 버린다
    const runs: { at: number; n: number }[] = [];
    for (let n = 0; n < BINS; n++) {
      const at = (first + n) % BINS;
      if (!on[at]) continue;
      if (n > 0 && on[(at + BINS - 1) % BINS]) runs.at(-1)!.n++;
      else runs.push({ at, n: 1 });
    }
    return runs.filter(({ n }) => n >= 3).map(({ at, n }): Opening => ({ name, from: (at / BINS) * FULL - tilt, to: ((at + n) / BINS) * FULL - tilt }));
  });
}

/** 맞춘 방에서 점마다 벽과 얼마나 벗어났는지(로그 거리)와, 맞는지 */
const fitting = ({ shape, lower }: Fit, spots: Spot[]) => offsets(shape, spots).map(({ off, wall, drop, spot }) => {
  const more = spot.ceiling && !shape.low ? Math.log(lower[wall]!) : 0, by = off - more;
  return { spot, by, drop: drop + more, fits: Math.abs(by) < FITS };
});
/** 천장 선으로 찾은 방에 바닥 선을 대어 든 높이를 잰다. 바닥 선이 같은 쪽의 천장 선보다 가까우면 높이 든 것이고 멀면 낮게 든 것이다.
 * AI는 가구 윗면을 바닥으로 잘못 볼 때가 있어서, 가구가 못 가리는 문 아래의 선이 세 칸(9도) 있으면 그것만 쓴다. 문과, 값이 문과 맞는 옆 벽에서 천장 선까지 한 사진에 보인 것이 세 칸이면 든 높이가 그사이 달라졌어도 맞는다. 없으면 천장 선이 찾은 벽과 맞는 쪽의 바닥 선이 열두 칸(36도) 이상일 때만 쓴다. 몇 칸만 보인 것은 가구 윗면일 때가 많다. 사람이 들 수 없는 높이가 나오면 재지 않는다. */
function measured(plain: Fit, spots: Spot[]): { fit: Fit; floors: number; door: boolean } {
  const side = ({ x, y }: Spot) => binOf(Math.atan2(x, y)), all = fitting(plain, spots), over = new Map(all.filter(({ spot }) => spot.ceiling).map((c) => [side(c.spot), c]));
  const floors = all.flatMap(({ spot, by }) => { const c = spot.ceiling ? undefined : over.get(side(spot)); return c ? [{ spot, by: by - c.by, thin: 1 - Math.exp(-c.drop), fits: c.fits }] : []; });
  const { shape } = plain, { high } = shape, above = high - shape.held;
  // 방을 몇 배로 늘려야 바닥 선과 맞는지. 천장 선까지 한 사진에 보였으면 그 거리로, 아니면 한 바퀴 돌 때와 같은 높이에서 찍은 것으로 보고 잰다. 그쪽 천장이 한 단 낮으면(thin) 천장 선까지의 높이도 그만큼 낮다
  const growth = ({ spot, by, thin }: (typeof floors)[number]) => (spot.across ? high / (shape.held / (spot.across * Math.exp(by - spot.far)) + above * thin) : (high - high / (1 + (Math.exp(by) * above) / shape.held)) / above);
  // 문으로 잴 때, 돌면서 찍은 사진이면 그 사진의 천장 선하고만 견준다. 다른 사진의 천장 선은 자리를 옮긴 뒤에 찍은 것일 수 있다
  const alone = (floor: (typeof floors)[number]) => (floor.spot.tall ? (high - high * floor.spot.tall) / (above * (1 - floor.spot.tall * floor.thin)) : growth(floor));
  const under = floors.filter(({ spot }) => spot.door), sure = under.filter(({ spot }) => spot.across), middle = sure.length ? median(sure.map(alone)) : 0;
  const whole = middle ? floors.filter((floor) => floor.spot.across && Math.abs(Math.log(alone(floor) / middle)) < 0.12) : [], door = whole.length >= 3, doors = door ? whole : under.length >= 3 ? under : null, used = doors ?? floors.filter(({ fits }) => fits);
  if (!doors && used.length < 12) return { fit: plain, floors: 0, door };
  const grown = median(used.map(doors ? alone : growth)), start = resized(shape, grown, { held: high - grown * above });
  if (!possible(start)) return { fit: plain, floors: 0, door: false };
  // 문은 찾은 벽 너머의 현관에 있을 수 있으므로, 문에서 잰 높이는 벽에 맞춰 고치지 않는다
  const kept = new Set(doors ? [] : used.map(({ spot }) => spot).filter(({ across }) => !across));
  return { fit: settle(start, spots.filter((spot) => spot.ceiling || kept.has(spot)), [0.07, ...FINE]), floors: used.length, door };
}

/** 사진들로 방의 평면도를 낸다. 천장이 충분히 안 보였으면 null이다. near를 주면 그 모양 근처에서만 찾고, as를 주면 그 모양 가운데서만 고른다. */
export function planFrom(frames: Frame[], high = CEILING, { near, as }: { near?: Shape; as?: Choice } = {}): Plan | null {
  const spots = spotsOf(frames.flatMap((frame) => edgesIn(frame).filter(({ kind, across }) => !frame.extra || (kind === "floor" && across > 0)))), ceilings = spots.filter((p) => p.ceiling);
  if (ceilings.length / BINS < 0.45) return null;
  const plain = near ? settle(resized(near, (high - EYE) / (near.high - near.held), { high, held: EYE }), ceilings, [0.07, ...FINE]) : search(ceilings, high, as);
  const { fit, floors, door } = measured(plain, spots), { shape, lower } = fit, built = build(shape), known = fitting(fit, spots).filter(({ fits }) => fits).length / spots.length;
  return {
    corners: built.corners, walls: numbersOf(built).map((wall) => ({ ...built.walls[wall]!, lower: lower[wall]! })),
    area: Math.abs(cross(built.corners)) / 2, tilt: shape.tilt, held: shape.held, floors, door, openings: openingsIn(frames, shape.tilt), known, shape,
  };
}

/** 벽 위의 창과 문. 벽이 시작하는 모서리에서 잰 거리(m)다. */
export type Hole = { name: Opening["name"]; wall: number; from: number; to: number };
export function holesOf({ corners, walls, openings, shape }: Plan): Hole[] {
  return openings.flatMap(({ name, from, to }) => {
    const middle = (from + to) / 2, seen = look(shape, Math.sin(middle), Math.cos(middle))[0], hit: Point = [seen * Math.sin(middle), seen * Math.cos(middle)], gap = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    // 가운데가 움푹 파인 벽은 두 토막이라, 번호가 아니라 닿은 자리로 찾는다
    const wall = corners.findIndex((p, i) => { const q = corners[(i + 1) % corners.length]!; return gap(p, hit) + gap(hit, q) - gap(p, q) < 1e-6; });
    if (wall < 0) return [];
    const { normal: [nx, ny], away } = walls[wall]!, [x, y] = corners[wall]!, [u, v] = corners[(wall + 1) % corners.length]!, long = Math.hypot(u - x, v - y);
    const [a, b] = [from, to].map((turn) => { const d = away / (Math.sin(turn) * nx + Math.cos(turn) * ny); return ((d * Math.sin(turn) - x) * (u - x) + (d * Math.cos(turn) - y) * (v - y)) / long; }) as [number, number];
    // 벽과 나란하게 비껴 본 것은 자리를 알 수 없다
    return Math.abs(a - b) > 0.3 && Math.abs(a - b) < 4 ? [{ name, wall, from: Math.max(0, Math.min(a, b)), to: Math.min(long, Math.max(a, b)) }] : [];
  });
}
