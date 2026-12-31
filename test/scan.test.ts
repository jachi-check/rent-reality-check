import assert from "node:assert/strict";
import { test } from "node:test";
import { rotation } from "../lib/scan/pose.ts";
import { type Frame, REACH } from "../lib/scan/frame.ts";
import { guideFor, type Shot } from "../lib/scan/guide.ts";
import { DIM_COLS, DIM_ROWS, isAskew, lensFrom } from "../lib/scan/lens.ts";
import { holesOf, planFrom, type Point } from "../lib/scan/outline.ts";

const RAD = Math.PI / 180, HIGH = 2.3, HELD = 1.45;
const [WALL, FLOOR, CEILING, WINDOW, DOOR] = [1, 2, 3, 4, 5];
const areaOf = (P: Point[]) => Math.abs(P.reduce((sum, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]!; return sum + x * v - u * y; }, 0)) / 2;
const box = (left: number, right: number, bottom: number, top: number): Point[] => [[left, bottom], [right, bottom], [right, top], [left, top]];

type Room = {
  corners: Point[];
  /** 천장에 매달린 등 [x0, x1, y0, y1, 아랫면 높이]. 등이 있는 방은 벽이 모두 커튼이고, 등 너머의 천장은 어두워서 AI가 30%만 천장으로 본다. */
  lamp?: [number, number, number, number, number];
  /** 창이 있는 벽의 번호와 벽 위의 구간(m) */
  window?: { wall: number; from: number; to: number };
  /** 바닥이 보이는 자리 [x0, x1, y0, y1]. 주면 나머지 바닥과 벽 아래 0.8m는 가구가 가린다. */
  bare?: [number, number, number, number];
  /** 0.7m 높이의 가구 윗면을 AI가 바닥으로 잘못 보는 자리 [x0, x1, y0, y1] */
  tops?: [number, number, number, number];
  /** 높이 2.05m인 문이 있는 벽의 번호와 벽 위의 구간(m) */
  door?: { wall: number; from: number; to: number };
  /** 위쪽(y가 이보다 큰 곳)의 천장이 한 단 낮은 방 [y, 그 높이] */
  drop?: [number, number];
};
const isIn = (area: [number, number, number, number] | undefined, x: number, y: number) => !!area && x > area[0] && x < area[1] && y > area[2] && y < area[3];
/** 선 자리 (0, 0)에서 한 바퀴 돌며 찍은 사진. 실제 휴대폰처럼 센서가 1도쯤 틀리고, 휴대폰은 몸에서 REACH만큼 앞에 있다. */
function shoot({ corners, lamp, window, bare, tops, door, drop }: Room, { lens = 0.65, tilt = 25, pitch = 20, seed = 1, light = false, held = HELD, /** 창과 문 말고는 다 같은 밝기인 방 */ white = false, /** 영상이 늦게 와서 센서가 사진보다 앞선 각도(도) */ ahead = (_shot: number): number => 0 } = {}): Frame[] {
  let s = seed * 7919;
  const random = () => ((s = (s * 16807) % 2147483647) / 2147483647), shake = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const width = 294, height = 392, cols = 21, rows = 28, focal = lens * height, cos = Math.cos(tilt * RAD), sin = Math.sin(tilt * RAD);
  const P = corners.map(([x, y]): Point => [x * cos + y * sin, y * cos - x * sin]);

  return Array.from({ length: 18 }, (_, i) => {
    const yaw = i * 20 + shake() * 3, up = pitch + shake() * 4, roll = shake() * 2, axes = rotation(-yaw, 90 + up, roll), told = rotation(-(yaw + shake() + ahead(i)), 90 + up + shake(), roll);
    const from: Point = [REACH * Math.sin(yaw * RAD), REACH * Math.cos(yaw * RAD)];
    /** 사진의 점 (px, py)에 비친 것과 그 자리 */
    const hit = (px: number, py: number) => {
      const a = (px - width / 2) / focal, b = (height / 2 - py) / focal, [dx, dy, dz] = [0, 1, 2].map((k) => axes.right[k]! * a + axes.up[k]! * b + axes.ahead[k]!) as [number, number, number];
      let far = dz > 0 ? (HIGH - held) / dz : -held / dz, kind = dz > 0 ? CEILING : FLOOR, wall = -1, along = 0;
      const ahead = dx * sin + dy * cos, step = drop && ahead > 0 ? (drop[0] - from[0] * sin - from[1] * cos) / ahead : Infinity;
      if (drop && dz > 0 && step < far) [far, kind] = held + dz * step > drop[1] ? [step, WALL] : [(drop[1] - held) / dz, CEILING];
      P.forEach(([x, y], k) => {
        const [u, v] = P[(k + 1) % P.length]!, [ex, ey] = [u - x, v - y], down = dx * ey - dy * ex, t = ((x - from[0]) * ey - (y - from[1]) * ex) / down, on = ((x - from[0]) * dy - (y - from[1]) * dx) / down;
        if (t <= 1e-6 || on < 0 || on > 1 || t >= far) return;
        [far, wall, along] = [t, k, on * Math.hypot(ex, ey)];
        const z = held + dz * t;
        kind = window?.wall === k && along > window.from && along < window.to && z > 0.7 && z < 2 ? WINDOW : door?.wall === k && along > door.from && along < door.to && z < 2.05 ? DOOR : WALL;
      });
      if (lamp && dz > 0) {
        // 방의 벽과 나란한 상자에 광선을 넣어 본다
        const [x, y, ax, ay] = [from[0] * cos - from[1] * sin, from[0] * sin + from[1] * cos, dx * cos - dy * sin, dx * sin + dy * cos];
        const spans = ([[x, ax, lamp[0], lamp[1]], [y, ay, lamp[2], lamp[3]], [held, dz, lamp[4], HIGH]] as const).map(([o, d, low, top]) => [(low - o) / d, (top - o) / d].sort((m, n) => m - n));
        const near = Math.max(...spans.map(([m]) => m!)), end = Math.min(...spans.map(([, n]) => n!));
        if (near > 0 && near < end && near < far) [far, kind, wall] = [near, 0, -2];
      }
      const x = from[0] + dx * far, y = from[1] + dy * far, z = held + dz * far, [u, v] = [x * cos - y * sin, x * sin + y * cos];
      if (bare && z < 0.8 && !isIn(bare, u, v)) kind = z < 0.7 && isIn(tops, u, v) ? FLOOR : 0;
      return { kind, wall, x, y, z, along };
    };
    const chances = new Float32Array(6 * cols * rows);
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) for (let k = 0; k < 9; k++) {
      const { kind, x, y } = hit((col + ((k % 3) + 0.5) / 3) * 14, (row + (Math.floor(k / 3) + 0.5) / 3) * 14), add = (to: number, share: number) => { chances[(to * rows + row) * cols + col]! += share / 9; };
      if (!lamp || kind === FLOOR) add(kind, 1);
      else if (kind !== CEILING) add(0, 1);
      else { const sure = x * cos - y * sin > lamp[1] ? 0.3 : 1; add(CEILING, sure); add(0, 1 - sure); }
    }
    // 벽마다 밝기가 다르고 무늬가 있고, 창은 밝고 문은 어두운 방
    const dim = !light ? new Float32Array(0) : Float32Array.from({ length: DIM_COLS * DIM_ROWS }, (_, n) => {
      const { kind, wall, x, y, z, along } = hit((((n % DIM_COLS) + 0.5) * width) / DIM_COLS, ((Math.floor(n / DIM_COLS) + 0.5) * height) / DIM_ROWS);
      return kind === WINDOW ? 5.5 : kind === DOOR ? 3.5 : white ? 5 : wall < 0 ? 5 + (z > 1 ? 0.5 : 0.25 * Math.sin(4 * x) * Math.cos(4 * y)) : 4.4 + 0.25 * (wall % 2) + 0.35 * Math.sin(3 * along + wall) * Math.cos(3 * z);
    });
    return { chances, cols, rows, width, height, focal, axes: told, dim };
  });
}
/** 넓이가 실제와 몇 % 안쪽으로 맞는지 */
const near = (got: number, real: number, percent: number) => assert.ok(Math.abs(got / real - 1) * 100 < percent, `${got.toFixed(2)}, 실제 ${real.toFixed(2)}`);

