import { BED, DESK } from "./size.ts";

/** 방 안의 자리(m). 뒤쪽 모서리의 바닥이 원점이고, x는 뒷벽을 따라 오른쪽, y는 위, z는 옆벽을 따라 앞쪽이다. */
export type Spot = readonly [x: number, y: number, z: number];
export type Eye = (spot: Spot) => [x: number, y: number];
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

const path = (eye: Eye, spots: Spot[], open?: "open") => `M${spots.map((s) => eye(s).map((n) => n.toFixed(1)).join(" ")).join("L")}${open ? "" : "Z"}`;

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

/** 마룻널. 앞뒤로 0.475m마다 한 줄이고, 색 셋을 돌려 쓴다. */
function planks(eye: Eye, side: number): Shape[] {
  const WIDE = 0.475, LONG = 1.9, rows = Array.from({ length: Math.ceil(side / WIDE) }, (_, i) => i);
  const strip = (i: number) => path(eye, [[0, 0, i * WIDE], [side, 0, i * WIDE], [side, 0, Math.min(side, (i + 1) * WIDE)], [0, 0, Math.min(side, (i + 1) * WIDE)]]);
  const joints = rows.flatMap((i) => {
    const first = (((i % 4) * 197 + 60) % 512) / 512 * LONG;
    return Array.from({ length: Math.ceil((side - first) / LONG) }, (_, k) => path(eye, [[first + k * LONG, 0, i * WIDE], [first + k * LONG, 0, Math.min(side, (i + 1) * WIDE)]], "open"));
  });
  const seams = rows.slice(1).map((i) => path(eye, [[0, 0, i * WIDE], [side, 0, i * WIDE]], "open"));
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
};
/** 한 변이 side(m)인 방과, 겹쳐 볼 other(m)인 방의 테두리. 견줄 방이 없으면 null이다. */
export function drawRoom(eye: Eye, side: number, other: number | null): Drawn {
  const white = (by: number[], ...spots: Spot[]): Shape => ({ d: path(eye, spots), fill: lit("#ffffff", by) });
  const rim = (at: Spot, size: Spot): Shape => ({ d: path(eye, outline(at, size)), fill: INK });
  const pane = (x: number, y: number, w: number, h: number, fill: string): Shape => ({ d: path(eye, [[x, y, 0.03], [x + w, y, 0.03], [x + w, y + h, 0.03], [x, y + h, 0.03]]), fill });
  const parts = furniture(side), ground: Spot[] = [[0, 0, 0], [side, 0, 0], [side, 0, side], [0, 0, side]], back: Spot[] = [[0, 0, 0], [side, 0, 0], [side, HIGH, 0], [0, HIGH, 0]];
  const lines = other === null ? [] : ghost(eye, side, other), out = other !== null && other > side;
  return {
    behind: out ? { plate: path(eye, [[0, -DOWN, 0], [other, -DOWN, 0], [other, -DOWN, other], [0, -DOWN, other]]), lines } : null,
    walls: [
      white(FRONT, ...back), white(SIDE, [side, -DOWN, 0], [side, HIGH, 0], [side, HIGH, -THICK], [side, -DOWN, -THICK]),
      white(SIDE, [0, 0, 0], [0, HIGH, 0], [0, HIGH, side], [0, 0, side]), white(FRONT, [0, -DOWN, side], [0, HIGH, side], [-THICK, HIGH, side], [-THICK, -DOWN, side]),
      white(FRONT, [-THICK, -DOWN, side], [-THICK, 0, side], [side, 0, side], [side, -DOWN, side]), white(SIDE, [side, -DOWN, side], [side, 0, side], [side, 0, -THICK], [side, -DOWN, -THICK]),
    ],
    rim: [rim([-THICK, HIGH, -THICK], [side + THICK, RIM, THICK]), rim([-THICK, HIGH, -THICK], [THICK, RIM, side + THICK])],
    planks: planks(eye, side),
    shade: shadows(eye, parts), ground: path(eye, ground), back: path(eye, back),
    window: side >= 2.8 ? [pane(1.2, 0.95, 1.5, 1.1, "#f1efeb"), pane(1.26, 1.01, 0.665, 0.98, "#bfe6ff"), pane(1.975, 1.01, 0.665, 0.98, "#bfe6ff")] : [],
    inside: out ? [] : lines,
    furniture: parts.flatMap((p) => (isBox(p) ? boxShapes(eye, p) : [{ d: path(eye, [p.from, p.to], "open"), line: p.color, width: p.width * 100 }])),
  };
}

/** 바닥에 눕힌 글자의 자리. 글자 크기 1은 1cm다. 견줄 방의 선이 숫자를 지나지 않게 작은 쪽 방 안에 둔다. */
export function floorText(eye: Eye, side: number, other: number | null): string {
  const least = Math.min(side, other ?? side), fit = Math.min(1, (least - 1.4) / 2.35), x = 1.32 + (least - 1.32) / 2, z = least - 0.86 * fit;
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
