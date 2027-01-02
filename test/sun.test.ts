import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { WINDOW_FACING } from "../lib/look.ts";
import { sideOf, sunAt, sunlightIn } from "../lib/sun.ts";
import { sunHours } from "../lib/words.ts";

const at = (clock: string) => { const [hour, minute] = clock.split(":").map(Number) as [number, number]; return hour * 60 + minute; };
const near = (got: number, real: number, off: number) => assert.ok(Math.abs(got - real) <= off, `${got.toFixed(2)}, 실제 ${real}`);

// 높이는 천문 연감의 약식으로 따로 낸 2027년 값이다
for (const [name, month, day, height] of [["동지", 12, 22, 29], ["춘분", 3, 21, 52.6], ["하지", 6, 21, 75.9]] as const) test(`서울의 ${name}에 해가 가장 높이 뜬 높이가 맞고, 그때 해는 남쪽에 있다`, () => {
  const top = Array.from({ length: 1440 }, (_, minute) => sunAt(month, day, minute)).reduce((a, b) => (b.height > a.height ? b : a));
  near(top.height, height, 0.3);
  near(top.azimuth, 180, 1);
});

// 해의 위쪽 끝이 지평선에 걸리고 공기가 빛을 굽혀서, 뜨고 질 때 해 가운데의 높이는 0도가 아니라 -0.83도다
for (const [name, month, day, rise, set] of [["동지", 12, 22, "07:43", "17:17"], ["하지", 6, 21, "05:11", "19:57"]] as const) test(`서울의 ${name}에 해는 ${rise}에 떠서 ${set}에 진다`, () => {
  near(sunAt(month, day, at(rise)).height, -0.83, 0.3);
  near(sunAt(month, day, at(set)).height, -0.83, 0.3);
  assert.ok(sunAt(month, day, at(rise)).azimuth < 180 && sunAt(month, day, at(set)).azimuth > 180);
});

const long = (facing: number, month: number) => sunlightIn(facing, month).reduce((sum, { from, to }) => sum + to - from, 0);

test("남향 창은 12월 한낮에 해가 들고 6월에는 짧게 든다", () => {
  const [day, ...more] = sunlightIn(180, 12);
  assert.ok(day && more.length === 0 && day.from < at("10:00") && day.to > at("15:00"));
  assert.ok(long(180, 6) > 0 && long(180, 6) < long(180, 12));
});
test("북향 창은 12월에 해가 안 들고, 6월에는 아침과 저녁에 나뉘어 든다", () => {
  assert.deepEqual(sunlightIn(0, 12), []);
  const [morning, evening, ...more] = sunlightIn(0, 6);
  assert.ok(morning && evening && more.length === 0 && morning.to < at("12:00") && evening.from > at("12:00"));
});
test("남서향 창은 오후에 해가 들고 해가 낮아지면 끝난다", () => {
  for (const month of [3, 6, 12]) {
    const [day, ...more] = sunlightIn(225, month);
    assert.ok(day && more.length === 0 && day.to > at("15:00"));
    assert.ok(sunAt(month, 15, day.to).height > 5 && sunAt(month, 15, day.to + 10).height <= 5);
  }
});

test("방위는 가장 가까운 여덟 쪽의 이름으로 부른다", () => {
  assert.deepEqual([0, 45, 90, 135, 180, 225, 270, 315].map(sideOf), ["북쪽", "북동쪽", "동쪽", "남동쪽", "남쪽", "남서쪽", "서쪽", "북서쪽"]);
  assert.deepEqual([22, 23, 359].map(sideOf), ["북쪽", "북동쪽", "북쪽"]);
});

test("해 드는 시각은 확실한 안쪽 시간만 시 단위로 말하고, 안 들면 안 든다고 한다", () => {
  assert.equal(sunHours(225, 1).replaceAll("\u2060", ""), "11~17시에 해가 들어요");
  assert.equal(sunHours(0, 12), "해가 바로 안 들어요");
});
test("첫 화면의 창 방향은 예시 영상과 같다", () => {
  assert.equal(JSON.parse(readFileSync(new URL("../public/sample-room.json", import.meta.url), "utf8")).north, WINDOW_FACING);
});