const SQUARE = box(-1.7, 1.7, -2, 2.4), BENT: Point[] = [[-1.6, -1.5], [2.4, -1.5], [2.4, 0.5], [1, 0.5], [1, 2.5], [-1.6, 2.5]];
const CUT: Point[] = [[1.5, 1.8], [1.5, -1.6], [-1.4, -1.6], [-1.4, 0.8], [-0.4, 1.8]];

for (const seed of [1, 2]) {
  test(`네모 방은 모서리가 넷이고 창이 난 벽을 안다 (${seed})`, () => {
    const plan = planFrom(shoot({ corners: SQUARE, window: { wall: 2, from: 0.8, to: 2.6 } }, { seed }))!;
    assert.equal(plan.corners.length, 4);
    near(plan.area, areaOf(SQUARE), 12);
    const [hole, ...more] = holesOf(plan);
    assert.ok(hole && more.length === 0 && hole.name === "창");
    const wide = plan.corners.map(([x, y], i) => { const [u, v] = plan.corners[(i + 1) % 4]!; return Math.hypot(u - x, v - y); });
    assert.ok(wide[hole.wall]! < wide[(hole.wall + 1) % 4]!, "창은 짧은 벽에 있다");
    assert.ok(Math.abs(hole.to - hole.from - 1.8) < 0.5, `창의 너비 ${(hole.to - hole.from).toFixed(1)}m`);
  });
  test(`한쪽이 꺾인 방은 모서리가 여섯이고, 네모로 골라 볼 수 있다 (${seed})`, () => {
    const frames = shoot({ corners: BENT }, { seed }), plan = planFrom(frames)!;
    assert.equal(plan.corners.length, 6);
    near(plan.area, areaOf(BENT), 12);
    assert.equal(planFrom(frames, HIGH, { as: "네모" })!.corners.length, 4);
  });
  test(`한 모서리를 1m 자른 방은 모서리가 다섯이다 (${seed})`, () => {
    const plan = planFrom(shoot({ corners: CUT }, { seed }))!;
    assert.equal(plan.corners.length, 5);
    near(plan.area, areaOf(CUT), 12);
  });
  test(`천장에 달린 등을 벽으로 읽지 않는다 (${seed})`, () => {
    const plan = planFrom(shoot({ corners: SQUARE, lamp: [0.5, 0.8, -1.6, 2, 2.1] }, { seed }))!;
    assert.equal(plan.corners.length, 4);
    near(plan.area, areaOf(SQUARE), 12);
  });
}

