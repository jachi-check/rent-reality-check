import assert from "node:assert/strict";
import { test } from "node:test";
import { badgeTops, drawPlan, layPlan, type DrawnPlan, type PlanHole } from "../lib/model-room.ts";

const BOX: [number, number][] = [[-1.7, 2.4], [1.7, 2.4], [1.7, -2], [-1.7, -2]];
const BENT: [number, number][] = [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]];
const WINDOW: PlanHole = { name: "창", wall: 0, from: 0.5, to: 2.1 };

const spots = (d: string) => d.replaceAll("Z", "").split(/[ML]/).filter(Boolean).map((p) => p.split(" ").map(Number) as [number, number]);
const outside = ({ frame: { x, y, w, h }, behind, slab, walls, inside }: DrawnPlan) =>
  [...slab, ...walls, ...(inside ? [...inside.lines, { d: inside.spare }] : []), ...(behind ? [...behind.lines, { d: behind.plate }] : [])].flatMap(({ d }) => spots(d)).filter(([px, py]) => px < x || px > x + w || py < y || py > y + h);

test("한 바퀴 돌려도, 견줄 방을 겹쳐도 그림이 틀 밖으로 나가지 않는다", () => {
  for (const corners of [BOX, BENT]) for (const other of [null, 0.5, 1.6]) {
    const plan = layPlan(corners, 2.3, [WINDOW]);
    for (let spin = 0; spin < 360; spin += 15) assert.deepEqual(outside(drawPlan(plan, plan.turn + spin, other, "4.5평")), [], `${corners.length}모서리 ${other} ${spin}도`);
  }
});

test("넓은 견줄 방은 이 방의 뒤에, 좁은 견줄 방은 이 방 안에 긋는다", () => {
  const plan = layPlan(BENT, 2.3, []), draw = (other: number | null) => drawPlan(plan, plan.turn, other, "3.9평");
  assert.ok(draw(1.6).behind && !draw(1.6).inside && draw(1.6).corner);
  assert.ok(!draw(0.5).behind && draw(0.5).inside && draw(0.5).corner);
  assert.ok(!draw(null).behind && !draw(null).inside && !draw(null).corner);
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
  assert.deepEqual(outside(drawPlan(layPlan(nooks, 2.3, [WINDOW]), 45, 1.6, "4.5평")), []);
});

test("통로 옆에 혼자 남는 짧은 벽은 세우지 않고, 짧아도 다른 벽과 이어진 벽은 세운다", () => {
  const hall: [number, number][] = [[2.4, 1.6], [2.4, -2], [2, -2], [2, -2.7], [0.3, -2.7], [0.3, -2], [-1.6, -2], [-1.6, -1.7], [-3.2, -1.7], [-3.2, -0.6], [-1.6, -0.6], [-1.6, 1.6]];
  // 45도에서는 왼쪽 벽 가운데 통로 앞에 남는 0.3m 토막만 혼자다
  const standing = (corners: [number, number][]) => corners.length - drawPlan(layPlan(corners, 2.3, []), 45, null, "5.1평").slab.length;
  assert.equal(standing(hall), standing(hall.with(7, [-1.6, -0.9]).with(8, [-3.2, -0.9])) - 1);
});

test("휴대폰에서 이름표가 처음 보이는 벽의 윗면에 닿지 않는다", () => {
  const hall: [number, number][] = [[2.4, 1.6], [2.4, -2], [2, -2], [2, -2.7], [0.3, -2.7], [0.3, -2], [-1.6, -2], [-1.6, -1.7], [-3.2, -1.7], [-3.2, -0.6], [-1.6, -0.6], [-1.6, 1.6]];
  for (const corners of [BOX, BENT, hall]) for (const other of [1.1, 1.6, 2.5]) for (const [label, reach] of [["봉천동 5.7평", 72], ["Bongcheon-dong 19 m²", 171]] as const) {
    const plan = layPlan(corners, 2.3, []), drawn = drawPlan(plan, plan.turn, other, "5.1평"), { frame, walls, corner } = drawn, k = 335 / frame.w, high = frame.h * k, right = corner![0] * 335;
    const top = Math.max(-34, Math.min(...badgeTops(drawn, label).map(({ share, px }) => share * high - px)));
    // 벽의 윗면은 마지막에 그리는 검은 면이다. 둘레를 촘촘히 짚어 이름표(높이 29px) 안에 드는 점이 없는지 본다
    const rims = walls.filter(({ fill }) => fill === walls.at(-1)!.fill).map(({ d }) => spots(d).map(([x, y]) => [(x - frame.x) * k, (y - frame.y) * k] as const));
    const hit = rims.flatMap((rim) => rim.flatMap(([x, y], i) => { const [m, n] = rim[(i + 1) % rim.length]!; return Array.from({ length: 50 }, (_, j) => [x + ((m - x) * j) / 50, y + ((n - y) * j) / 50] as const); })).filter(([x, y]) => x > right - reach && y > top && y < top + 33);
    assert.deepEqual(hit.map((p) => p.map(Math.round)), [], `${corners.length}모서리 ${other}배 ${label}`);
  }
});

test("처음에는 꺾인 안쪽 벽이 보이는 쪽에서 본다", () => {
  // 방을 어느 쪽으로 돌려 찍어도 보이는 벽이 넷이다
  const shown = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []); return drawPlan(plan, plan.turn, null, "3.9평").slab.length; };
  let corners = BENT;
  for (let i = 0; i < 4; i++) { assert.equal(corners.length - shown(corners), 4); corners = corners.map(([x, y]): [number, number] => [y, -x]); }
});
