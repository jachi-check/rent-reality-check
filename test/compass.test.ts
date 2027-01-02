import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { average, facingOf, openCompass } from "../lib/scan/compass.ts";
import type { Point } from "../lib/scan/outline.ts";
import { rotation } from "../lib/scan/pose.ts";
import type { Path } from "../lib/scan/source.ts";
import { sideOf } from "../lib/sun.ts";

const RAD = Math.PI / 180;
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
const near = (got: number | null, real: number, off: number) => assert.ok(got !== null && apart(got, real) <= off, `${got}, 실제 ${real}`);

/** 서울에서 나침반의 북쪽은 진짜 북쪽보다 서쪽으로 9도 돌아가 있다. */
const WEST = 9;
/** 벽이 25도 돌아간 방. 첫째 벽의 창은 켤 때 휴대폰이 향한 쪽에서 오른쪽으로 25도에 있고, 진짜로는 225도를 본다. */
const TILT = 25, NORTH = 225 - TILT;
const ROOM = { tilt: TILT * RAD, walls: ([[0, 1], [1, 0], [0, -1], [-1, 0]] as Point[]).map((normal) => ({ normal, away: 2, lower: 1 })) };

/** 오른쪽으로 한 바퀴 돌면서, 처음 20도는 화면을 보느라 숙여 들고 그 뒤로는 천장이 보이게 젖혀 든다. 좌우로는 조금씩 기운다. yaw는 켠 쪽에서, real은 진짜 북쪽에서 잰 도다. */
const turns = Array.from({ length: 720 }, (_, i) => ({ yaw: i / 2, real: i / 2 + NORTH, beta: i < 40 ? 60 : 105, gamma: 2 * Math.sin(i / 9), wobble: 6 * Math.sin(i / 5) }));
const android = (off = (wobble: number) => wobble) => {
  const compass = openCompass();
  for (const { yaw, real, beta, gamma, wobble } of turns) compass.addPose(rotation(-yaw, beta, gamma), rotation(-(real + WEST + off(wobble)), beta, gamma));
  return compass.north();
};
/** 위쪽이 몸 쪽으로 flip도 넘게 넘어가면 반대쪽을 말하는 아이폰 */
const iphone = (flip: number, { list = turns, accuracy = 10 } = {}) => {
  const compass = openCompass();
  for (const { yaw, real, beta, gamma, wobble } of list) {
    const room = rotation(-yaw, beta, gamma), lean = (Math.atan2(room.up[0], room.up[1]) / RAD) - yaw, back = beta > 90 && beta - 90 <= flip ? 180 : 0;
    compass.addHeading(room, (real + WEST + lean + back + wobble + 720) % 360, accuracy);
  }
  return compass.north();
};

test("359도와 1도의 평균은 0도고, 흩어진 정도는 벌어진 만큼이다", () => {
  near(average([359, 1]).mean, 0, 1e-9);
  near(average([359, 1]).spread, 1, 0.01);
  assert.ok(average([0, 90, 180, 270]).spread > 90);
});

test("안드로이드는 한 바퀴 돌면 창이 225도를 본다고 안다", () => {
  near(facingOf(ROOM, 0, android()!), 225, 1);
  near(facingOf(ROOM, 1, android()!), 315, 1);
});
for (const [name, flip] of [["젖히자마자", 0], ["한참 젖혀야", 30]] as const) test(`아이폰은 위쪽이 뒤로 넘어갈 때 ${name} 반대쪽을 말해도 창이 225도를 본다고 안다`, () => {
  near(facingOf(ROOM, 0, iphone(flip)!), 225, 2);
});

test("창을 똑바로 볼 때의 나침반 방위가 그 창이 보는 쪽이다", () => {
  const { ahead } = rotation(-(TILT + NORTH), 90, 0);
  near(facingOf(ROOM, 0, NORTH), Math.atan2(ahead[0], ahead[1]) / RAD + 360, 1e-6);
});

test("나침반이 없거나, 값이 모자라거나 흩어지거나, 틀렸다고 하면 모른다고 한다", () => {
  assert.equal(openCompass().north(), null);
  assert.equal(android((wobble) => wobble * 10), null);
  assert.equal(iphone(0, { accuracy: -1 }), null);
  assert.equal(iphone(0, { list: turns.slice(0, 20) }), null);
  assert.equal(iphone(0, { list: turns.slice(40) }), null, "젖혀 든 값만으로는 앞뒤를 모른다");
});

test("예시 방의 창은 남서쪽을 본다", () => {
  const { north } = JSON.parse(readFileSync(new URL("../public/sample-room.json", import.meta.url), "utf8")) as Path;
  assert.equal(sideOf(facingOf({ ...ROOM, tilt: 0 }, 0, north)), "남서쪽");
});