/** 왼쪽 벽 아래에 현관으로 가는 통로가, 위쪽 벽에 움푹한 부엌이 있는 방 */
const NOOKS: Point[] = [[-1.5, -1.8], [1.9, -1.8], [1.9, 2.2], [1.4, 2.2], [1.4, 3.1], [-0.2, 3.1], [-0.2, 2.2], [-1.5, 2.2], [-1.5, -0.6], [-3.1, -0.6], [-3.1, -1.8]];
for (const seed of [1, 2, 3]) {
  test(`통로와 움푹한 부엌까지 그리고 그린 만큼을 넓이로 적는다 (${seed})`, () => {
    const frames = shoot({ corners: NOOKS }, { seed }), plan = planFrom(frames)!, [xs, ys] = [0, 1].map((k) => plan.corners.map((p) => p[k]!)) as [number[], number[]];
    near(plan.area, areaOf(NOOKS), 8);
    assert.ok(Math.abs(plan.area - areaOf(plan.corners)) < 1e-9);
    // 방이 돌아간 각도는 90도 단위로 정해지지 않으므로 가로와 세로를 가리지 않는다
    const wide = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)].sort();
    assert.ok(Math.abs(wide[0]! - 4.9) < 0.5 && Math.abs(wide[1]! - 5) < 0.5, wide.map((v) => v.toFixed(1)).join(" × "));
    assert.equal(planFrom(frames, HIGH, { as: "네모" })!.corners.length, 4);
  });
  test(`통로의 옆에 남은 벽에 난 창은 그 벽에, 통로 끝의 문은 통로에 단다 (${seed})`, () => {
    const corners: Point[] = [[-1.5, -1.8], [1.9, -1.8], [1.9, 2.4], [-1.5, 2.4], [-1.5, 0.2], [-2.6, 0.2], [-2.6, -1], [-1.5, -1]], plan = planFrom(shoot({ corners, window: { wall: 3, from: 0.3, to: 1.7 }, door: { wall: 5, from: 0.1, to: 1.1 } }, { seed }))!;
    const long = (name: string) => holesOf(plan).filter((hole) => hole.name === name).map(({ wall }) => { const [[x, y], [u, v]] = [plan.corners[wall]!, plan.corners[(wall + 1) % plan.corners.length]!]; return Math.hypot(u - x, v - y); });
    assert.equal(plan.corners.length, 8);
    assert.deepEqual([long("창"), long("문")].map((list) => list.length), [1, 1]);
    assert.ok(Math.abs(long("창")[0]! - 2.2) < 0.35 && Math.abs(long("문")[0]! - 1.2) < 0.35, `${long("창")} ${long("문")}`);
  });
  test(`군데군데 벽 너머로 잘못 읽은 점이 있어도 네모 방은 네모다 (${seed})`, () => {
    // 여덟 번째 열마다 천장 선을 두 칸 내려서, 그쪽 벽이 훨씬 멀어 보이게 한다
    const frames = shoot({ corners: SQUARE }, { seed }).map((frame) => ({ ...frame, chances: frame.chances.map((v, i, all) => {
      const { cols, rows } = frame, cell = i % (cols * rows), row = Math.floor(cell / cols);
      return cell % cols % 8 !== 3 || row < 2 ? v : all[i - 2 * cols]!;
    }) }));
    const plan = planFrom(frames)!;
    assert.equal(plan.corners.length, 4);
    near(plan.area, areaOf(SQUARE), 12);
  });
}

