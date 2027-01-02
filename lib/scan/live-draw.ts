import { type Axes, CEILING, type Vec } from "./pose.ts";
import type { ScanWords } from "../words.ts";
import { type Check, pinsOf } from "./checks.ts";
import { type Edge, REACH } from "./frame.ts";
import type { Plan, Point } from "./outline.ts";

const INK = "#17150f", TAPE = "#ffd21f", WHITE = "#fff", LINE = "#cbc6b9", RED = "#c91d0c";
const RAD = Math.PI / 180;
type Spot = [x: number, y: number];
/** 지금 카메라 화면. 길이는 px이고, focal은 이 화면에서의 초점 거리, top과 bottom은 안내와 평면도에 안 가려서 이름표를 달아도 되는 맨 위와 맨 아래다. */
export type View = { axes: Axes; focal: number; width: number; height: number; top: number; bottom: number };
type Font = (size: number) => string;
type Words = Pick<ScanWords, "wall" | "hole">;
type Sunny = (wall: number) => string | null;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 휴대폰에서 본 자리가 화면의 어디에 오는지. nearest보다 가깝거나 뒤에 있으면 null이다. */
function onScreen({ axes: { right, up, ahead }, focal, width, height }: View, at: Vec, nearest: number): Spot | null {
  const depth = dot(ahead, at);
  return depth < nearest ? null : [width / 2 + (focal * dot(right, at)) / depth, height / 2 - (focal * dot(up, at)) / depth];
}
/** 방의 자리를 북쪽이 위인 땅으로 돌린다. */
const turnBack = (tilt: number, [x, y]: Point): Point => [x * Math.cos(tilt) + y * Math.sin(tilt), y * Math.cos(tilt) - x * Math.sin(tilt)];

/** 벽마다 천장 선을 이만큼 나눈 자리에서 AI가 본 것과 견준다. */
const CUTS = 24;
/** 짐작한 방의 천장 선이 AI가 본 선과 맞는지. 벽마다 처음 모서리부터 끝 모서리까지고, 아직 안 본 곳은 null이다. */
export type Backed = (boolean | null)[][];
export function backedBy({ corners, walls, tilt, held }: Plan, edges: Edge[]): Backed {
  const ceiling = edges.filter(({ kind }) => kind === "ceiling");
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length]!, high = (CEILING - held) / walls[i]!.lower;
    const seen = ceiling.map(({ turn, reach, front }): Point => [REACH * Math.sin(front) + reach * high * Math.sin(turn), REACH * Math.cos(front) + reach * high * Math.cos(turn)]);
    return Array.from({ length: CUTS + 1 }, (_, k) => {
      const [x, y] = turnBack(tilt, [a[0] + ((b[0] - a[0]) * k) / CUTS, a[1] + ((b[1] - a[1]) * k) / CUTS]), far = Math.hypot(x, y);
      // 멀수록 눈높이에 가까워져서 AI 선의 거리도 크게 흔들린다
      if (seen.some(([u, v]) => Math.hypot(u - x, v - y) < 0.2 + 0.1 * far)) return true;
      return seen.some(([u, v]) => Math.abs(u * y - v * x) < 0.05 * far * Math.hypot(u, v) && u * x + v * y > 0) ? false : null;
    });
  });
}

