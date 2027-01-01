import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, drawPlan, glide, layPlan, likeRoom, LONGEST, sideOf } from "../lib/model-room.ts";
import { baseRoom } from "../lib/room.ts";

const spots = (d: string) => d.slice(1, -1).split("L").map((p) => p.split(" ").map(Number) as [number, number]);

/** 네 점이 맞는 두 평면 사이의 변환(여덟 미지수)을 풀어, 화면의 점을 바닥의 자리(m)로 되돌리는 함수를 준다. */
function floorFrom(screen: [number, number][], floor: [number, number][]) {
  const rows = screen.flatMap(([x, y], i) => { const [u, v] = floor[i]!; return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]; });
  for (let i = 0; i < 8; i++) {
    const best = rows.slice(i).reduce((at, r, k) => (Math.abs(r[i]!) > Math.abs(rows[at]![i]!) ? k + i : at), i);
    [rows[i], rows[best]] = [rows[best]!, rows[i]!];
    rows[i] = rows[i]!.map((n) => n / rows[i]![i]!);
    for (let k = 0; k < 8; k++) if (k !== i) { const by = rows[k]![i]!; rows[k] = rows[k]!.map((n, j) => n - by * rows[i]![j]!); }
  }
  const h = rows.map((r) => r[8]!);
  return ([x, y]: [number, number]) => { const w = h[6]! * x + h[7]! * y + 1; return [(h[0]! * x + h[1]! * y + h[2]!) / w, (h[3]! * x + h[4]! * y + h[5]!) / w] as [number, number]; };
}

test("한 변은 넓이의 제곱근이고, 6m보다 긴 변은 그리지 않는다", () => {
  assert.equal(sideOf(25), 5);
  assert.ok(Math.abs(sideOf(27) ** 2 / sideOf(19) ** 2 - 27 / 19) < 1e-9);
  assert.equal(sideOf(80), LONGEST);
});

test("예시 방에 겹친 바닥을 되돌려 재면 계약의 넓이와 같다", () => {
  const { corners, high } = baseRoom(null, []), plan = layPlan(corners, high, []), plate = (points: [number, number][]) => spots(drawPlan(plan, plan.turn, { corners: points, small: false }, "3.9평").behind!.plate);
  const square: [number, number][] = [[-2, 2], [2, 2], [2, -2], [-2, -2]], back = floorFrom(plate(square), square);
  for (const area of [12.5, 16.9, 23.14, 27, 29.7]) assert.ok(Math.abs(areaOf(plate(likeRoom(corners, area / areaOf(corners))).map(back)) - area) < 0.05, `${area}㎡`);
});

test("겹친 방의 넓이는 프레임의 시각이 누른 시각보다 일러도 두 넓이 사이에만 있다", () => {
  for (const [from, to] of [[12.8, 19], [28, 11]] as const) for (const early of [-4, -19, -170, -1442]) {
    let at: number = from;
    for (const ms of [early, ...Array<number>(80).fill(16)]) { at = glide(at, to, ms); assert.ok(at >= Math.min(from, to) && at <= Math.max(from, to), `${early}ms: ${at}`); }
    assert.equal(at, to);
  }
});