/** 현관이 1m 움푹 들어가 있고, 방 안은 가구가 둘러싸서 바닥과 벽이 만나는 선이 현관에서만 보이는 방 */
const ENTRY: Room = { corners: [[-1.8, -1.5], [1.7, -1.5], [1.7, 1.6], [0.1, 1.6], [0.1, 2.6], [-0.9, 2.6], [-0.9, 1.6], [-1.8, 1.6]], bare: [-0.9, 0.1, 1.6, 2.6] };
/** 한 바퀴를 찍고, 방의 위쪽 벽을 보며 숙여서 두 장을 더 찍은 사진 */
const withFloor = (room: Room, how: { seed: number; held?: number }) => [...shoot(room, how), ...shoot(room, { ...how, pitch: -20 }).slice(0, 2)];
for (const seed of [1, 2]) {
  test(`찾은 벽 너머의 현관에서만 보인 바닥 선은 든 높이를 바꾸지 않는다 (${seed})`, () => {
    near(planFrom(withFloor(ENTRY, { seed }))!.area, areaOf(ENTRY.corners), 12);
  });
  test(`바닥 선이 안 보이면 든 높이를 지어내지 않는다 (${seed})`, () => {
    const { held, floors } = planFrom(shoot({ corners: SQUARE }, { seed, held: 1.6 }))!;
    assert.deepEqual({ held, floors }, { held: 1.45, floors: 0 });
  });
  for (const held of [1.3, 1.6]) test(`찾은 벽과 만나는 바닥 선이 보이면 ${held}m에 든 것을 안다 (${seed})`, () => {
    const plan = planFrom(withFloor({ corners: SQUARE }, { seed, held }))!;
    assert.ok(Math.abs(plan.held - held) < 0.05, `${plan.held.toFixed(2)}m`);
    near(plan.area, areaOf(SQUARE), 12);
  });
}

