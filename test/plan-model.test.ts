import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeTops, badgeWide, drawPlan, eyeFrom, layPlan, likeRoom, smallFirst, type DrawnPlan, type PlanHole, type Points } from "../lib/model-room.ts";
import { baseRoom } from "../lib/room.ts";
import { layOver } from "../lib/scan/kept.ts";

const BOX: [number, number][] = [[-1.7, 2.4], [1.7, 2.4], [1.7, -2], [-1.7, -2]];
const BENT: [number, number][] = [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]];
const HALL: [number, number][] = [[2.4, 1.6], [2.4, -2], [2, -2], [2, -2.7], [0.3, -2.7], [0.3, -2], [-1.6, -2], [-1.6, -1.7], [-3.2, -1.7], [-3.2, -0.6], [-1.6, -0.6], [-1.6, 1.6]];
const LONG: [number, number][] = [[-1.3, 2.6], [1.3, 2.6], [1.3, -2.6], [-1.3, -2.6]], SMALL: [number, number][] = [[-1.2, 1.5], [1.2, 1.5], [1.2, -1.5], [-1.2, -1.5]];
const areaOf = (corners: Points) => Math.abs(corners.reduce((sum, [ax, ay], i) => { const [bx, by] = corners[(i + 1) % corners.length]!; return sum + ax * by - bx * ay; }, 0)) / 2;
const over = (mine: Points, corners: Points) => ({ corners, small: areaOf(corners) < areaOf(mine) - 1e-9 });
/** 모양이 다른 방을 겹치는 모든 짝 */
const PAIRS = [BOX, BENT, HALL, LONG, SMALL].flatMap((mine, _, all) => all.filter((kept) => kept !== mine).map((kept) => [mine, over(mine, layOver(mine, kept))] as const));
const WINDOW: PlanHole = { name: "창", wall: 0, from: 0.5, to: 2.1 };

const spots = (d: string) => d.replaceAll("Z", "").split(/[ML]/).filter(Boolean).map((p) => p.split(" ").map(Number) as [number, number]);
const outside = ({ frame: { x, y, w, h }, behind, slab, walls, inside, onWalls }: DrawnPlan) =>
  [...slab, ...walls, ...onWalls, ...inside, ...(behind ? [...behind.lines, { d: behind.plate }] : [])].flatMap(({ d }) => spots(d)).filter(([px, py]) => px < x || px > x + w || py < y || py > y + h);

test("한 바퀴 돌려도, 견줄 방을 겹쳐도 그림이 틀 밖으로 나가지 않는다", () => {
  for (const corners of [BOX, BENT]) for (const other of [null, 0.5, 1.6]) {
    const plan = layPlan(corners, 2.3, [WINDOW]);
    for (let spin = 0; spin < 360; spin += 15) assert.deepEqual(outside(drawPlan(plan, plan.turn + spin, other === null ? null : over(corners, likeRoom(corners, other)), "4.5평")), [], `${corners.length}모서리 ${other} ${spin}도`);
  }
  for (const [mine, other] of PAIRS) for (let spin = 0; spin < 360; spin += 45) assert.deepEqual(outside(drawPlan(layPlan(mine, 2.3, []), spin, other, "4.5평")), [], `${mine.length}모서리에 ${other.corners.length}모서리 ${spin}도`);
});

/** 그림 1cm가 k px일 때 이름표의 윗변(px). 그림의 맨 위가 0이다 */
const badgeTop = (drawn: DrawnPlan, label: string, k: number) => Math.max(-34, Math.min(...badgeTops(drawn, label).map((list) => Math.max(...list.map(({ share, px }) => share * drawn.frame.h * k - px)))));
/** 점이 방 안에 있는지 */
const holds = (corners: Points, [x, y]: readonly [number, number]) => corners.reduce((inside, [ax, ay], i) => { const [bx, by] = corners[(i + 1) % corners.length]!; return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !inside : inside; }, false);

