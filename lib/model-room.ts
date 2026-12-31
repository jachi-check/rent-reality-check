import { BED, DESK } from "./size.ts";

/** 방 안의 자리(m). 뒤쪽 모서리의 바닥이 원점이고, x는 뒷벽을 따라 오른쪽, y는 위, z는 옆벽을 따라 앞쪽이다. */
export type Spot = readonly [x: number, y: number, z: number];
export type Eye = (spot: Spot) => [x: number, y: number];
/** 바닥 위의 자리(m). 위에서 볼 때 x는 오른쪽, z는 앞쪽(보는 사람 쪽)이다. */
export type Flat = readonly [x: number, z: number];
/** 그림 한 조각. 배열의 뒤에 있는 것이 앞에 보인다. */
export type Shape = { d: string; fill?: string; line?: string; width?: number };

/** 이보다 긴 변은 그리지 않는다(m). 계약 자료의 가장 넓은 방은 한 변이 5.74m다. */
export const LONGEST = 6;
export const HIGH = 2.3;
export const START_TURN = 31;
const THICK = 0.11, DOWN = 0.2, RIM = 0.05;
const TILT = 0.66, FAR = 34;
const INK = "#17150f";

/** 넓이(㎡)를 정사각형 방의 한 변(m)으로. 모양은 계약 자료에 없다. */
export const sideOf = (area: number) => Math.min(Math.sqrt(area), LONGEST);

/** 방을 turn도 돌아서 내려다본 눈. 멀리 선 카메라라 앞쪽이 아주 조금 크다. 1m가 100쯤이고, most(m)는 화면에 다 들어올 가장 긴 변이다. */
export function eyeFrom(turn: number, most: number): Eye {
  const [sin, cos, up, flat] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180), Math.sin(TILT), Math.cos(TILT)];
  return ([x, y, z]) => {
    const [a, b, c] = [x - most / 2, y - HIGH * 0.36, z - most / 2];
    const near = (100 * FAR) / (FAR - (a * sin * flat + b * up + c * cos * flat));
    return [(a * cos - c * sin) * near, (a * sin * up - b * flat + c * cos * up) * near];
  };
}

const trace = (points: [number, number][], open?: "open") => `M${points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L")}${open ? "" : "Z"}`;
const path = (eye: Eye, spots: Spot[], open?: "open") => trace(spots.map(eye), open);