/** 한 바퀴를 돈 뒤 drop만큼 내려서 문 쪽을 pitch로 세 장 더 찍은 것 */
const withDoor = (room: Room, { seed, held, drop = 0, pitch = 0 }: { seed: number; held: number; drop?: number; pitch?: number }) => [...shoot(room, { seed, held }), ...[0, 1, 17].map((i): Frame => ({ ...shoot(room, { seed: seed + 9, held: held - drop, pitch })[i]!, extra: true }))];
/** 문 앞만 비어 있고 나머지 벽 아래에는 가구가 있는데, AI가 가구 윗면을 바닥으로 잘못 보는 방 */
const FULL: Room = { corners: SQUARE, bare: [-0.6, 0.6, 0.5, 2.5], tops: [-9, 9, -9, 9], door: { wall: 2, from: 1.3, to: 2.1 } };
for (const seed of [1, 2]) for (const held of [1.3, 1.6]) {
  test(`가구 윗면을 바닥으로 읽어도 문 아래의 바닥 선으로 ${held}m에 든 것을 안다 (${seed})`, () => {
    const plan = planFrom([...withFloor(FULL, { seed, held }), ...shoot(FULL, { seed, held, pitch: -20 }).slice(6, 12)])!;
    assert.ok(Math.abs(plan.held - held) < 0.06, `${plan.held.toFixed(2)}m`);
    near(plan.area, areaOf(SQUARE), 15);
  });
  test(`바닥만 보여 준 문은 높이가 달라졌는지 알 수 없어서 넓이를 바꾸지 않고 믿을 만하다고도 하지 않는다 (${held}m, ${seed})`, () => {
    const plan = planFrom(withDoor(FULL, { seed, held, drop: 0.3, pitch: -30 }))!;
    assert.equal(plan.door, false);
    assert.equal(plan.area, planFrom(shoot(FULL, { seed, held }))!.area);
  });
  for (const drop of [0, 0.3]) test(`문을 볼 때 휴대폰을 ${drop}m 내려도 천장과 바닥이 한 사진에 보이면 넓이가 맞는다 (${held}m, ${seed})`, () => {
    const plan = planFrom(withDoor(FULL, { seed, held, drop }))!;
    assert.ok(plan.door);
    near(plan.area, areaOf(SQUARE), 15);
  });
  test(`AI가 문을 일부만 알아봐도, 값이 문과 맞는 옆 벽으로 넓이를 맞춘다 (${held}m, ${seed})`, () => {
    const plan = planFrom(withDoor({ ...FULL, door: { wall: 2, from: 1.6, to: 1.75 } }, { seed, held, drop: 0.3 }))!;
    assert.ok(plan.door);
    near(plan.area, areaOf(SQUARE), 15);
  });
  for (const step of [-0.4, 0.4]) test(`돌면서 문에서 ${step}m 옮겨 서도 ${held}m에 든 것을 안다 (${seed})`, () => {
    const [x0, x1, y0, y1] = FULL.bare!, near: Room = { ...FULL, corners: SQUARE.map(([x, y]): Point => [x, y + step]), bare: [x0, x1, y0 + step, y1 + step] };
    const plan = planFrom([...shoot(FULL, { seed, held, lens: 0.48 }), ...[0, 1, 17].map((i) => shoot(near, { seed: seed + 9, held, lens: 0.48, pitch: -5 })[i]!)])!;
    assert.ok(plan.door);
    assert.ok(Math.abs(plan.held - held) < 0.06, `${plan.held.toFixed(2)}m`);
  });
  test(`문을 못 봤으면 좁게 보인 가구 윗면으로 넓이를 바꾸지 않는다 (${held}m, ${seed})`, () => {
    const room: Room = { corners: SQUARE, bare: [0, 0, 0, 0], tops: [-0.4, 0.4, 0.5, 2.5] }, plan = planFrom(withDoor(room, { seed, held }))!;
    assert.equal(plan.door, false);
    assert.equal(plan.area, planFrom(shoot(room, { seed, held }))!.area);
  });
  test(`움푹 들어간 현관의 문 아래에서도 ${held}m에 든 것을 안다 (${seed})`, () => {
    const plan = planFrom(withFloor({ ...ENTRY, door: { wall: 4, from: 0.05, to: 0.95 } }, { seed, held }))!;
    assert.ok(Math.abs(plan.held - held) < 0.06, `${plan.held.toFixed(2)}m`);
  });
}

for (const seed of [1, 2]) test(`문 위의 천장이 한 단 낮아도 든 높이와 넓이를 안다 (${seed})`, () => {
  const plan = planFrom(withDoor({ ...FULL, drop: [0.6, 2.05] }, { seed, held: 1.45 }))!;
  assert.ok(plan.door);
  assert.ok(Math.abs(plan.held - 1.45) < 0.06, `${plan.held.toFixed(2)}m`);
  near(plan.area, areaOf(SQUARE), 15);
});

test("천장이 높다고 하면 방도 넓어진다", () => {
  const frames = shoot({ corners: SQUARE }), plan = planFrom(frames)!;
  assert.ok(planFrom(frames, 2.6, { near: plan.shape })!.area > plan.area * 1.05);
});

test("천장이 안 보이게 찍었으면 방을 지어내지 않는다", () => {
  assert.equal(planFrom(shoot({ corners: SQUARE }, { pitch: -30 })), null);
  assert.equal(planFrom([]), null);
});

for (const pitch of [4, -6]) test(`휴대폰을 ${pitch}도 들고 돌아도 이웃한 사진을 겹쳐서 넓은 렌즈와 보통 렌즈를 가려낸다`, () => {
  for (const lens of [0.47, 0.75]) {
    const got = lensFrom(shoot({ corners: SQUARE }, { lens, pitch, seed: 3, light: true }));
    assert.ok(Math.abs(got - lens) < 0.03, `${got.toFixed(3)}, 실제 ${lens}`);
  }
});