/** 390px 화면에서 그림 1cm의 px. 그림의 너비는 350px, 높이는 343px까지다 */
const PHONE = ({ frame: { w, h } }: DrawnPlan) => Math.min(350 / w, 343 / h);
/** 모서리의 높이 high가 화면에 찍히는 자리와, 이름표가 달린 자리 */
const looks = (mine: Points, spin: number, other: ReturnType<typeof over>) => {
  const plan = layPlan(mine, 2.3, []), eye = eyeFrom(plan.turn + spin, 0), drawn = drawPlan(plan, plan.turn + spin, other, "4.5평", { name: "지금 사는 방", cm: 29 }), { frame, corner } = drawn;
  return { drawn, at: ([x, y]: readonly [number, number], high: number) => eye([x - plan.middle[0], high, plan.middle[1] - y]), tip: [frame.x + corner![0] * frame.w, frame.y + corner![1] * frame.h] as [number, number] };
};
const near = (p: readonly [number, number], q: readonly [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.1;
const TURNS = Array.from({ length: 24 }, (_, i) => i * 15);

test("작은 방의 이름은 바닥에서 두 방이 겹친 자리에, 큰 방의 이름은 그 방의 벽 꼭대기에 단다", () => {
  assert.deepEqual(smallFirst([{ name: "이 방", area: 12.8 }, { name: "본 방 1", area: 9 }]).map(({ name }) => name), ["본 방 1", "이 방"]);
  assert.deepEqual(smallFirst([{ name: "이 방", area: 9 }, { name: "본 방 1", area: 9 }]).map(({ name }) => name), ["이 방", "본 방 1"]);
  for (const [mine, other] of PAIRS) for (const spin of TURNS) {
    const { drawn: { onWalls, behind, text }, at, tip } = looks(mine, spin, other), says = `${mine.length}모서리에 ${JSON.stringify(other)} ${spin}도`;
    if (!other.small) { assert.ok(other.corners.some((p) => near(at(p, 2.325), tip)), says); continue; }
    // 이름표는 이 방의 벽 윗면에 닿고, 글자의 가운데는 두 방의 안쪽이다. 작은 방은 바닥에만 긋는다
    assert.ok(mine.some((p) => near(at(p, 2.35), tip)), says);
    const [x, y] = text.match(/[-\d.]+/g)!.slice(4).map(Number) as [number, number], floor = (corners: Points) => holds(corners.map((p) => at(p, 0)), [x, y]);
    assert.ok(floor(mine) && floor(other.corners), says);
    assert.ok(![...onWalls, ...behind!.lines].some(({ d }) => spots(d).some((spot) => other.corners.some((p) => near(at(p, 2.325), spot)))), says);
  }
});

test("이름표는 겹친 방의 윗선이 보이는 모서리 가운데 가장 오른쪽 것에 달고, 기둥도 윗선이 보이는 모서리에만 세운다", () => {
  /** 이 방의 벽과 바닥에 덮이거나 far보다 가깝게 붙은 자리 */
  const covered = ({ walls, slab, ground }: DrawnPlan, [x, y]: readonly [number, number], far: number) => [[0, 0], ...Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8) * far, Math.sin((i * Math.PI) / 8) * far])].some(([m, n]) => [...walls, ...slab, { d: ground }].some(({ d }) => holds(spots(d), [x + m!, y + n!])));
  const alike = [BOX, BENT, HALL].flatMap((mine) => [1.02, 1.6].map((by) => [mine, over(mine, likeRoom(mine, by))] as const));
  for (const [mine, other] of [...PAIRS, ...alike].filter(([, { small }]) => !small)) for (const spin of TURNS) {
    const { drawn, at, tip } = looks(mine, spin, other), says = `${mine.length}모서리에 ${JSON.stringify(other)} ${spin}도`, lines = drawn.behind!.lines.map(({ d }) => spots(d));
    const tops = other.corners.map((p) => at(p, 2.325)).filter((p) => lines.some((line) => line.some((spot) => near(spot, p)))), seen = tops.filter((p) => !covered(drawn, p, 8));
    assert.ok(seen.every(([x]) => x < tip[0] + 0.1), `더 오른쪽이 보인다: ${says}`);
    // 이름표를 단 모서리가 가려졌으면 보이는 모서리가 하나도 없고, 그때만 숨은 윗선을 벽 위에 긋는다
    const drawnOver = drawn.onWalls.some(({ d }) => spots(d).some((spot) => near(spot, tip)));
    if (seen.length) assert.ok(!drawnOver, says);
    if (covered(drawn, tip, 0)) assert.ok(drawnOver, says);
    const posts = lines.filter(([p, q]) => other.corners.some((c) => near(at(c, 2.325), p!) && near(at(c, -0.17), q!)));
    assert.ok(posts.every(([p]) => !covered(drawn, p!, 4)), says);
  }
  // 네모난 방에 큰 ㄱ자 방: 오른쪽 모서리들은 이 방에 가려서 뒤쪽 꼭대기에 짧게 단다
  const seen: Points = [[-1.5, 1.8], [1.5, 1.8], [1.5, -1.8], [-1.5, -1.8]], bent = over(seen, layOver(seen as [number, number][], BENT)), { drawn, at, tip } = looks(seen, 0, bent), k = PHONE(drawn);
  assert.ok(near(tip, bent.corners.map((p) => at(p, 2.325)).reduce((a, b) => (b[1] < a[1] ? b : a))));
  assert.ok((tip[1] - drawn.frame.y) * k - badgeTop(drawn, "지금 사는 방 3.9평", k) - 29 < 45);
});