/** AI가 찾은 선을 카메라 화면의 제자리에 그린다. 방을 찾기 전에는 점, 찾은 뒤에는 방의 모서리와 벽의 길이, 확인할 것의 이름표다. sunny는 그 벽의 창에 해 드는 시각이고, 창이 보는 쪽을 모르면 null이다. */
export function drawFound(g: CanvasRenderingContext2D, view: View, edges: Edge[], plan: Plan | null, backed: Backed, font: Font, words: Words, checks: Check[], sunny: Sunny) {
  g.clearRect(0, 0, view.width, view.height);
  if (plan) return drawWalls(g, view, plan, backed, font, words, checks, sunny);
  for (const { kind, turn, reach, sure } of edges) {
    const at = onScreen(view, [Math.sin(turn), Math.cos(turn), (kind === "ceiling" ? 1 : -1) / reach], 0.05);
    if (!at) continue;
    g.globalAlpha = Math.min(1, sure);
    g.fillStyle = kind === "ceiling" ? TAPE : WHITE;
    g.beginPath();
    g.arc(...at, 4.5, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

function drawWalls(g: CanvasRenderingContext2D, view: View, plan: Plan, backed: Backed, font: Font, words: Words, checks: Check[], sunny: Sunny) {
  const { corners, walls, openings, tilt, held } = plan;
  const [ax, ay] = view.axes.ahead, flat = Math.hypot(ax, ay) || 1;
  const put = ([x, y]: Point, z: number) => { const [u, v] = turnBack(tilt, [x, y]); return onScreen(view, [u - (REACH * ax) / flat, v - (REACH * ay) / flat, z - held], 0.12); };
  /** 화면 뒤로 넘어가는 선이 뒤집히지 않게 토막으로 나눠 긋는다. 벽의 선은 AI가 본 데와 그 사이만 긋는다. */
  const between = (a: Point, b: Point, share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
  const isDrawn = (seen: Backed[number], i: number) => seen[i] ?? Boolean(seen.slice(0, i).findLast((v) => v !== null) && seen.slice(i).find((v) => v !== null));
  const line = (a: Point, low: number, b: Point, high: number, wide: number, seen?: Backed[number]) => {
    const spots = Array.from({ length: CUTS + 1 }, (_, i) => (seen && !isDrawn(seen, i) ? null : put(between(a, b, i / CUTS), low + ((high - low) * i) / CUTS)));
    for (const [color, more] of [["rgb(23 21 15 / 0.55)", 3], [TAPE, 0]] as const) {
      g.beginPath();
      spots.forEach((at, i) => { if (at) g[spots[i - 1] ? "lineTo" : "moveTo"](...at); });
      g.lineWidth = wide + more;
      g.strokeStyle = color;
      g.stroke();
    }
  };
  /** 이미 그린 이름표의 자리. 겹치는 것은 나중에 그리는 쪽을 뺀다 */
  const taken: [left: number, top: number, right: number, bottom: number][] = [];
  const isFree = (left: number, top: number, right: number, bottom: number) => {
    const free = taken.every((t) => right + 4 < t[0] || left - 4 > t[2] || bottom + 4 < t[1] || top - 4 > t[3]);
    if (free) taken.push([left, top, right, bottom]);
    return free;
  };
  const label = (text: string, [x, y]: Spot, size: number, back: string, color: string) => {
    g.font = font(size);
    const half = g.measureText(text).width / 2 + size * 0.7;
    if (!isFree(x - half, y - size, x + half, y + size)) return;
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(x - half, y - size, half * 2, size * 2, 6);
    g.fill();
    g.fillStyle = color;
    g.fillText(text, x, y + 1);
  };
  /** 첫 화면의 방에 붙은 것과 같은 이름표. 점 위에 서고, 천장에 붙은 것은 점 아래로 매달린다 */
  const pin = (name: string, count: string, [x, y]: Spot, hangs: boolean) => {
    const wide = Math.max(...([[name, 17], [count, 14]] as const).map(([text, size]) => { g.font = font(size); return g.measureText(text).width; })) + 22, top = hangs ? y + 16 : y - 75, left = Math.max(8, Math.min(view.width - wide - 8, x - wide / 2));
    if (!isFree(left, Math.min(top, y - 7), left + wide, Math.max(top + 52, y + 7))) return;
    g.fillStyle = INK;
    g.fillRect(x - 1.5, hangs ? y : y - 24, 3, hangs ? 16 : 24);
    g.beginPath();
    g.roundRect(left, top, wide, 52, 8);
    g.fill();
    g.textAlign = "left";
    for (const [text, size, color, down] of [[name, 17, WHITE, 18], [count, 14, TAPE, 38]] as const) { g.font = font(size); g.fillStyle = color; g.fillText(text, left + 11, top + down); }
    g.textAlign = "center";
    g.beginPath();
    g.arc(x, y, 5.5, 0, 7);
    g.fillStyle = TAPE;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.stroke();
  };
  g.lineCap = g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "middle";

  // 천장이 한 단 낮은 벽은 그 높이에 그린다
  const tops = walls.map(({ lower }) => held + (CEILING - held) / lower);
  /** 벽 i가 시작하는 모서리를 AI가 본 선에서 찾았는지 */
  const isCorner = (i: number) => backed[i]![0] || backed.at(i - 1)![CUTS] || false;
  const sides = corners.map((a, i) => ({ a, b: corners[(i + 1) % corners.length]!, top: tops[i]!, before: tops.at(i - 1)!, seen: backed[i]!, isWhole: isCorner(i) && isCorner((i + 1) % corners.length) }));
  sides.forEach(({ a, b, top, before, seen }, i) => {
    if (isCorner(i)) line(a, 0, a, Math.max(top, before), 3);
    line(a, top, b, top, 5, seen);
    line(a, 0, b, 0, 3, seen);
  });
  const pins = pinsOf(plan);
  for (const p of pins) {
    // 구석과 벽은 짐작한 모양이 틀렸을 수 있어서 AI가 본 선과 맞을 때만 단다
    if (p.topic === "mold" ? !isCorner(p.wall) : p.topic === "noise" && !backed[p.wall]![CUTS / 2]) continue;
    const check = checks.find(({ topic }) => topic === p.topic), hangs = p.high === "천장", at = put(p.at, p.high === "천장" ? tops[p.wall]! : p.high);
    // 화면 위의 안내와 아래의 평면도에 가리지 않는 곳에만 단다
    if (check && at && at[0] > 20 && at[0] < view.width - 20 && at[1] > view.top - (hangs ? 20 : -72) && at[1] < view.bottom - (hangs ? 72 : 0)) pin(check.name, (p.topic === "sun" && sunny(p.wall)) || check.count, at, hangs);
  }
  for (const { a, b, top, isWhole } of sides) {
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
    // 이름표는 화면 위의 안내와 아래의 평면도에 가리지 않는 곳에 단다
    const seen = Array.from({ length: 41 }, (_, i) => put(between(a, b, i / 40), top)).filter((at): at is Spot => at !== null && at[0] > 60 && at[0] < view.width - 60 && at[1] > view.top && at[1] < view.bottom);
    if (!isWhole || long < 0.7 || seen.length < 3 || Math.hypot(seen[0]![0] - seen.at(-1)![0], seen[0]![1] - seen.at(-1)![1]) < 130) continue;
    label(words.wall(long), seen[seen.length >> 1]!, 17, TAPE, INK);
  }
  for (const { name, from, to } of openings) {
    if (pins.some(({ topic }) => topic === (name === "창" ? "sun" : "lock"))) continue;
    const turn = (from + to) / 2 + tilt, at = onScreen(view, [Math.sin(turn), Math.cos(turn), 0], 0.2);
    if (at && at[0] > 20 && at[0] < view.width - 20) label(words.hole(name), at, 16, INK, WHITE);
  }
}

/** 둘러본 쪽의 고리와 자라는 평면도. 처음 본 쪽이 위다. first와 turned는 도(°). */
export function drawMap(g: CanvasRenderingContext2D, size: number, { seen, plan, first, turned }: { seen: boolean[]; plan: Plan | null; first: number; turned: number }) {
  const middle = size / 2, metre = size / 9.5, each = 360 / seen.length;
  g.clearRect(0, 0, size, size);
  g.lineWidth = size / 40;
  seen.forEach((yes, i) => {
    g.beginPath();
    g.strokeStyle = yes ? INK : LINE;
    g.arc(middle, middle, middle - size / 35, (i * each - 90 - each * 0.4) * RAD, (i * each - 90 + each * 0.4) * RAD);
    g.stroke();
  });
  if (plan) {
    g.beginPath();
    for (const corner of plan.corners) { const [x, y] = turnBack(plan.tilt - first * RAD, corner); g.lineTo(middle + x * metre, middle - y * metre); }
    g.closePath();
    g.fillStyle = WHITE;
    g.fill();
    g.lineWidth = size / 47;
    g.lineJoin = "round";
    g.strokeStyle = INK;
    g.stroke();
  }
  const ahead = turned * RAD - Math.PI / 2;
  g.fillStyle = RED;
  g.beginPath();
  g.moveTo(middle, middle);
  g.arc(middle, middle, size / 6, ahead - 0.45, ahead + 0.45);
  g.closePath();
  g.globalAlpha = 0.35;
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(middle, middle, size / 33, 0, 7);
  g.fill();
}
