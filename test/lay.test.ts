import assert from "node:assert/strict";
import { test } from "node:test";
import { aimAt, clipNear, farWall, focalLength, heading, project, REACH, roomFrom, rotation, resized, sideWall, tallerCeiling, toCamera, turnLeft, type Vec, wallAhead } from "../lib/lay.ts";
import { labelRows } from "../lib/lay-draw.ts";
import { depthLine } from "../lib/words.ts";

const near = (got: number | null, want: number, what = "") => assert.ok(got !== null && Math.abs(got - want) < 1e-6, `${what} ${got} ≠ ${want}`);
const degrees = (radians: number) => (radians * 180) / Math.PI;
const eye = 1.5345;
/** 세워 든 휴대폰(beta 90)을, 눈높이와 거리가 만드는 직각삼각형의 각만큼 숙인다 */
const aimedAt = (metres: number) => 90 - degrees(Math.atan2(eye, metres));

/** 높이 held로 들고 perp만큼 떨어진 벽의 높이 z인 선을, 벽을 똑바로 본 쪽에서 yaw도 비껴 겨눈다. bias는 센서가 틀린 각도 */
const seen = (held: number, perp: number, z: number, { bias = 0, alpha = 0, yaw = 0 } = {}) =>
  aimAt(rotation(alpha + yaw, 90 + degrees(Math.atan2((z - held) * Math.cos((yaw * Math.PI) / 180), perp)) + bias, 0));

test("휴대폰을 어느 높이로 들어도, 몸을 어느 쪽으로 돌려도 벽까지의 거리가 같다", () => {
  for (const held of [1.0, 1.25, 1.5]) for (const away of [2.0, 3.6, 5.2]) for (const alpha of [0, 90, 200]) {
    const wall = farWall(seen(held, away, 0, { alpha }), seen(held, away, 2.3, { alpha }), 2.3)!;
    near(wall.away, away, `${held}m 높이, ${away}m`);
    near(wall.held, held, `${away}m에서 든 높이`);
    near(sideWall(seen(held, 3, 2.3, { alpha: alpha + 90 }), wall.held, 2.3), 3, "옆 벽");
  }
});

test("가구를 피해 옆쪽 바닥 선을 겨눠도 벽까지의 거리가 같다", () => {
  for (const yaw of [-45, -30, 15, 45]) for (const alpha of [0, 170, 355]) {
    const wall = farWall(seen(1.25, 3.3, 0, { yaw, alpha }), seen(1.25, 3.3, 2.3, { alpha }), 2.3)!;
    near(wall.away, 3.3, `${yaw}도 옆`);
    near(wall.held, 1.25, `${yaw}도 옆에서 든 높이`);
  }
  assert.equal(farWall(seen(1.25, 3.3, 0, { yaw: 80 }), seen(1.25, 3.3, 2.3), 2.3), null, "다른 벽의 바닥 선이다");
});

