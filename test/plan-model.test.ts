import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeTops, drawPlan, eyeFrom, layPlan, likeRoom, smallFirst, type DrawnPlan, type PlanHole, type Points } from "../lib/model-room.ts";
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
const outside = ({ frame: { x, y, w, h }, behind, slab, walls, inside, posts }: DrawnPlan) =>
  [...slab, ...walls, ...posts, ...inside, ...(behind ? [...behind.lines, { d: behind.plate }] : [])].flatMap(({ d }) => spots(d)).filter(([px, py]) => px < x || px > x + w || py < y || py > y + h);

test("한 바퀴 돌려도, 견줄 방을 겹쳐도 그림이 틀 밖으로 나가지 않는다", () => {
  for (const corners of [BOX, BENT]) for (const other of [null, 0.5, 1.6]) {
    const plan = layPlan(corners, 2.3, [WINDOW]);
    for (let spin = 0; spin < 360; spin += 15) assert.deepEqual(outside(drawPlan(plan, plan.turn + spin, other === null ? null : over(corners, likeRoom(corners, other)), "4.5평")), [], `${corners.length}모서리 ${other} ${spin}도`);
  }
  for (const [mine, other] of PAIRS) for (let spin = 0; spin < 360; spin += 45) assert.deepEqual(outside(drawPlan(layPlan(mine, 2.3, []), spin, other, "4.5평")), [], `${mine.length}모서리에 ${other.corners.length}모서리 ${spin}도`);
});

/** 점이 방 안에 있는지 */
const holds = (corners: Points, [x, y]: readonly [number, number]) => corners.reduce((inside, [ax, ay], i) => { const [bx, by] = corners[(i + 1) % corners.length]!; return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !inside : inside; }, false);

test("작은 방의 이름은 바닥에서 두 방이 겹친 자리에, 큰 방의 이름은 그 방의 벽 꼭대기에 단다", () => {
  assert.deepEqual(smallFirst([{ name: "이 방", area: 12.8 }, { name: "본 방 1", area: 9 }]).map(({ name }) => name), ["본 방 1", "이 방"]);
  assert.deepEqual(smallFirst([{ name: "이 방", area: 9 }, { name: "본 방 1", area: 9 }]).map(({ name }) => name), ["이 방", "본 방 1"]);
  for (const [mine, other] of PAIRS) for (let spin = 0; spin < 360; spin += 15) {
    const plan = layPlan(mine, 2.3, []), eye = eyeFrom(plan.turn + spin, 0), { frame, corner, posts, behind, text } = drawPlan(plan, plan.turn + spin, other, "4.5평"), says = `${mine.length}모서리에 ${JSON.stringify(other)} ${spin}도`;
    const at = ([x, y]: readonly [number, number], high: number) => eye([x - plan.middle[0], high, plan.middle[1] - y]), tip = [frame.x + corner![0] * frame.w, frame.y + corner![1] * frame.h] as const, near = ([x, y]: readonly [number, number]) => Math.hypot(x - tip[0], y - tip[1]) < 0.1;
    const lines = [...posts, ...behind!.lines].map(({ d }) => spots(d));
    if (other.small) {
      // 이름표는 이 방의 벽 윗면에 닿고, 글자의 가운데는 두 방의 안쪽이다. 작은 방은 바닥에만 긋는다
      assert.ok(mine.some((p) => near(at(p, 2.35))), says);
      const [x, y] = text.match(/[-\d.]+/g)!.slice(4).map(Number) as [number, number], floor = (corners: Points) => holds(corners.map((p) => at(p, 0)), [x, y]);
      assert.ok(floor(mine) && floor(other.corners), says);
      assert.equal(posts.length, 0, says);
      assert.equal(behind!.lines.length, other.corners.length, says);
    } else {
      // 이름표의 선 끝이 기둥의 꼭대기와 같은 자리다. 기둥은 이 방 안에 서지 않는다
      assert.ok(lines.some(([top, bottom]) => near(top!) && Math.abs(top![0] - bottom![0]) < 30 && bottom![1] > top![1] + 100), says);
      const inner = other.corners.filter(([x, y]) => [-1e-3, 1e-3].every((m) => [-1e-3, 1e-3].every((n) => holds(mine, [x + m, y + n])))).map((p) => at(p, 2.325));
      assert.ok(posts.every(({ d }) => !inner.some(([x, y]) => Math.hypot(x - spots(d)[0]![0], y - spots(d)[0]![1]) < 0.1)), says);
    }
  }
});