test("이 방 안에 드는 방은 네 변을 다 한 굵기로 긋고, 같은 모양의 작은 방은 네 변이 고르게 떨어진다", () => {
  /** 바닥 위에 온전히 그은 변의 수와, 바닥 아래로 내려가거나 굵기가 다른 선의 수 */
  const count = (mine: Points, corners: Points, spin = 0) => {
    const { drawn: { inside, onWalls, behind }, at } = looks(mine, spin, over(mine, corners)), lines = [...inside, ...onWalls];
    return [corners.filter((a, i) => { const [p, q] = [a, corners[(i + 1) % corners.length]!].map((c) => at(c, 0.012)) as [[number, number], [number, number]]; return lines.some(({ d }) => { const [m, n] = spots(d); return near(m!, p) && near(n!, q); }); }).length, behind!.lines.length + lines.filter(({ width }) => width !== lines[0]!.width).length];
  };
  for (const mine of [BOX, BENT, HALL]) for (const by of [0.97, 0.6]) for (const spin of [0, 90, 205]) assert.deepEqual(count(mine, likeRoom(mine, by), spin), [mine.length, 0], `${mine.length}모서리 ${by}배 ${spin}도`);
  const [left, , , right] = likeRoom(BOX, 0.9).map(([x, y]) => [x + 1.7, 2.4 - y]) as [number, number][];
  assert.ok(Math.abs(left![0] - (3.4 - (likeRoom(BOX, 0.9)[1]![0] + 1.7))) < 1e-9 && Math.abs(left![1] - (4.4 - right![1])) < 1e-9);
  // 5cm 안쪽으로 나간 변은 온전히 긋고, 더 나간 변만 바닥 아래로 내린다
  const room = (more: number): Points => [[-1.7 - more, 2], [1.7 + more, 2], [1.7 + more, -1.6], [-1.7 - more, -1.6]];
  assert.deepEqual(count(BOX, room(0)), [4, 0]);
  assert.deepEqual(count(BOX, room(0.04)), [4, 0]);
  assert.notEqual(count(BOX, room(0.08))[1], 0);
});

test("앞에 선 벽 뒤로 들어간 테두리는 벽 위에 긋지 않는다", () => {
  const { drawn: { inside, onWalls } } = looks(HALL, 205, over(HALL, likeRoom(HALL, 0.8)));
  assert.ok(inside.length > 0);
  assert.equal(inside.length + onWalls.length, HALL.length);
});

test("이 방의 바닥은 다 마루고, 겹친 방은 그 위를 선으로만 지난다", () => {
  for (const [mine, other] of PAIRS) {
    const plan = layPlan(mine, 2.3, []), { inside, onWalls } = drawPlan(plan, plan.turn, other, "4.5평");
    assert.deepEqual([...inside, ...onWalls].filter(({ fill }) => fill), []);
  }
  const plan = layPlan(BOX, 2.3, []);
  assert.ok(drawPlan(plan, plan.turn, over(BOX, BOX), "4.5평").corner && drawPlan(plan, plan.turn, null, "4.5평").corner === null);
});