/** 해가 오른쪽 앞 위에서 비춘다. 흰 물건의 윗면, 오른쪽 면, 앞면 색을 시안에서 재서 비율로 적었다. */
const TOP = [0.965, 0.965, 0.96], SIDE = [0.925, 0.918, 0.905], FRONT = [0.894, 0.886, 0.87];
const lit = (color: string, by: number[]) => `#${by.map((k, i) => Math.round(parseInt(color.slice(1 + i * 2, 3 + i * 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;

type Box = { at: Spot; size: Spot; color: string; /** 모서리를 둥글린 반지름(m) */ round?: number };
const outline = ([x, y, z]: Spot, [w, h, d]: Spot): Spot[] => [[x, y + h, z], [x + w, y + h, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d], [x, y + h, z + d]];
/** 상자의 보이는 세 면. 둥근 상자는 반지름만큼 줄여 그리고 같은 색의 둥근 선으로 다시 불린다. */
function boxShapes(eye: Eye, { at: [x, y, z], size: [w, h, d], color, round: r = 0 }: Box): Shape[] {
  const [X, Y, Z] = [x + w, y + h, z + d];
  const face = (by: number[], spots: Spot[]): Shape => ({ d: path(eye, spots), fill: lit(color, by), ...(r && { line: lit(color, by), width: r * 200 }) });
  return [
    ...(r ? [face(FRONT, outline([x + r, y + r, z + r], [w - 2 * r, h - 2 * r, d - 2 * r]))] : []),
    face(SIDE, [[X, y + r, z + r], [X, Y - r, z + r], [X, Y - r, Z - r], [X, y + r, Z - r]]),
    face(FRONT, [[x + r, y + r, Z], [x + r, Y - r, Z], [X - r, Y - r, Z], [X - r, y + r, Z]]),
    face(TOP, [[x + r, Y, z + r], [X - r, Y, z + r], [X - r, Y, Z - r], [x + r, Y, Z - r]]),
  ];
}
type Post = { from: Spot; to: Spot; color: string; width: number };
const isBox = (part: Box | Post): part is Box => "at" in part;

/** 침대, 책상과 의자, 부엌. 한 변이 짧은 방에서는 자리가 없는 것부터 뺀다. */
function furniture(side: number): (Box | Post)[] {
  const leg = (x: number, z: number, high: number): Post => ({ from: [x, 0.02, z], to: [x, high, z], color: "#1b1a18", width: 0.036 });
  const desk = 1.3, kitchen = side - 0.04;
  const parts: (Box | Post)[] = [
    { at: [0.06, 0.02, 0.06], size: [BED.h, 0.26, BED.w], color: "#ebe5d8", round: 0.03 },
    { at: [0.07, 0.27, 0.08], size: [BED.h - 0.02, 0.2, BED.w - 0.04], color: "#ffffff", round: 0.07 },
    { at: [0.04, 0.385, 0.77], size: [BED.h + 0.04, 0.13, 1.3], color: "#ff6246", round: 0.06 },
    { at: [0.28, 0.465, 0.18], size: [0.66, 0.13, 0.36], color: "#ffffff", round: 0.06 },
  ];
  if (side >= desk + DESK.w + 0.1) parts.push(
    leg(desk + 0.05, 0.11, 0.71), leg(desk + DESK.w - 0.05, 0.11, 0.71), leg(desk + 0.05, 0.61, 0.71), leg(desk + DESK.w - 0.05, 0.61, 0.71),
    { at: [desk, 0.71, 0.06], size: [DESK.w, 0.04, DESK.h], color: "#fdf9f0" },
    { at: [desk + 0.57, 0.75, 0.19], size: [0.06, 0.1, 0.06], color: "#12110f" }, { at: [desk + 0.35, 0.82, 0.21], size: [0.5, 0.32, 0.025], color: "#12110f" },
    leg(desk + 0.42, 0.6, 0.44), leg(desk + 0.78, 0.6, 0.44), leg(desk + 0.42, 0.96, 0.44), leg(desk + 0.78, 0.96, 0.44),
    { at: [desk + 0.39, 0.425, 0.57], size: [0.42, 0.05, 0.42], color: "#fb5a38" }, { at: [desk + 0.39, 0.51, 0.97], size: [0.42, 0.42, 0.04], color: "#ff4f1a" },
  );
  if (kitchen - 1.53 > desk + DESK.w) parts.push(
    { at: [kitchen - 1.52, 0, 0.02], size: [0.9, 0.82, 0.55], color: "#ffffff" }, { at: [kitchen - 1.53, 0.82, 0.02], size: [0.92, 0.04, 0.57], color: "#2d2d2d" },
  );
  if (kitchen - 0.6 > desk + DESK.w) parts.push(
    { at: [kitchen - 0.6, 0, 0.03], size: [0.58, 1.55, 0.6], color: "#f4f3ef", round: 0.02 }, { from: [kitchen - 0.55, 0.8, 0.64], to: [kitchen - 0.55, 1.2, 0.64], color: "#8a8984", width: 0.025 },
  );
  return parts;
}

/** 점들을 감싸는 볼록한 테두리 */
function hull(points: [number, number][]): [number, number][] {
  const sorted = points.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => list.reduce<[number, number][]>((kept, p) => {
    for (let [a, b] = kept.slice(-2); kept.length > 1 && (b![0] - a![0]) * (p[1] - a![1]) <= (b![1] - a![1]) * (p[0] - a![0]); [a, b] = kept.slice(-2)) kept.pop();
    return [...kept, p];
  }, []);
  return [...half(sorted).slice(0, -1), ...half(sorted.toReversed()).slice(0, -1)];
}
/** 물건의 그림자. 바닥에 닿기 전에 뒷벽을 만난 부분은 벽에 진다. */
function shadows(eye: Eye, parts: (Box | Post)[]): { floor: Shape[]; wall: Shape[] } {
  const onFloor = ([x, y, z]: Spot): [number, number] => [x - (y * 7) / 12, z - (y * 5) / 12];
  const onWall = ([x, y, z]: Spot): [number, number] => [x - (z * 7) / 5, y - (z * 12) / 5];
  const spotsOf = (part: Box | Post): Spot[] => {
    if (!isBox(part)) return [part.from, part.to];
    const { at: [x, y, z], size: [w, h, d] } = part;
    return [x, x + w].flatMap((a) => [y, y + h].flatMap((b) => [z, z + d].map((c): Spot => [a, b, c])));
  };
  const cast = (part: Box | Post, onto: (s: Spot) => [number, number], back: (p: [number, number]) => Spot): Shape => {
    const points = spotsOf(part).map(onto);
    return isBox(part) ? { d: path(eye, hull(points).map(back)), fill: INK } : { d: path(eye, points.map(back), "open"), line: INK, width: part.width * 100 };
  };
  return { floor: parts.map((p) => cast(p, onFloor, ([x, z]) => [x, 0, z])), wall: parts.map((p) => cast(p, onWall, ([x, y]) => [x, y, 0])) };
}

/** 마룻널. 앞뒤로 0.475m마다 한 줄이고, 색 셋을 돌려 쓴다. 뒤쪽 모서리가 [left, back]이고 가로 wide, 앞뒤 deep인 네모를 채운다. */
function planks(eye: Eye, [left, back]: Flat, wide: number, deep: number): Shape[] {
  const WIDE = 0.475, LONG = 1.9, rows = Array.from({ length: Math.ceil(deep / WIDE) }, (_, i) => i);
  const at = (x: number, z: number): Spot => [left + x, 0, back + z];
  const strip = (i: number) => path(eye, [at(0, i * WIDE), at(wide, i * WIDE), at(wide, Math.min(deep, (i + 1) * WIDE)), at(0, Math.min(deep, (i + 1) * WIDE))]);
  const joints = rows.flatMap((i) => {
    const first = (((i % 4) * 197 + 60) % 512) / 512 * LONG;
    return Array.from({ length: Math.ceil((wide - first) / LONG) }, (_, k) => path(eye, [at(first + k * LONG, i * WIDE), at(first + k * LONG, Math.min(deep, (i + 1) * WIDE))], "open"));
  });
  const seams = rows.slice(1).map((i) => path(eye, [at(0, i * WIDE), at(wide, i * WIDE)], "open"));
  return [
    ...["#f3e6d3", "#f1e2ca", "#f3e6d3", "#f4eada"].map((fill, k) => ({ d: rows.filter((i) => i % 4 === k).map(strip).join(""), fill })).filter(({ d }) => d),
    { d: [...seams, ...joints].join(""), line: "#dfd0ba", width: 0.9 },
  ];
}

/** 견줄 방의 테두리. 이 방보다 크면 바깥에, 작으면 이 방의 바닥과 벽 위에 긋는다. */
function ghost(eye: Eye, side: number, other: number): Shape[] {
  const out = other > side, y = out ? -DOWN + 0.03 : 0.012, thick = 5.5, near = Math.min(side, other);
  const line = (width: number, ...spots: Spot[]): Shape => ({ d: path(eye, spots, "open"), line: INK, width });
  return [
    ...(out ? [line(thick, [near, HIGH + 0.025, 0], [other, HIGH + 0.025, 0]), line(thick, [0, HIGH + 0.025, near], [0, HIGH + 0.025, other]), line(thick * 0.7, [near, y, 0], [other, y, 0]), line(thick * 0.7, [0, y, near], [0, y, other])] : []),
    line(thick * 0.8, [other, HIGH, 0.03], [other, y, 0.03]), line(thick * 0.8, [0.03, HIGH, other], [0.03, y, other]),
    line(thick, [0, y, other], [other, y, other], [other, y, 0]),
  ];
}

export type Drawn = {
  /** 이 방보다 큰 견줄 방의 바닥과 테두리 */
  behind: { plate: string; lines: Shape[] } | null;
  walls: Shape[]; rim: Shape[]; planks: Shape[];
  /** 바닥과 뒷벽에 지는 그림자와, 그림자를 가둘 자리 */
  shade: { floor: Shape[]; wall: Shape[] }; ground: string; back: string;
  window: Shape[]; inside: Shape[]; furniture: Shape[];
  /** 두 방이 겹친 바닥 */
  shared: string;
};
/** 한 변이 side(m)인 방과, 겹쳐 볼 other(m)인 방의 테두리. 견줄 방이 없으면 null이다. */
export function drawRoom(eye: Eye, side: number, other: number | null): Drawn {
  const white = (by: number[], ...spots: Spot[]): Shape => ({ d: path(eye, spots), fill: lit("#ffffff", by) });
  const rim = (at: Spot, size: Spot): Shape => ({ d: path(eye, outline(at, size)), fill: INK });
  const pane = (x: number, y: number, w: number, h: number, fill: string): Shape => ({ d: path(eye, [[x, y, 0.03], [x + w, y, 0.03], [x + w, y + h, 0.03], [x, y + h, 0.03]]), fill });
  const parts = furniture(side), ground: Spot[] = [[0, 0, 0], [side, 0, 0], [side, 0, side], [0, 0, side]], back: Spot[] = [[0, 0, 0], [side, 0, 0], [side, HIGH, 0], [0, HIGH, 0]];
  const lines = other === null ? [] : ghost(eye, side, other), out = other !== null && other > side, least = Math.min(side, other ?? side);
  return {
    behind: out ? { plate: path(eye, [[0, -DOWN, 0], [other, -DOWN, 0], [other, -DOWN, other], [0, -DOWN, other]]), lines } : null,
    walls: [
      white(FRONT, ...back), white(SIDE, [side, -DOWN, 0], [side, HIGH, 0], [side, HIGH, -THICK], [side, -DOWN, -THICK]),
      white(SIDE, [0, 0, 0], [0, HIGH, 0], [0, HIGH, side], [0, 0, side]), white(FRONT, [0, -DOWN, side], [0, HIGH, side], [-THICK, HIGH, side], [-THICK, -DOWN, side]),
      white(FRONT, [-THICK, -DOWN, side], [-THICK, 0, side], [side, 0, side], [side, -DOWN, side]), white(SIDE, [side, -DOWN, side], [side, 0, side], [side, 0, -THICK], [side, -DOWN, -THICK]),
    ],
    rim: [rim([-THICK, HIGH, -THICK], [side + THICK, RIM, THICK]), rim([-THICK, HIGH, -THICK], [THICK, RIM, side + THICK])],
    planks: planks(eye, [0, 0], side, side),
    shade: shadows(eye, parts), ground: path(eye, ground), back: path(eye, back),
    window: side >= 2.8 ? [pane(1.2, 0.95, 1.5, 1.1, "#f1efeb"), pane(1.26, 1.01, 0.665, 0.98, "#bfe6ff"), pane(1.975, 1.01, 0.665, 0.98, "#bfe6ff")] : [],
    inside: out ? [] : lines, shared: path(eye, [[0, 0, 0], [least, 0, 0], [least, 0, least], [0, 0, least]]),
    furniture: parts.flatMap((p) => (isBox(p) ? boxShapes(eye, p) : [{ d: path(eye, [p.from, p.to], "open"), line: p.color, width: p.width * 100 }])),
  };
}

/** 한 변이 least(m)인 방의 바닥 글자를 줄이는 비율. 아주 작은 방에서도 읽히게 0.45배까지만 줄인다. */
export const floorFit = (least: number) => Math.max(0.45, Math.min(1, (least - 1.4) / 2.35));
/** 바닥에 눕힌 글자의 자리. 글자 크기 1은 1cm다. 견줄 방의 선이 숫자를 지나지 않게 작은 쪽 방 안에 둔다. */
export function floorText(eye: Eye, side: number, other: number | null): string {
  const least = Math.min(side, other ?? side), fit = floorFit(least), x = Math.min(1.32 + (least - 1.32) / 2, least - 1.2 * fit), z = least - 0.86 * fit;
  const [[ax, ay], [bx, by], [cx, cy], [dx, dy], [ox, oy]] = [eye([x - 0.5, 0, z]), eye([x + 0.5, 0, z]), eye([x, 0, z - 0.5]), eye([x, 0, z + 0.5]), eye([x, 0, z])];
  return `matrix(${[bx - ax, by - ay, dx - cx, dy - cy].map((n) => ((n / 100) * fit).toFixed(4)).join(" ")} ${ox.toFixed(1)} ${oy.toFixed(1)})`;
}

export type Frame = { x: number; y: number; w: number; h: number };
/** 한 변이 most(m)인 방까지 다 들어오는 그림 틀 */
export function frameOf(eye: Eye, most: number): Frame {
  const [left, right, top, bottom] = [eye([-THICK, 0, most]), eye([most, 0, -THICK]), eye([-THICK, HIGH + RIM, -THICK]), eye([most, -DOWN, most])];
  const wall = eye([-THICK, HIGH + RIM, most]);
  const x = Math.min(left[0], wall[0]) - 6, y = top[1] - 4;
  return { x, y, w: Math.max(right[0], eye([most, HIGH, 0])[0]) + 6 - x, h: bottom[1] + 6 - y };
}
/** 견줄 방의 이름표가 달리는 오른쪽 위 모서리. 틀의 너비와 높이에 대한 비율이다. */
export function cornerOf(eye: Eye, side: number, { x, y, w, h }: Frame): [number, number] {
  const at = eye([side, HIGH + RIM, 0]);
  return [(at[0] - x) / w, (at[1] - y) / h];
}

/** 방의 모서리(m). x는 오른쪽, y는 앞으로 나아간 거리고, 위에서 보아 시계 방향이다. */
export type Points = (readonly [x: number, y: number])[];
/** 평면도대로 세울 방. 모서리는 위에서 보아 시계 방향이고, 방의 가운데가 원점이다. */
export type Plan = {
  corners: Flat[]; high: number; holes: PlanHole[];
  /** 원점으로 옮긴 방의 가운데가 있던 자리(m). 겹쳐 볼 방도 같은 만큼 옮긴다. */
  middle: readonly [x: number, y: number];
  /** 같은 모양의 방을 여기에 맞대고 키우거나 줄인다. 두 방의 테두리가 엇갈리지 않는 자리 가운데 가장 뒤쪽이다. */
  anchor: Flat;
  /** 벽이 가장 많이 보이게 돌린 각도(도) */
  turn: number;
};
/** 벽에 난 창과 문. wall번째 모서리에서 다음 모서리로 가면서 잰 구간(m)이다. */
export type PlanHole = { name: "창" | "문"; wall: number; from: number; to: number };

/** 모서리 a에서 b까지의 벽. inner는 방 안을 향하는 쪽이고, 안쪽 면이 보이지 않는 앞벽은 shown이 거짓이다. 통로 옆의 짧은 벽처럼 앞벽 사이에 혼자 남는 토막도 기둥으로 보여서 세우지 않는다. */
type Side = { a: Flat; b: Flat; long: number; along: Flat; inner: Flat; shown: boolean };
function sidesOf(eye: Eye, corners: Flat[]): Side[] {
  const all = corners.map((a, i): Side => {
    const b = corners[(i + 1) % corners.length]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]), along: Flat = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const [[ax, ay], [bx, by], [tx, ty]] = [eye([a[0], 0, a[1]]), eye([b[0], 0, b[1]]), eye([a[0], 1, a[1]])];
    return { a, b, long, along, inner: [-along[1], along[0]], shown: (bx - ax) * (ty - ay) < (by - ay) * (tx - ax) };
  });
  const short = Math.max(...all.map(({ long }) => long)) / 5;
  return all.map((side, i) => ({ ...side, shown: side.shown && (side.long > short || all.at(i - 1)!.shown || all[(i + 1) % all.length]!.shown) }));
}
const dot = (a: Flat, b: Flat) => a[0] * b[0] + a[1] * b[1];
/** 바닥에서 보는 사람을 향하는 쪽 */
const towardOf = (turn: number): Flat => [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
/** 벽에서 방 안쪽으로 떨어진 거리(m). 벽 너머면 -다. */
const within = ({ a, inner }: Side, [x, z]: Flat) => dot([x - a[0], z - a[1]], inner);
/** 자리 p에서 along 쪽으로 far만큼 가고 벽 안쪽으로 deep만큼 들어온 자리 */
const step = ({ along, inner }: Side, [x, z]: Flat, far: number, deep: number): Flat => [x + along[0] * far + inner[0] * deep, z + along[1] * far + inner[1] * deep];
const middle = (points: Flat[]): Flat => [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];

/** 가장 가까운 벽까지의 거리(m). 방 밖이면 -다. */
const clear = (sides: Side[], [x, z]: Flat) => sides.map((side) => {
  const { a, along, long } = side, far = Math.min(long, Math.max(0, dot([x - a[0], z - a[1]], along))), off = within(side, [x, z]), away = Math.hypot(x - a[0] - along[0] * far, z - a[1] - along[1] * far);
  // 벽을 늘인 줄 위에 있으면 안팎을 이 벽으로는 모르고, 같은 모서리를 쓰는 옆 벽이 안다
  return Math.abs(off) < 1e-9 && away > 1e-9 ? Infinity : away * (off < 0 ? -1 : 1);
}).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
/** 안으로 들어온 모서리의 번호 */
const dentsOf = (sides: Side[]) => sides.flatMap((_, i) => (within(sides.at(i - 1)!, sides[i]!.b) < -1e-6 ? [i] : []));
/** 바닥 글자를 적을 가운데 자리. 모든 벽의 안쪽이다. */
function heartOf(sides: Side[]): Flat {
  const corners = sides.map(({ a }) => a), dents = dentsOf(sides), dent = dents[0] ?? -1;
  // 꺾인 방은 들어온 모서리와 그 맞은편 모서리의 사이가 어느 벽에도 안 걸린다. 통로처럼 파인 곳이 있으면 두 모서리의 사이 가운데 벽에서 가장 먼 자리다
  return dents.length > 1 ? between(corners).reduce((a, b) => (clear(sides, b) > clear(sides, a) + 1e-9 ? b : a)) : middle(dent < 0 ? corners : [corners[dent]!, corners[(dent + 3) % corners.length]!]);
}
/** 두 모서리마다 그 사이 */
const between = (corners: Flat[]) => corners.flatMap((a, i) => corners.slice(i + 1).map((b) => middle([a, b])));

/** 모서리(x는 오른쪽, y는 앞으로 나아간 거리)로 그릴 방을 만든다. */
export function layPlan(points: Points, high: number, holes: PlanHole[]): Plan {
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const corners = points.map(([x, y]): Flat => [x - cx, cy - y]);
  const count = (turn: number) => sidesOf(eyeFrom(turn, 0), corners).filter(({ shown }) => shown).length;
  const turn = [90, 180, 270].map((more) => START_TURN + more).reduce((best, t) => (count(t) > count(best) ? t : best), START_TURN);
  const dent = dentsOf(sidesOf(eyeFrom(turn, 0), corners))[0], toward = towardOf(turn);
  return { corners, high, holes, turn, middle: [cx, cy], anchor: dent === undefined ? corners.reduce((a, b) => (dot(b, toward) < dot(a, toward) ? b : a)) : corners[dent]! };
}
/** 모양은 같고 넓이만 times배인 방의 모서리 */
export function likeRoom(points: Points, times: number): [x: number, y: number][] {
  const { anchor, middle } = layPlan(points, 0, []), x0 = middle[0] + anchor[0], y0 = middle[1] - anchor[1], k = Math.sqrt(times);
  return points.map(([x, y]) => [x0 + (x - x0) * k, y0 + (y - y0) * k]);
}

/** 겹친 두 방을 작은 방부터. 작은 방의 이름은 바닥에, 큰 방의 이름은 이름표에 적는다. 넓이가 같으면 준 차례다. */
export const smallFirst = <R extends { area: number }>(rooms: R[]) => rooms.toSorted((a, b) => a.area - b.area);
/** 겹쳐 볼 방의 모서리와, 그 방이 이 방보다 작은지. 작은 방은 바닥 테두리만 긋고 이름을 바닥에 적으며, 큰 방은 벽의 윗선까지 긋고 이름표를 단다. */
export type Over = { corners: Points; small: boolean };
export type DrawnPlan = {
  frame: Frame;
  /** 견줄 방의 바닥과 테두리. 이 방의 바닥과 벽에 가려서 밖으로 나간 데만 보인다. */
  behind: { plate: string; lines: Shape[] } | null;
  /** 바닥의 옆면, 마룻널과 그것을 가둘 자리, 벽 */
  slab: Shape[]; planks: Shape[]; ground: string; walls: Shape[];
  /** 이 방의 바닥을 지나는 견줄 방의 테두리. 바닥 밖은 잘라 낸다. */
  inside: Shape[];
  /** 이 방의 벽에 가리지 않는 견줄 방의 모서리 */
  posts: Shape[];
  /** 바닥에 눕힌 글자의 자리. 글자 크기 1은 1cm다. */
  text: string;
  /** 두 방 가운데 큰 방의 이름표가 달리는 모서리의 꼭대기. 틀의 너비와 높이에 대한 비율이다. */
  corner: [left: number, top: number] | null;
  /** 보이는 벽과 테두리의 윗선. 이름표가 달리는 모서리까지 늘인 높이와 거기까지의 거리(비율), 왼쪽으로 1px 갈 때 올라가는 px다. */
  above: { top: number; far: number; lean: number }[];
  /** 벽의 길이(m)와, 그것을 적을 벽의 가운데(틀에 대한 비율), 거기서 방 바깥을 향하는 쪽 */
  lengths: { long: number; left: number; top: number; away: [x: number, y: number] }[];
};
/** 이름표(15px 글자, 높이 29px)의 윗변이 넘어 내려오면 안 되는 자리들. 그림 높이의 share배에서 px만큼 위다. */
export function badgeTops({ corner, above }: DrawnPlan, label: string): { share: number; px: number }[] {
  const reach = [...label].reduce((sum, c) => sum + (/[가-힣]/.test(c) ? 13.5 : 8.3), 0);
  // 벽과 테두리보다 11px 위에 둔다. 폰의 그림 너비(320px 안팎)에서 이름표가 닿을 만큼 가까운 벽만 본다
  return [{ share: corner?.[1] ?? 0, px: 72 }, ...above.filter(({ far }) => far < reach / 240).map(({ top, lean }) => ({ share: top, px: lean * reach + 40 }))];
}
/** 평면도대로 세운 방을 turn도 돌아서 본 그림. 첫 화면의 방과 같은 벽, 마루, 테두리다. */
export function drawPlan({ corners, high, holes, middle: [cx, cy] }: Plan, turn: number, other: Over | null, written: string): DrawnPlan {
  const eye = eyeFrom(turn, 0), sides = sidesOf(eye, corners), n = corners.length;
  const up = ([x, z]: Flat, y: number): Spot => [x, y, z];
  // 돌려 봐도 글자가 바로 서고 빛이 늘 오른쪽 앞에서 오게, 보는 쪽에 가장 가까운 네 방향 가운데 하나를 오른쪽으로 삼는다
  const quarter = (Math.round((turn - START_TURN) / 90) * Math.PI) / 2, right: Flat = [Math.cos(quarter), -Math.sin(quarter)], front: Flat = [-right[1], right[0]];
  const face = (toward: Flat, ...spots: Spot[]): Shape => { const k = dot(toward, right) ** 2; return { d: path(eye, spots), fill: lit("#ffffff", FRONT.map((v, i) => v + (SIDE[i]! - v) * k)) }; };

  /** 벽 위 테두리의 네 귀퉁이 */
  const rimOf = (list: Side[], i: number): Flat[] => {
    const side = list[i]!, { a, b, along } = side;
    /** 이웃한 벽의 테두리와 바깥 모서리가 맞게 더 뻗는 길이 */
    const reach = (next: Side) => (THICK * Math.abs(along[0] * next.along[1] - along[1] * next.along[0])) / (1 + dot(along, next.along));
    const from = -reach(list.at(i - 1)!), to = reach(list[(i + 1) % list.length]!);
    return [step(side, a, from, THICK), step(side, a, from, -THICK), step(side, b, to, THICK), step(side, b, to, -THICK)];
  };
  const wall = (side: Side, i: number): Shape[] => {
    const { a, b, inner } = side, before = sides.at(i - 1)!, after = sides[(i + 1) % n]!;
    /** 벽의 끝에서 앞벽을 걷어 낸 자리에 드러나는 두께 */
    const end = (p: Flat, next: Side) => (next.shown || Math.max(within(side, next.a), within(side, next.b)) < 1e-6 ? [] : [face(next.inner, up(p, -DOWN), up(p, high), up(step(side, p, 0, -THICK), high), up(step(side, p, 0, -THICK), -DOWN))]);
    const pane = (from: number, to: number, low: number, top: number, fill: string): Shape => { const [p, q] = [step(side, a, from, 0.03), step(side, a, to, 0.03)]; return { d: path(eye, [up(p, low), up(q, low), up(q, top), up(p, top)]), fill }; };
    return [
      ...end(a, before), ...end(b, after), face(inner, up(a, 0), up(b, 0), up(b, high), up(a, high)),
      ...holes.filter((hole) => hole.wall === i).flatMap(({ name, from, to }) => {
        if (name === "문") return [pane(from, to, 0, 2, "#f1efeb"), pane(from + 0.06, to - 0.06, 0, 1.94, "#c99b63")];
        const half = (from + to) / 2;
        return [pane(from, to, 0.95, 2.05, "#f1efeb"), pane(from + 0.06, half - 0.025, 1.01, 1.99, "#bfe6ff"), pane(half + 0.025, to - 0.06, 1.01, 1.99, "#bfe6ff")];
      }),
      { d: trace(hull(rimOf(sides, i).flatMap((p) => [eye(up(p, high)), eye(up(p, high + RIM))]))), fill: INK },
    ];
  };
  // 뒤에 있는 벽부터 그린다. b가 a의 앞쪽에 다 있고 a는 b의 앞쪽에 다 있지 않으면 a가 뒤다
  const ahead = (a: Side, b: Side) => within(a, b.a) > -1e-6 && within(a, b.b) > -1e-6, behind = (a: Side, b: Side) => ahead(a, b) && !ahead(b, a);
  const left = sides.filter(({ shown }) => shown), order: Side[] = [];
  while (left.length) order.push(...left.splice(Math.max(0, left.findIndex((a) => !left.some((b) => behind(b, a)))), 1));

  // 견줄 방. 벽의 윗선과 기둥은 이 방보다 클 때만 세운다
  const ghost = other ? sidesOf(eye, other.corners.map(([x, y]): Flat => [x - cx, cy - y])) : [], tall = other?.small ? [] : ghost, top = high + 0.025, toward = towardOf(turn);
  const line = (width: number, ...spots: Spot[]): Shape => ({ d: path(eye, spots, "open"), line: INK, width });
  const floor = (list: Side[], y: number) => list.map(({ a, b, shown }) => line(shown ? 3.85 : 5.5, up(a, y), up(b, y)));
  /** 이 방의 벽에 붙은 선은 벽과 겹쳐 보여서 긋지 않는다 */
  const against = ({ a, b }: Side) => sides.some((side) => Math.abs(within(side, a)) + Math.abs(within(side, b)) < 1e-6);
  /** 이 방의 벽 뒤에 가려지는지 */
  const hidden = (p: Flat) => sides.some((side) => { const { a, along, long, inner, shown } = side, t = -within(side, p) / dot(toward, inner), at = dot([p[0] + toward[0] * t - a[0], p[1] + toward[1] * t - a[1]], along); return shown && t > -1e-6 && at > -THICK && at < long + THICK; });
  /** 세운 벽이 끝나는 모서리 */
  const endsOf = (list: Side[]) => list.flatMap((side, i) => (side.shown === list.at(i - 1)!.shown ? [] : [side.a]));
  // 이 방 안에 서는 기둥은 윗선 없이 떠 보여서 밖에 있는 것만 세운다. 이름표를 달 데가 없으면 벽 사이의 모서리에 세운다
  const poles = [endsOf(tall), tall.filter(({ shown }) => shown).map(({ a }) => a)].map((list) => list.filter((p) => clear(sides, p) < 1e-6)).find((list) => list.length) ?? endsOf(tall);
  const post = (p: Flat) => line(4.4, up(p, top), up(p, -DOWN + 0.03));
  const tag = other && (other.small ? endsOf(sides).map((p) => up(p, high + RIM)) : poles.map((p) => up(p, top))).reduce((a, b) => (eye(b)[0] > eye(a)[0] ? b : a));

  // 선 굵기의 반(2.75)까지 틀 안에 들어오게 둘레를 조금 띄운다
  const seen = [sides, ghost].flatMap((list) => list.flatMap(({ a, b, shown }, i) => [up(a, -DOWN), up(b, -DOWN), ...(shown && (list === sides || tall.length) ? rimOf(list, i).map((p) => up(p, high + RIM)) : [])])).map(eye);
  const [l, r, t, u] = [Math.min(...seen.map(([x]) => x)) - 4, Math.max(...seen.map(([x]) => x)) + 4, Math.min(...seen.map(([, y]) => y)) - 4, Math.max(...seen.map(([, y]) => y)) + 4];
  const share = (spot: Spot): [number, number] => { const [x, y] = eye(spot); return [(x - l) / (r - l), (y - t) / (u - t)]; };

  // 글자는 벽과 견줄 방의 선에 닿지 않는 가장 큰 크기로 적는다
  const wide = [...written].reduce((sum, c) => sum + (/[. ²]/.test(c) ? 0.27 : /\d/.test(c) ? 0.56 : 0.9), 0) * 0.95;
  /** [x, z]에 k배로 적은 글자가 벽이나 선의 어느 한쪽에 다 있거나, 벽이나 선이 글자의 옆이나 위아래로 다 비켜나 있는지 */
  const free = ([x, z]: Flat, k: number) => [...sides, ...ghost].every((side) => {
    // 벽보다 겹친 선에서 더 띄운다. 굵은 선이 글자의 받침에 붙어 보인다
    const gap = ghost.includes(side) ? 0.24 : 0.12, away = [-1, 1].flatMap((m) => [-0.6, 0.55].map((n) => within(side, [x + (right[0] * m * wide * k) / 2 + front[0] * n * k, z + (right[1] * m * wide * k) / 2 + front[1] * n * k])));
    return Math.min(...away) > gap || Math.max(...away) < -gap
      || ([[right, -wide / 2, wide / 2], [front, -0.6, 0.55]] as const).some(([toward, low, top]) => { const ends = [side.a, side.b].map((p) => dot([p[0] - x, p[1] - z], toward)); return Math.max(...ends) < low * k - gap || Math.min(...ends) > top * k + gap; });
  });
  /** 자리들 가운데 가장 크게 적히는 곳 */
  const roomiest = (spots: Flat[], least: number) => Array.from({ length: 16 }, (_, i) => 1 - i * 0.05).filter((k) => k > least - 1e-9).reduce<{ at: Flat; fit: number } | null>((found, k) => { const at = found ? null : spots.find((p) => free(p, k)); return at ? { at, fit: k } : found; }, null);
  // 작은 방의 가운데에 두되, 선이 그 가까이를 지나 글자가 너무 작아지면 두 방의 모서리 사이에서 넓은 자리를 찾는다
  const named = other?.small ? [sides, ghost] : [sides], heart = heartOf(named.at(-1)!), onFloor = (p: Flat) => named.every((list) => clear(list, p) > 0);
  const { at: [hx, hz], fit } = roomiest([heart].filter(onFloor), 0.6) ?? roomiest([heart, ...between([...sides, ...ghost].map(({ a }) => a))].filter(onFloor), 0) ?? { at: heart, fit: 0.25 };
  const [ox, oy] = eye([hx, 0, hz]), [ax, ay] = eye([hx + right[0], 0, hz + right[1]]), [bx, bz] = eye([hx + front[0], 0, hz + front[1]]);

  const xs = corners.map(([x]) => x), zs = corners.map(([, z]) => z), [x0, z0] = [Math.min(...xs), Math.min(...zs)];
  return {
    frame: { x: l, y: t, w: r - l, h: u - t },
    behind: other && { plate: path(eye, ghost.map(({ a }) => up(a, -DOWN))), lines: [...floor(ghost, -DOWN + 0.03), ...tall.filter(({ shown }) => shown).map(({ a, b }) => line(5.5, up(a, top), up(b, top))), ...poles.filter(hidden).map(post)] },
    slab: sides.filter(({ shown }) => !shown).map(({ a, b, inner }) => face(inner, up(a, 0), up(b, 0), up(b, -DOWN), up(a, -DOWN))),
    planks: planks(eye, [x0, z0], Math.max(...xs) - x0, Math.max(...zs) - z0), ground: path(eye, corners.map((p) => up(p, 0))),
    walls: order.flatMap((side) => wall(side, sides.indexOf(side))),
    inside: floor(ghost.filter((side) => !against(side)), 0.012), posts: poles.filter((p) => !hidden(p)).map(post),
    text: `matrix(${[ax - ox, ay - oy, bx - ox, bz - oy].map((v) => ((v / 100) * fit).toFixed(4)).join(" ")} ${ox.toFixed(1)} ${oy.toFixed(1)})`,
    corner: tag && share(tag),
    above: tag ? [...sides, ...tall].filter(({ shown }) => shown).map(({ a, b }) => {
      const [p, q] = [a, b].map((at) => eye(up(at, high + RIM))).sort(([m], [n]) => m - n) as [[number, number], [number, number]], post = eye(tag)[0], lean = Math.max(0, (q[1] - p[1]) / (q[0] - p[0]));
      return { top: (q[1] + (post - q[0]) * lean - t) / (u - t), far: (post - q[0]) / (r - l), lean };
    }) : [],
    // 안으로 꺾인 벽의 길이는 다른 벽 위에 떠 보여서 적지 않고, 마주 보는 벽과 길이가 같으면 앞쪽에만 적는다
    lengths: sides.filter((side) => side.long >= 0.7 && corners.every((p) => within(side, p) > -1e-6) && !(side.shown && sides.some((s) => !s.shown && Math.abs(s.long - side.long) < 0.05 && dot(s.along, side.along) < -0.99))).map((side) => {
      const y = side.shown ? high + RIM : -DOWN, [ax, ay] = eye(up(side.a, y)), [bx, by] = eye(up(side.b, y)), flat = Math.hypot(bx - ax, by - ay), [left, top] = share(up(step(side, side.a, side.long / 2, 0), y));
      return { long: side.long, left, top, away: [(by - ay) / flat, (ax - bx) / flat] };
    }),
  };
}