test("이 방의 바닥은 다 마루고, 겹친 방은 그 위를 선으로만 지난다", () => {
  for (const [mine, other] of PAIRS) {
    const plan = layPlan(mine, 2.3, []), { inside, posts } = drawPlan(plan, plan.turn, other, "4.5평");
    assert.deepEqual([...inside, ...posts].filter(({ fill }) => fill), []);
  }
  // 똑같은 방은 벽과 바닥 끝이 겹쳐서 바닥에 그을 선이 없다
  const plan = layPlan(BOX, 2.3, []), same = drawPlan(plan, plan.turn, over(BOX, BOX), "4.5평");
  assert.deepEqual(same.inside, []);
  assert.ok(same.corner && drawPlan(plan, plan.turn, null, "4.5평").corner === null);
});

test("겹친 방의 선이 넓이 글자를 지나지 않는다", () => {
  // 가로로 넓은 방에서는 꺾인 방의 안쪽 모서리가 글자 바로 아래로 온다
  const wide: Points = [[-1.8, 1.4], [1.8, 1.4], [1.8, -1.4], [-1.8, -1.4]];
  for (const [mine, other] of [...PAIRS, [wide, over(wide, layOver(wide as [number, number][], BENT))] as const]) for (const [size, half] of [["4.5평", 100], ["3평", 66]] as const) {
    const plan = layPlan(mine, 2.3, []), { text, inside } = drawPlan(plan, plan.turn, other, size), [a, b, c, d, x, y] = text.match(/[-\d.]+/g)!.map(Number) as [number, number, number, number, number, number];
    // 선 위의 점을 글자의 자리로 되돌려, 글자가 적힌 칸(가로 half의 두 배, 세로 -10~75. 받침은 줄 아래로 내려온다)에 드는지 본다
    const hit = inside.flatMap(({ d: line }) => { const [[p, q], [u, v]] = spots(line) as [[number, number], [number, number]]; return Array.from({ length: 101 }, (_, i) => [p + ((u - p) * i) / 100 - x, q + ((v - q) * i) / 100 - y] as const); })
      .map(([m, n]) => [(m * d - n * c) / (a * d - b * c), (n * a - m * b) / (a * d - b * c)] as const).filter(([m, n]) => Math.abs(m) < half && n > -10 && n < 75);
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

test("휴대폰에서 이름표가 처음 보이는 벽의 윗면에 닿지 않는다", () => {
  const alike = [BOX, BENT, HALL].flatMap((mine) => [0.5, 1.1, 1.6, 2.5].map((by) => [mine, over(mine, likeRoom(mine, by))] as const));
  for (const [corners, other] of [...alike, ...PAIRS]) for (const [label, reach] of [["봉천동 5.7평", 72], ["Bongcheon-dong 19 m²", 171]] as const) {
    const plan = layPlan(corners, 2.3, []), drawn = drawPlan(plan, plan.turn, other, "5.1평"), { frame, walls, corner } = drawn, k = 335 / frame.w, high = frame.h * k, right = corner![0] * 335;
    const top = Math.max(-34, Math.min(...badgeTops(drawn, label).map(({ share, px }) => share * high - px)));
    // 벽의 윗면은 마지막에 그리는 검은 면이다. 둘레를 촘촘히 짚어 이름표(높이 29px) 안에 드는 점이 없는지 본다
    const rims = walls.filter(({ fill }) => fill === walls.at(-1)!.fill).map(({ d }) => spots(d).map(([x, y]) => [(x - frame.x) * k, (y - frame.y) * k] as const));
    const hit = rims.flatMap((rim) => rim.flatMap(([x, y], i) => { const [m, n] = rim[(i + 1) % rim.length]!; return Array.from({ length: 50 }, (_, j) => [x + ((m - x) * j) / 50, y + ((n - y) * j) / 50] as const); })).filter(([x, y]) => x > right - reach && y > top && y < top + 33);
    assert.deepEqual(hit.map((p) => p.map(Math.round)), [], `${corners.length}모서리에 ${JSON.stringify(other)} ${label}`);
  }
});

test("처음에는 꺾인 안쪽 벽이 보이는 쪽에서 본다", () => {
  // 방을 어느 쪽으로 돌려 찍어도 보이는 벽이 넷이다
  const shown = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []); return drawPlan(plan, plan.turn, null, "3.9평").slab.length; };
  let corners = BENT;
  for (let i = 0; i < 4; i++) { assert.equal(corners.length - shown(corners), 4); corners = corners.map(([x, y]): [number, number] => [y, -x]); }
});