test("바닥에 적는 이름은 방이 작아도 줄지 않고, 390px 화면에서 글자의 높이가 11px 아래로 내려가지 않는다", () => {
  const alike = [BOX, BENT, HALL].flatMap((mine) => [0.3, 0.6, 0.97, 1.6].map((by) => [mine, over(mine, likeRoom(mine, by))] as const));
  for (const [mine, other] of [...PAIRS, ...alike]) for (const spin of TURNS) {
    const { drawn } = looks(mine, spin, other), [a, b, c, d] = drawn.text.match(/[-\d.]+/g)!.map(Number) as [number, number, number, number];
    // 한글의 높이는 글자 크기의 0.86배고, 누운 글자라 글줄에 곧은 쪽으로 잰다
    const high = (drawn.name * 0.86 * Math.abs(a * d - b * c)) / Math.hypot(a, b) * PHONE(drawn);
    assert.ok(high >= 11, `${mine.length}모서리에 ${JSON.stringify(other)} ${spin}도 ${high}`);
    // 넓이 숫자(95)는 늘 이름보다 크다
    assert.ok(drawn.name < 95, `${mine.length}모서리에 ${JSON.stringify(other)} ${spin}도 ${drawn.name}`);
  }
});

test("겹친 방의 선이 넓이 글자를 지나지 않는다", () => {
  // 가로로 넓은 방에서는 꺾인 방의 안쪽 모서리가 글자 바로 아래로 온다
  const wide: Points = [[-1.8, 1.4], [1.8, 1.4], [1.8, -1.4], [-1.8, -1.4]];
  for (const [mine, other] of [...PAIRS, [wide, over(wide, layOver(wide as [number, number][], BENT))] as const]) for (const [size, half] of [["4.5평", 100], ["3평", 66]] as const) {
    const plan = layPlan(mine, 2.3, []), { text, inside, onWalls, name } = drawPlan(plan, plan.turn, other, size, { name: "지금 사는 방", cm: 29 }), [a, b, c, d, x, y] = text.match(/[-\d.]+/g)!.map(Number) as [number, number, number, number, number, number];
    // 선 위의 점을 글자의 자리로 되돌려, 숫자가 적힌 칸(가로 half의 두 배, 세로 -10~75. 받침은 줄 아래로 내려온다)이나 이름이 적힌 칸(다섯 글자 폭)에 드는지 본다
    const hit = [...inside, ...onWalls].flatMap(({ d: line }) => { const [[p, q], [u, v]] = spots(line) as [[number, number], [number, number]]; return Array.from({ length: 101 }, (_, i) => [p + ((u - p) * i) / 100 - x, q + ((v - q) * i) / 100 - y] as const); })
      .map(([m, n]) => [(m * d - n * c) / (a * d - b * c), (n * a - m * b) / (a * d - b * c)] as const).filter(([m, n]) => (Math.abs(m) < half && n > -10 && n < 75) || (Math.abs(m) < name * 2.4 && n > -36 - name * 0.8 && n < -36 + name * 0.1));
    assert.deepEqual(hit.map((p) => p.map(Math.round)), [], `${mine.length}모서리에 ${other.corners.length}모서리`);
  }
});

test("벽 길이는 실제 길이로 적고, 마주 보는 같은 길이는 한 번만 적는다", () => {
  const long = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []); return drawPlan(plan, plan.turn, null, "4.5평").lengths.map(({ long }) => long.toFixed(1)).sort(); };
  assert.deepEqual(long(BOX), ["3.4", "4.4"]);
  // 안으로 들어온 두 벽(2.0m와 1.4m)은 적지 않는다
  assert.deepEqual(long(BENT), ["1.9", "2.6", "3.9", "4.0"]);
});

test("통로와 움푹한 곳이 있어도 넓이 글자는 벽에 걸리지 않는 넓은 자리에 네모 방만큼 크게 적는다", () => {
  const nooks: [number, number][] = [[1.9, 2.3], [1.9, -1.8], [-3.1, -1.8], [-3.1, -0.5], [-1.5, -0.5], [-1.5, 2.3], [-0.2, 2.3], [-0.2, 3.1], [1.4, 3.1], [1.4, 2.3]];
  const size = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []), [a, b] = drawPlan(plan, plan.turn, null, "4.5평").text.match(/[-\d.]+/g)!.map(Number) as [number, number]; return Math.hypot(a, b); };
  assert.ok(size(nooks) > size(BOX) * 0.9, `${size(nooks)} ${size(BOX)}`);
  assert.deepEqual(outside(drawPlan(layPlan(nooks, 2.3, [WINDOW]), 45, over(nooks, likeRoom(nooks, 1.6)), "4.5평")), []);
});

