import { type Axes, CEILING, type Vec } from "./pose.ts";
import type { ScanWords } from "../words.ts";
import { type Edge, REACH } from "./frame.ts";
import type { Plan, Point } from "./outline.ts";

const INK = "#17150f", TAPE = "#ffd21f", WHITE = "#fff", LINE = "#cbc6b9", RED = "#c91d0c";
const RAD = Math.PI / 180;
type Spot = [x: number, y: number];
/** 지금 카메라 화면. 길이는 px이고, focal은 이 화면에서의 초점 거리, top은 벽 길이를 적어도 되는 맨 위다. */
export type View = { axes: Axes; focal: number; width: number; height: number; top: number };
type Font = (size: number) => string;
type Words = Pick<ScanWords, "wall" | "hole">;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 휴대폰에서 본 자리가 화면의 어디에 오는지. nearest보다 가깝거나 뒤에 있으면 null이다. */
function onScreen({ axes: { right, up, ahead }, focal, width, height }: View, at: Vec, nearest: number): Spot | null {
  const depth = dot(ahead, at);
  return depth < nearest ? null : [width / 2 + (focal * dot(right, at)) / depth, height / 2 - (focal * dot(up, at)) / depth];
}
/** 방의 자리를 북쪽이 위인 땅으로 돌린다. */
const turnBack = (tilt: number, [x, y]: Point): Point => [x * Math.cos(tilt) + y * Math.sin(tilt), y * Math.cos(tilt) - x * Math.sin(tilt)];

/** AI가 찾은 선을 카메라 화면의 제자리에 그린다. 방을 찾기 전에는 점, 찾은 뒤에는 방의 모서리와 벽의 길이다. */
export function drawFound(g: CanvasRenderingContext2D, view: View, edges: Edge[], plan: Plan | null, font: Font, words: Words) {
  g.clearRect(0, 0, view.width, view.height);
  if (plan) return drawWalls(g, view, plan, font, words);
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

function drawWalls(g: CanvasRenderingContext2D, view: View, { corners, walls, openings, tilt, held }: Plan, font: Font, words: Words) {
  const [ax, ay] = view.axes.ahead, flat = Math.hypot(ax, ay) || 1;
  const put = ([x, y]: Point, z: number) => { const [u, v] = turnBack(tilt, [x, y]); return onScreen(view, [u - (REACH * ax) / flat, v - (REACH * ay) / flat, z - held], 0.12); };
  /** 화면 뒤로 넘어가는 선이 뒤집히지 않게 스물네 토막으로 나눠 긋는다. */
  const between = (a: Point, b: Point, share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
  const line = (a: Point, low: number, b: Point, high: number, wide: number) => {
    const spots = Array.from({ length: 25 }, (_, i) => put(between(a, b, i / 24), low + ((high - low) * i) / 24));
    for (const [color, more] of [["rgb(23 21 15 / 0.55)", 3], [TAPE, 0]] as const) {
      g.beginPath();
      spots.forEach((at, i) => { if (at) g[spots[i - 1] ? "lineTo" : "moveTo"](...at); });
      g.lineWidth = wide + more;
      g.strokeStyle = color;
      g.stroke();
    }
  };
  const label = (text: string, [x, y]: Spot, size: number, back: string, color: string) => {
    g.font = font(size);
    const half = g.measureText(text).width / 2 + size * 0.7;
    g.fillStyle = back;
    g.beginPath();
    g.roundRect(x - half, y - size, half * 2, size * 2, 6);
    g.fill();
    g.fillStyle = color;
    g.fillText(text, x, y + 1);
  };
  g.lineCap = g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "middle";

  // 천장이 한 단 낮은 벽은 그 높이에 그린다
  const tops = walls.map(({ lower }) => held + (CEILING - held) / lower);
  const sides = corners.map((a, i) => ({ a, b: corners[(i + 1) % corners.length]!, top: tops[i]!, before: tops.at(i - 1)! }));
  for (const { a, b, top, before } of sides) {
    line(a, 0, a, Math.max(top, before), 3);
    line(a, top, b, top, 5);
    line(a, 0, b, 0, 3);
  }
  for (const { a, b, top } of sides) {
    const long = Math.hypot(a[0] - b[0], a[1] - b[1]);
    // 이름표는 화면 위의 안내와 아래의 평면도에 가리지 않는 곳에 단다
    const seen = Array.from({ length: 41 }, (_, i) => put(between(a, b, i / 40), top)).filter((at): at is Spot => at !== null && at[0] > 60 && at[0] < view.width - 60 && at[1] > view.top && at[1] < view.height - 250);
    if (long < 0.7 || seen.length < 3 || Math.hypot(seen[0]![0] - seen.at(-1)![0], seen[0]![1] - seen.at(-1)![1]) < 130) continue;
    label(words.wall(long), seen[seen.length >> 1]!, 17, TAPE, INK);
  }
  for (const { name, from, to } of openings) {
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
