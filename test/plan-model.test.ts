import assert from "node:assert/strict";
import { test } from "node:test";
import { drawPlan, layPlan, type DrawnPlan, type PlanHole } from "../lib/model-room.ts";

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

test("처음에는 꺾인 안쪽 벽이 보이는 쪽에서 본다", () => {
  // 방을 어느 쪽으로 돌려 찍어도 보이는 벽이 넷이다
  const shown = (corners: [number, number][]) => { const plan = layPlan(corners, 2.3, []); return drawPlan(plan, plan.turn, null, "3.9평").slab.length; };
  let corners = BENT;
  for (let i = 0; i < 4; i++) { assert.equal(corners.length - shown(corners), 4); corners = corners.map(([x, y]): [number, number] => [y, -x]); }
});