test("통로 옆에 혼자 남는 짧은 벽은 세우지 않고, 짧아도 다른 벽과 이어진 벽은 세운다", () => {
  // 45도에서는 왼쪽 벽 가운데 통로 앞에 남는 0.3m 토막만 혼자다
  const standing = (corners: [number, number][]) => corners.length - drawPlan(layPlan(corners, 2.3, []), 45, null, "5.1평").slab.length;
  assert.equal(standing(HALL), standing(HALL.with(7, [-1.6, -0.9]).with(8, [-3.2, -0.9])) - 1);
});

test("휴대폰에서 이름표가 벽의 윗면에 닿지 않고, 선은 이름표의 폭 안에서 내려온다", () => {
  const alike = [BOX, BENT, HALL].flatMap((mine) => [0.5, 1.1, 1.6, 2.5].map((by) => [mine, over(mine, likeRoom(mine, by))] as const));
  for (const [corners, other] of [...alike, ...PAIRS]) for (const label of ["봉천동 5.7평", "지금 사는 방 5.7평", "Bongcheon-dong 19 m²"]) for (const spin of TURNS) {
    const { drawn } = looks(corners, spin, other), { frame, walls, corner } = drawn, k = 350 / frame.w, wide = badgeWide(label), post = corner![0] * 350, top = badgeTop(drawn, label, k);
    // 이름표의 오른쪽 끝은 모서리에서 39px 더 가되, 그림의 양 끝(본문 여백)을 넘지 않는다
    const right = Math.min(350, Math.max(wide, post + 39)), says = `${corners.length}모서리에 ${JSON.stringify(other)} ${label} ${spin}도`;
    assert.ok(post < right - 4 && post > right - wide + 4, says);
    // 벽의 윗면은 마지막에 그리는 검은 면이다. 둘레를 촘촘히 짚어 이름표(높이 29px) 안에 드는 점이 없는지 본다
    const rims = walls.filter(({ fill }) => fill === walls.at(-1)!.fill).map(({ d }) => spots(d).map(([x, y]) => [(x - frame.x) * k, (y - frame.y) * k] as const));
    const hit = rims.flatMap((rim) => rim.flatMap(([x, y], i) => { const [m, n] = rim[(i + 1) % rim.length]!; return Array.from({ length: 50 }, (_, j) => [x + ((m - x) * j) / 50, y + ((n - y) * j) / 50] as const); })).filter(([x, y]) => x > right - wide && x < right && y > top && y < top + 30);
    // 맨 위까지 올라간 이름표는 더 못 올라간다
    if (top > -34) assert.deepEqual(hit.map((p) => p.map(Math.round)), [], says);
  }
});

/** 예시 방을 돌려 본 그림과, 거기서 침대만 골라낸 것 */
const sampled = (spin: number, other: ReturnType<typeof over> | null = null) => {
  const { corners, high, holes, bed } = baseRoom(null, []), plan = layPlan(corners, high, holes), turn = plan.turn + spin, eye = eyeFrom(turn, 0), title = { name: "예시 방", cm: 29 };
  const drawn = drawPlan(plan, turn, other, "3.9평", title, { bed }), bare = drawPlan(plan, turn, null, "3.9평", title).walls.map(({ d }) => d), parts = drawn.walls.flatMap(({ d, line, fill }, i) => (fill && line && !bare.includes(d) ? [i] : []));
  return { corners, high, turn, drawn, parts, at: ([x, y]: readonly [number, number], up: number) => eye([x - plan.middle[0], up, plan.middle[1] - y]) };
};

