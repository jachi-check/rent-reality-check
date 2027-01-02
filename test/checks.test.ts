import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Asked, askedTotal } from "../lib/asked.ts";
import { pinsOf, seenHere } from "../lib/scan/checks.ts";
import { type Edge, REACH } from "../lib/scan/frame.ts";
import { backedBy, drawFound, type View } from "../lib/scan/live-draw.ts";
import type { Opening, Plan, Point } from "../lib/scan/outline.ts";
import { CEILING } from "../lib/scan/pose.ts";
import { CHECK_TIPS, SCAN_WORDS } from "../lib/words.ts";

const { said } = askedTotal((JSON.parse(readFileSync(new URL("../data/asked.json", import.meta.url), "utf8")) as Asked[]).flatMap((q) => q.weeks));

test("방에서 볼 것은 창부터 돌고, 방 크기와 중개사에게 물을 것은 빼고, 하나하나 보는 방법이 있다", () => {
  const list = seenHere(said);
  assert.deepEqual(list.slice(0, 2).map(({ topic }) => topic), ["sun", "air"]);
  assert.ok(!list.some(({ spot }) => spot === "바닥" || spot === "질문"));
  for (const { topic } of list) assert.ok(CHECK_TIPS[topic], topic);
  for (const spot of ["창", "손"]) { const n = list.filter((s) => s.spot === spot).map((s) => s.answers); assert.deepEqual(n, n.toSorted((a, b) => b - a), spot); }
});

/** 가운데에 선 4×3m 네모 방. 모서리는 왼쪽 아래부터 시계 방향이다. */
const corners: Point[] = [[-2, -1.5], [-2, 1.5], [2, 1.5], [2, -1.5]];
const walls = ([[-1, 0], [0, 1], [1, 0], [0, -1]] as Point[]).map((normal, i) => ({ normal, away: i % 2 ? 1.5 : 2, lower: 1 }));
const shape = { left: 2, right: 2, top: 1.5, bottom: 1.5, dent: -1, dentX: 0, dentY: 0, tilt: 0, high: 2.3, held: 1.45, awayA: 0, awayB: 0, deepA: 0, deepB: 0, low: 0, lowDeep: 0 };
const plan = (openings: Opening[]) => ({ corners, walls, openings, tilt: 0, held: 1.45, shape } as unknown as Plan);
const at = (name: Opening["name"], turn: number, half = 0.3): Opening => ({ name, from: turn - half, to: turn + half });
const spots = (p: Plan, topic: string) => pinsOf(p).flatMap((x) => (x.topic === topic && "at" in x ? [x.at] : []));

test("이름표는 창, 하나뿐인 문, 천장 구석마다, 창과 문이 없는 긴 벽마다 붙는다", () => {
  const room = plan([at("창", 0.35), at("문", Math.PI / 2, 0.25)]);
  assert.deepEqual(pinsOf(room).slice(0, 2).map(({ topic }) => topic), ["sun", "lock"]);
  assert.deepEqual(spots(room, "mold"), corners);
  assert.deepEqual(spots(room, "noise"), [[-2, 0], [0, -1.5]]);
});

test("방 안으로 튀어나온 모서리에는 구석 이름표를 붙이지 않는다", () => {
  const bent: Point[] = [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]];
  assert.deepEqual(spots({ ...plan([]), corners: bent }, "mold"), bent.filter((_, i) => i !== 2));
});

test("문이 여럿이면 어느 것이 현관인지 몰라서 도어락을 붙이지 않는다", () => {
  assert.ok(!pinsOf(plan([at("문", Math.PI / 2, 0.25), at("문", Math.PI, 0.25)])).some(({ topic }) => topic === "lock"));
});