/** 여섯 번째 사진부터 영상이 45도 돌 만큼까지 밀렸다가 따라잡기를 되풀이한다. */
const behind = (i: number) => (i < 5 ? 0 : (i % 4) * 15);
for (const seed of [1, 2, 3]) test(`영상이 방향 센서보다 늦게 와서 사진이 엉뚱한 벽에 놓인 것을 안다 (${seed})`, () => {
  const room: Room = { corners: SQUARE, window: { wall: 2, from: 0.8, to: 2.6 }, door: { wall: 0, from: 0.4, to: 1.3 } }, how = { seed, pitch: 5, light: true };
  assert.equal(isAskew(shoot(room, how)), false);
  assert.equal(isAskew(shoot(room, { ...how, ahead: behind })), true);
});
test("온통 하얀 방에서 이웃한 사진을 견줄 수 없는 것을 안 이어진다고 하지 않는다", () => {
  const room: Room = { corners: SQUARE, window: { wall: 2, from: 0.8, to: 2.6 }, door: { wall: 1, from: 0.4, to: 1.3 } };
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => isAskew(shoot(room, { seed, pitch: 5, light: true, white: true }))), []);
});

/** 안내대로 움직이는 사람. 1초에 30도씩 돌고, 숙이라면 숙인다. skip에 든 쪽은 처음 한 바퀴 동안 건너뛰고, 문의 천장과 바닥은 door번째로 문을 찍은 사진에서 보인다. late에 든 쪽은 천장이 안 보였다는 것을 문 앞을 비추기 시작한 지 1.5초 뒤에야 안다. */
function follow({ skip = [], door = Infinity, late = [] }: { skip?: number[]; door?: number; late?: number[] } = {}) {
  const shots: Shot[] = [], said: string[] = [];
  let pitch = 5, aim: number | null = null, doorSince: number | null = null, told = Infinity, still = false;
  for (let time = 0; time < 40_000; time += 50) {
    const turned = (time * 0.03) % 360, jumped = time < 12_000 && skip.includes(Math.round(turned / 20) % 18);
    const guide = guideFor({ shots, turned, pitch, speed: jumped ? 90 : still ? 5 : 30, hurried: false, lens: 0.65, door: shots.filter(({ at }) => at === "door").length >= door, aim, doorSince, now: time, sinceShot: time - (shots.at(-1)?.time ?? -1000) });
    if (guide.say !== said.at(-1)) said.push(guide.say);
    if (guide.take !== null) shots.push({ at: guide.take, time, weak: false });
    if (guide.over) return { shots, said };
    aim = guide.aim;
    doorSince = guide.doorSince;
    still = guide.say === "door";
    if (guide.round) told = Math.min(told, time);
    if (time === told + 1500) for (const shot of shots) if (late.includes(shot.at as number)) shot.weak = true;
    pitch = guide.say === "door" ? 0 : guide.say === "lift" || guide.say === "good" ? 15 : 5;
  }
  throw new Error(`끝나지 않았다: ${said.join(", ")}`);
}
test("20도마다 한 장씩 찍고, 한 바퀴 돌면 문을 천장부터 바닥까지 비추게 한다", () => {
  const { shots, said } = follow({ door: 2 });
  assert.deepEqual(shots.slice(0, -2).map(({ at }) => at), Array.from({ length: shots.length - 2 }, (_, i) => i));
  assert.ok(shots.length - 2 >= 16);
  assert.deepEqual(shots.slice(-2).map(({ at }) => at), ["door", "door"]);
  assert.equal(said[0], "start");
  assert.deepEqual(said.slice(-2), ["door", "over"]);
});
test("사진을 늦게 읽어서 다른 쪽을 다시 찍고 와도 문을 볼 시간을 새로 준다", () => {
  const { shots, said } = follow({ door: 5, late: [9, 10, 11] });
  assert.ok(said.lastIndexOf("door") > said.indexOf("door"), said.join(", "));
  assert.equal(shots.filter(({ at }) => at === "door").length, 5);
});
test("문이 끝내 안 보이면 여섯 장까지만 찍고 끝낸다", () => {
  assert.equal(follow().shots.filter(({ at }) => at === "door").length, 6);
});
test("이어서 못 본 쪽이 있으면 그쪽을 더 비춰 달라고 한다", () => {
  const { shots, said } = follow({ skip: [6, 7, 8] });
  assert.ok(said.some((s) => s === "right" || s === "left"), said.join(", "));
  assert.ok(shots.some(({ at }) => at === 7));
});