test("예시 방의 침대는 어느 쪽에서 봐도 뒤에 선 벽보다 나중에, 앞을 가리는 벽보다 먼저 그린다", () => {
  const grid = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n), seen = { bed: 0, wall: 0 };
  for (const spin of TURNS) {
    const { corners, high, turn, drawn: { walls }, parts, at } = sampled(spin), rad = (turn * Math.PI) / 180;
    // 화면에서 같은 자리에 찍히는 두 점은 보는 사람 쪽으로 더 나온 것이 앞이다
    const spot = (x: number, y: number, up: number) => ({ on: at([x, y], up), near: x * Math.sin(rad) - y * Math.cos(rad) });
    // 침대는 1.0m×2.0m고, 창이 난 벽(y=2.4)과 그 옆 벽(x=1.2)의 구석에 있다
    const bed = grid(-0.86, 1.14, 12).flatMap((x) => grid(1.34, 2.34, 6).flatMap((y) => grid(0.05, 0.55, 3).map((up) => spot(x, y, up))));
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length]!, face = [at(p, 0), at(q, 0), at(q, high), at(p, high)], drawn = walls.findIndex(({ d }) => face.every((a) => spots(d).some((b) => near(a, b))));
      if (drawn < 0) return;
      const pairs = grid(0, 1, 24).flatMap((k) => grid(0, high, 14).map((up) => spot(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, up))).flatMap((a) => bed.filter((b) => Math.hypot(a.on[0] - b.on[0], a.on[1] - b.on[1]) < 4).map((b) => b.near - a.near));
      if (pairs.some((by) => by > 0.15)) { seen.bed++; assert.ok(drawn < parts[0]!, `${i}번 벽이 침대를 덮는다: ${spin}도`); }
      if (pairs.some((by) => by < -0.15)) { seen.wall++; assert.ok(drawn > parts.at(-1)!, `${i}번 벽 앞에 침대가 나온다: ${spin}도`); }
    });
  }
  assert.ok(seen.bed > 0 && seen.wall > 0, JSON.stringify(seen));
});

test("예시 방의 침대는 글자를 가리지 않고, 침대 밑을 지나는 선은 침대에 가린다", () => {
  let under = 0;
  for (const by of [0.6, 0.85, 1.3, 2.3]) for (const spin of TURNS) {
    const { corners } = baseRoom(null, []), { drawn: { walls, onWalls, text, name }, parts } = sampled(spin, over(corners, likeRoom(corners, by))), [a, b, c, d, x, y] = text.match(/[-\d.]+/g)!.map(Number) as [number, number, number, number, number, number];
    const bed = parts.map((i) => spots(walls[i]!.d)), covered = (p: readonly [number, number]) => bed.some((part) => holds(part, p)), says = `${by}배 ${spin}도`;
    // 이름이 적힌 칸(세 글자 폭)과 숫자가 적힌 칸
    const written = [[-name * 1.3, -36 - name * 0.8], [name * 1.3, -36 - name * 0.8], [-100, -10], [100, -10], [-100, 60], [100, 60], [0, 0]].map(([m, n]) => [x + m! * a + n! * c, y + m! * b + n! * d] as const);
    assert.deepEqual(written.filter(covered), [], says);
    const along = (d: string) => { const [[p, q], [u, v]] = spots(d) as [[number, number], [number, number]]; return Array.from({ length: 101 }, (_, i) => [p + ((u - p) * i) / 100, q + ((v - q) * i) / 100] as const); };
    assert.ok(!onWalls.some(({ d }) => along(d).some(covered)), says);
    under += walls.slice(0, parts[0]).filter(({ fill, d }) => !fill && along(d).some(covered)).length;
  }
  assert.ok(under > 0);
});

test("가장 큰 방에 틀을 맞추면 견줄 방을 바꿔도 이 방의 크기와 자리가 그대로다", () => {
  const plan = layPlan(BENT, 2.3, []), frame = (by: number, most?: Points) => drawPlan(plan, plan.turn, over(BENT, likeRoom(BENT, by)), "3.9평", null, { most }).frame, most = likeRoom(BENT, 2.3);
  assert.deepEqual([0.7, 1.4, 2.3].map((by) => frame(by, most)), Array(3).fill(frame(2.3)));
  assert.notDeepEqual(frame(1.4), frame(2.3));
});

test("처음에는 꺾인 안쪽 벽이 보이는 쪽에서 본다", () => {
  // 방을 어느 쪽으로 돌려 찍어도 보이는 벽이 넷이다
  const shown = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []); return drawPlan(plan, plan.turn, null, "3.9평").slab.length; };
  let corners = BENT;
  for (let i = 0; i < 4; i++) { assert.equal(corners.length - shown(corners), 4); corners = corners.map(([x, y]): [number, number] => [y, -x]); }
});