/** 깊이 3.6m, 너비 3m인 방에서 뒷벽과 왼쪽 벽에서 back, left만큼 떨어져 선 사람이 앞벽부터 오른쪽으로 돌며 겨눈 다섯 번. off는 벽마다 똑바로 본 쪽에서 비껴 겨눈 각도, raised는 천장을 볼 때 휴대폰이 올라간 높이 */
function turnAround({ back = 1.4, left = 1.8, held = 1.5, raised = 0, alpha = 0, off = [0, 0, 0, 0], high = 2.3 } = {}) {
  const away = [3.6 - back, 3 - left, back, left];
  return [seen(held, away[0]! - REACH, 0, { alpha }), ...away.map((m, i) => seen(held + raised, m - REACH, high, { alpha: alpha - i * 90, yaw: off[i] }))];
}
test("방 어디에 서서 어느 높이로 들고 돌아도 방 크기와 선 자리가 같다", () => {
  for (const back of [0.8, 1.4, 2.6]) for (const left of [0.9, 1.8]) for (const held of [1.05, 1.25, 1.5]) for (const alpha of [0, 77, 300]) {
    const room = roomFrom(turnAround({ back, left, held, alpha }), 2.3)!;
    near(room.depth, 3.6, "깊이");
    near(room.width, 3, "너비");
    near(room.held, held, "든 높이");
    near(room.spot[0], left - 1.5, "가운데에서 오른쪽으로 선 자리");
    near(room.spot[1], back, "뒷벽에서 선 자리");
  }
});
test("몸을 덜 돌거나, 옷장을 피해 천장 선을 비껴 겨눠도 넓이가 조금만 달라진다", () => {
  const error = (off: number[]) => { const { depth, width } = roomFrom(turnAround({ off, alpha: 140 }), 2.3)!; return Math.abs((depth * width) / 10.8 - 1); };
  assert.ok(error([0, 10, -10, 10]) < 0.02, `10도씩 ${error([0, 10, -10, 10])}`);
  for (const off of [[35, 0, 0, 0], [0, -35, 0, 0], [0, 0, 35, 0], [0, 30, 0, -30]]) assert.ok(error(off) < 0.05, `${off} ${error(off)}`);
});
test("천장을 볼 때 휴대폰이 5cm 올라가도 넓이는 5% 안쪽으로만 달라진다", () => {
  const { depth, width } = roomFrom(turnAround({ raised: 0.05 }), 2.3)!;
  assert.ok(Math.abs((depth * width) / 10.8 - 1) < 0.05, `${depth} × ${width}`);
});
test("천장이 높은 방에서 눈높이에 들고 재면, 천장이 더 높다고 알아채고 그 높이로 다시 계산하면 맞는다", () => {
  for (const high of [2.7, 2.8, 3]) {
    const taps = turnAround({ high }), low = roomFrom(taps, 2.3)!, taller = tallerCeiling(low.held, 2.3)!;
    assert.ok(low.depth * low.width < 10.8 * 0.8, `${high}m 천장을 2.3m로 보면 작게 나온다`);
    near(taller, high);
    const { depth, width, held } = roomFrom(taps, taller)!;
    near(depth * width, 10.8);
    assert.equal(tallerCeiling(held, taller), null, "고친 뒤에는 더 묻지 않는다");
  }
  for (const held of [1.35, 1.5, 1.65]) assert.equal(tallerCeiling(roomFrom(turnAround({ held }), 2.3)!.held, 2.3), null, `천장이 2.3m인 방에서 ${held}m에 들었을 때`);
});
test("방향을 알려 주지 않는 기기에서는 똑바로 겨눈 것으로 본다", () => {
  const { depth, width } = roomFrom(turnAround().map(({ slope }) => ({ slope, turn: 0 })), 2.3)!;
  near(depth, 3.6);
  near(width, 3);
});
test("다섯 번을 다 겨누기 전에는 방 크기를 말하지 않는다", () => {
  const taps = turnAround();
  for (let i = 0; i < 5; i++) assert.equal(roomFrom(taps.slice(0, i), 2.3), null);
});
test("다음 벽까지 더 돌 각도는 처음 본 벽에서 센다", () => {
  // alpha는 왼쪽으로 돈 각도다
  const left = (start: number, n: number, right: number) => Math.round(degrees(turnLeft(aimAt(rotation(start, 100, 0)), n, aimAt(rotation((start - right + 360) % 360, 100, 0)))));
  for (const start of [5, 200]) {
    assert.equal(left(start, 1, 0), 90);
    assert.equal(left(start, 1, 120), -30);
    // 매번 70도씩만 돌면 두 번째부터 많이 모자란다
    assert.equal(left(start, 2, 140), 40);
    assert.equal(left(start, 3, 210), 60);
  }
});

test("센서가 2도 틀려도 거리는 5% 안쪽으로만 달라진다", () => {
  for (const bias of [-2, 2]) {
    const wall = farWall(seen(1.25, 3.6, 0, { bias }), seen(1.25, 3.6, 2.3, { bias }), 2.3)!;
    assert.ok(Math.abs(wall.away / 3.6 - 1) < 0.05, `맞은편 벽 ${wall.away}`);
    const side = sideWall(seen(1.25, 3, 2.3, { bias }), wall.held, 2.3)!;
    assert.ok(Math.abs(side / 3 - 1) < 0.05, `옆 벽 ${side}`);
  }
});

test("바닥 선과 천장 선이 뒤바뀌거나 사람이 들 수 없는 높이로 나오면 재지 않는다", () => {
  const at = (slope: number) => ({ slope, turn: 0 });
  assert.equal(farWall(seen(1.25, 3.6, 2.3), seen(1.25, 3.6, 0), 2.3), null);
  assert.equal(farWall(at(-0.01), at(0.6), 2.3), null);
  assert.equal(farWall(at(-0.05), at(0.05), 2.3), null);
  assert.equal(sideWall(at(-0.2), 1.25, 2.3), null);
});

test("정면은 카메라가 보는 쪽이고, 발밑이나 머리 위를 볼 때도 뒤집히지 않는다", () => {
  // alpha는 왼쪽으로 돈 각도라서 북쪽에서 왼쪽으로 90도 돌면 서쪽이다
  near(degrees(heading(rotation(90, 70, 0))), -90);
  near(degrees(heading(rotation(-30, 70, 0))), 30);
  near(degrees(heading(rotation(-30, 5, 0))), 30);
  // 바로 앞 벽의 천장 선을 볼 때처럼 거의 위를 봐도 뒤집히지 않는다
  near(degrees(heading(rotation(-30, 165, 0))), 30);
});

