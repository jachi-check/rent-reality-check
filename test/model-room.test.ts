import assert from "node:assert/strict";
import { test } from "node:test";
import { cornerOf, drawRoom, eyeFrom, floorText, frameOf, LONGEST, sideOf, START_TURN } from "../lib/model-room.ts";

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
const areaOf = (p: [number, number][]) => Math.abs(p.reduce((sum, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; return sum + x * v - u * y; }, 0)) / 2;

test("한 변은 넓이의 제곱근이고, 6m보다 긴 변은 그리지 않는다", () => {
  assert.equal(sideOf(25), 5);
  assert.ok(Math.abs(sideOf(27) ** 2 / sideOf(19) ** 2 - 27 / 19) < 1e-9);
  assert.equal(sideOf(80), LONGEST);
});

test("그려진 바닥을 되돌려 재면 넓이 비율이 계약의 넓이 비율과 같다", () => {
  const eye = eyeFrom(START_TURN, sideOf(30)), ground = (area: number) => spots(drawRoom(eye, sideOf(area), null).ground), s = sideOf(19);
  const back = floorFrom(ground(19), [[0, 0], [s, 0], [s, s], [0, s]]);
  for (const area of [12.5, 16.9, 23.14, 27, 29.7]) assert.ok(Math.abs(areaOf(ground(area).map(back)) - area) < 0.05, `${area}㎡`);
});

test("넓은 견줄 방은 이 방의 뒤에, 좁은 견줄 방은 이 방 안에 긋는다", () => {
  const eye = eyeFrom(START_TURN, 5.5);
  assert.ok(drawRoom(eye, 4, 5).behind);
  assert.equal(drawRoom(eye, 4, 5).inside.length, 0);
  assert.equal(drawRoom(eye, 5, 4).behind, null);
  assert.ok(drawRoom(eye, 5, 4).inside.length > 0);
  assert.equal(drawRoom(eye, 5, null).inside.length, 0);
});

test("겹친 바닥은 작은 쪽 방의 바닥이고, 아주 작은 방에서도 글자가 뒤집히지 않는다", () => {
  const eye = eyeFrom(START_TURN, 5.5);
  assert.equal(drawRoom(eye, 5, 4).shared, drawRoom(eye, 4, null).ground);
  assert.equal(drawRoom(eye, 4, 5).shared, drawRoom(eye, 4, null).ground);
  const wide = (other: number) => Number(floorText(eye, 5, other).match(/-?[\d.]+/)![0]);
  for (const other of [1, 1.4, 2.2]) assert.ok(wide(other) > 0.3, `${other}m`);
  assert.ok(wide(4) > wide(2.2));
});

test("가장 넓은 방의 모든 점이 그림 틀 안에 들어온다", () => {
  const most = 5.5, eye = eyeFrom(START_TURN, most), frame = frameOf(eye, most), { walls, rim, behind } = drawRoom(eye, 4, most);
  const all = [...walls, ...rim].map(({ d }) => d).concat(behind!.plate, ...drawRoom(eye, most, null).walls.map(({ d }) => d)).flatMap(spots);
  for (const [x, y] of all) assert.ok(x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h, `${x} ${y}`);
  const [left, top] = cornerOf(eye, most, frame);
  assert.ok(left > 0.8 && left <= 1 && top > 0 && top < 0.5);
});
