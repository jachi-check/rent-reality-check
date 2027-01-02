import assert from "node:assert/strict";
import { test } from "node:test";
import { facing, FOCAL, nearest, SPOTS, spotOn, yawTo } from "../lib/look.ts";
import type { Vec } from "../lib/scan/pose.ts";

const round = (on: [number, number] | null) => on && on.map((v) => Math.round(v * 10) / 10 + 0);

test("보는 쪽의 한가운데는 그림 가운데에 오고, 오른쪽과 아래가 +다", () => {
  assert.deepEqual(round(spotOn(0, 0, [0, 2, 0])), [0, 0]);
  assert.deepEqual(round(spotOn(90, 0, [2, 0, 0])), [0, 0]);
  assert.deepEqual(round(spotOn(0, 0, [2, 2, 0])), [FOCAL, 0]); // 45도 오른쪽
  assert.deepEqual(round(spotOn(0, 0, [0, 2, -2])), [0, FOCAL]);
  // 고개를 숙이면 같은 자리가 위로 올라간다
  assert.ok(spotOn(0, -10, [0, 2, 0])![1] < 0);
});

test("등 뒤에 있는 것은 그리지 않는다", () => {
  assert.equal(spotOn(0, 0, [0, -2, 0]), null);
  assert.equal(spotOn(0, 0, [2, 0, 0]), null);
});

test("이름표를 누르면 가까운 쪽으로 돌고, 여러 바퀴를 돌았어도 되감지 않는다", () => {
  assert.deepEqual([nearest(350, 10), nearest(10, 350), nearest(725, 0), nearest(-400, 30)], [370, -10, 720, -330]);
});

test("이름표마다 그쪽을 보면 그 이름표가 골라지거나, 같은 벽의 이웃이 골라진다", () => {
  const tags = Object.entries(SPOTS).map(([id, at]) => ({ id, at: at as Vec }));
  for (const { id, at } of tags) {
    const seen = facing(yawTo(at), (Math.atan2(at[2], Math.hypot(at[0], at[1])) * 180) / Math.PI, tags);
    assert.equal(seen?.id, id);
  }
  // 아무것도 없는 벽
  assert.equal(facing(180, 0, tags), undefined);
});