test("겨눈 바닥은 화면 가운데에, 그 오른쪽과 먼 곳은 화면의 오른쪽과 위쪽에 온다", () => {
  const screen = { w: 390, h: 844, focal: 600 };
  for (const alpha of [0, 125, 300]) {
    const axes = rotation(alpha, aimedAt(3.6), 0);
    const at = (x: number, y: number) => project(toCamera(axes, heading(axes), [x, y, -eye]), screen);
    const [x, y] = at(0, 3.6);
    near(x, 195);
    near(y, 422);
    assert.ok(at(0.5, 3.6)[0] > 195 && at(-0.5, 3.6)[0] < 195, "좌우가 뒤집혔다");
    assert.ok(at(0, 5)[1] < 422 && at(0, 2)[1] > 422, "멀고 가까움이 뒤집혔다");
    // 0.5m 옆은 눈에서 그 바닥까지의 빗변만큼 떨어져 있다
    near(at(0.5, 3.6)[0] - 195, (600 * 0.5) / Math.hypot(3.6, eye));
  }
});

test("화각을 알아냈으면 화면 긴 쪽의 끝이 그 반만큼 벗어난 곳이다", () => {
  const edge: Vec = [0, Math.sin((32 * Math.PI) / 180), Math.cos((32 * Math.PI) / 180)];
  near(project(edge, { w: 390, h: 800, focal: focalLength(800, 0.5 / Math.tan((32 * Math.PI) / 180)) })[1], 0);
});

test("카메라 뒤로 넘어간 바닥은 잘라 내고 앞쪽은 그대로 둔다", () => {
  const ahead: Vec[] = [[-1, -1, 1], [1, -1, 1], [1, -1, 3], [-1, -1, 3]];
  assert.deepEqual(clipNear(ahead), ahead);
  assert.deepEqual(clipNear(ahead.map(([x, y, z]): Vec => [x, y, -z])), []);
  const cut = clipNear([[-1, -1, -1], [1, -1, -1], [1, -1, 3], [-1, -1, 3]]);
  assert.equal(cut.length, 4);
  for (const [x, y, z] of cut) assert.ok(z > 0 && Math.abs(x) === 1 && y === -1, `${x}, ${y}, ${z}`);
  assert.equal(Math.max(...cut.map((p) => p[2])), 3);
});

test("한 변의 차이는 0.1m까지 말하고, 0.15m보다 덜 다르면 비슷하다고 한다", () => {
  assert.equal(depthLine("봉천동", 4.36, "내 방", 3.6), "봉천동 방은 내 방보다 한 변이 0.8m 길어요");
  assert.equal(depthLine("봉천동", 4.36, "면목동 방", 5.2), "봉천동 방은 면목동 방보다 한 변이 0.8m 짧아요");
  for (const mine of [4.3, 4.5]) assert.equal(depthLine("봉천동", 4.36, "내 방", mine), "봉천동 방은 내 방이랑 한 변이 비슷해요");
});

test("겹쳐 보는 방은 내 방 모양 그대로라서, 넓이가 같으면 네 벽이 모두 내 벽 자리에 온다", () => {
  const mine = roomFrom(turnAround(), 2.3)!, own = resized(mine, mine.depth * mine.width), wide = resized(mine, mine.depth * mine.width * 4);
  [2.2, 1.2, 1.4, 1.8].forEach((away, i) => {
    near(own[i]!, away, "같은 넓이");
    near(wide[i]!, away * 2, "네 배 넓이");
  });
});
test("보고 있는 벽은 90도씩 자르지 않고 시선이 닿는 벽으로 고른다", () => {
  const long: [number, number, number, number] = [4, 1, 4, 1];
  assert.deepEqual([0, 10, 40, 90, 170, 180, 270, -10, -40].map((d) => wallAhead(long, (d * Math.PI) / 180)), [0, 0, 1, 1, 2, 2, 3, 0, 3]);
});
test("눈높이일 수 없게 낮게 든 값은 받지 않는다", () => {
  // 만든 사람이 2026-12-28에 사무실에서 잰 값. 칸막이 너머의 천장을 겨눠 0.83m 높이로 나왔다
  assert.equal(farWall(seen(0.83, 2.37, 0), seen(0.83, 2.37, 2.3), 2.3), null);
  assert.ok(farWall(seen(1.05, 2.37, 0), seen(1.05, 2.37, 2.3), 2.3));
});
test("두 벽의 이름표는 서로도, 상대의 선도 가리지 않는다", () => {
  const half = 18;
  for (let far = -200; far <= 380; far += 7) for (let near = far; near <= 420; near += 7) {
    const { far: a, near: b } = labelRows({ far, near, half, top: 60, bottom: 380 });
    if (a !== null) assert.ok(a - half >= 60 && a + half <= near, `먼 벽 ${far}, 가까운 벽 ${near}: ${a}`);
    if (b !== null) assert.ok(b - half >= near && b + half <= 380, `먼 벽 ${far}, 가까운 벽 ${near}: ${b}`);
    if (a !== null && b !== null) assert.ok(b - a >= 2 * half);
  }
});