/** 방의 천장 선을 2도마다 본 것. 휴대폰은 늘 보는 쪽으로 REACH만큼 나가 있다 */
function ceilingOf(room: Point[], held: number): Edge[] {
  return Array.from({ length: 180 }, (_, i) => {
    const turn = (i * Math.PI) / 90, [dx, dy] = [Math.sin(turn), Math.cos(turn)], [ox, oy] = [REACH * dx, REACH * dy];
    const far = Math.min(...room.flatMap(([ax, ay], k) => {
      const [bx, by] = room[(k + 1) % room.length]!, [ex, ey] = [bx - ax, by - ay], cross = dx * ey - dy * ex, t = ((ax - ox) * ey - (ay - oy) * ex) / cross, s = ((ax - ox) * dy - (ay - oy) * dx) / cross;
      return Math.abs(cross) > 1e-9 && t > 0 && s >= 0 && s <= 1 ? [t] : [];
    }));
    return { kind: "ceiling", turn, reach: far / (CEILING - held), sure: 1, door: false, across: 0, tall: 0, front: turn };
  });
}
/** turn 쪽을 볼 때 화면에 적히는 글. lift는 휴대폰을 위로 든 각도(라디안) */
function written(room: Plan, turn: number, { edges = ceilingOf(room.corners, room.held), sunny = null as string | null, lift = 0 } = {}) {
  const texts: string[] = [], g = new Proxy({}, { get: (_, key) => (key === "fillText" ? (text: string) => void texts.push(text) : key === "measureText" ? (text: string) => ({ width: text.length * 12 }) : () => {}), set: () => true });
  const axes = { right: [Math.cos(turn), -Math.sin(turn), 0], up: [-Math.sin(turn) * Math.sin(lift), -Math.cos(turn) * Math.sin(lift), Math.cos(lift)], ahead: [Math.sin(turn) * Math.cos(lift), Math.cos(turn) * Math.cos(lift), Math.sin(lift)] } as View["axes"];
  drawFound(g as CanvasRenderingContext2D, { axes, focal: 600, width: 390, height: 844, top: 130, bottom: 594 }, [], room, backedBy(room, edges), (size) => `${size}px`, SCAN_WORDS, pinsOf(room).map(({ topic }) => ({ topic, name: topic, count: "39번", tip: "" })), () => sunny);
  return texts.filter(Boolean);
}

test("찍는 화면에는 지금 보는 쪽의 이름표만 뜨고, 창에는 창이라는 말 대신 채광이 붙는다", () => {
  const room = plan([at("창", 0.05), at("문", Math.PI / 2, 0.25)]);
  assert.ok(written(room, 0).includes("sun"));
  assert.ok(!written(room, 0).includes(SCAN_WORDS.hole("창")));
  assert.ok(written(room, Math.PI / 2).includes("lock"));
  assert.ok(written(room, -Math.PI / 2).includes("noise"));
  assert.ok(!written(room, -Math.PI / 2).includes("sun"));
});

test("창 이름표에는 해 드는 시각을 적고, 창이 보는 쪽을 모르면 AI가 말한 횟수를 적는다", () => {
  const room = plan([at("창", 0.05)]), sunny = "11시부터";
  assert.ok(written(room, 0, { sunny }).includes(sunny));
  assert.ok(!written(room, 0, { sunny }).includes("39번"));
  assert.ok(written(room, 0).includes("39번"));
  assert.ok(!written(room, -Math.PI / 2, { sunny }).includes(sunny));
});

test("천장을 보려고 20도 들고 돌아도 창 이름표가 아래의 평면도에 가리지 않는다", () => {
  assert.ok(written(plan([at("창", 0.05)]), 0, { lift: Math.PI / 9 }).includes("sun"));
});

test("꺾인 방을 네모로 잘못 짐작하는 동안에는 없는 구석과 벽에 아무것도 붙이지 않는다", () => {
  const bent: Point[] = [[-2, -1.5], [-2, 1.5], [0.6, 1.5], [0.6, 0.2], [2, 0.2], [2, -1.5]], guess = plan([]), edges = ceilingOf(bent, 1.45), backed = backedBy(guess, edges);
  // 네모의 오른쪽 위 구석은 꺾인 벽 뒤에 있어서 안 보인다
  assert.equal(backed[1]!.at(-1), false);
  assert.equal(backed[2]![0], false);
  assert.ok(backed[0]!.every(Boolean) && backed[3]!.every(Boolean));
  const corner = Math.atan2(2, 1.5), wall = SCAN_WORDS.wall(3);
  assert.ok(written(guess, corner).includes("mold"));
  assert.ok(!written(guess, corner, { edges }).includes("mold"));
  assert.ok(written(guess, Math.PI / 2).includes(wall));
  assert.ok(!written(guess, Math.PI / 2, { edges }).includes(wall));
});

test("아직 안 본 쪽은 맞는지 어긋나는지 정하지 않는다", () => {
  const room = plan([]);
  assert.deepEqual(new Set(backedBy(room, []).flat()), new Set([null]));
});

test("창이 보는 쪽을 모르면 시각을 말하지 않는다", () => {
  const { checks } = SCAN_WORDS;
  assert.equal(checks.sides.length, 8);
  assert.match(checks.sun(225, 1), /^1월엔 11\u2060~\u206017시에 해가 들어요$/);
  assert.deepEqual(SCAN_WORDS.kept.looked({ facing: null, checked: [] }), []);
  assert.deepEqual(SCAN_WORDS.kept.looked({ facing: 225, checked: ["sun", "mold"] }), ["남서쪽 창", "2개 확인함"]);
});
