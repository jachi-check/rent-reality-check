import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Guide, guideFor, type Shot } from "../lib/scan/guide.ts";
import { rotation } from "../lib/scan/pose.ts";
import { moveOf, type Path } from "../lib/scan/source.ts";
import { SCAN_WORDS } from "../lib/words.ts";

const path = JSON.parse(readFileSync(new URL("../public/sample-room.json", import.meta.url), "utf8")) as Path;
const RAD = Math.PI / 180;

/** 예시 방의 영상을 틀어 놓고 안내가 끝날 때까지 돈다. 화면은 tick(ms)마다 그리고, AI는 사진 한 장을 each(ms)에 읽는다. weak에 든 쪽은 처음 찍은 사진에서 천장이 안 보인다. */
function watch({ tick = 50, each = 500, loading = 0, weak = [] }: { tick?: number; each?: number; loading?: number; weak?: number[] } = {}) {
  const shots: Shot[] = [], recent: { yaw: number; now: number }[] = [], length = path.turns.length / path.fps;
  let time = 0, read = 0, busy = loading, guide: Guide | null = null, first: number | null = null;
  for (let now = 0; now < 600_000; now += tick) {
    const { ahead } = rotation(...path.turns[Math.round(time * path.fps) % path.turns.length]!), yaw = Math.atan2(ahead[0], ahead[1]) / RAD;
    first ??= yaw;
    recent.push({ yaw, now });
    while (now - recent[0]!.now >= 260) recent.shift();
    const turned = (yaw - first + 720) % 360, speed = Math.abs(((yaw - recent[0]!.yaw + 540) % 360) - 180) / Math.max(0.03, (now - recent[0]!.now) / 1000);
    guide = guideFor({ shots, turned, pitch: Math.asin(ahead[2]) / RAD, speed, hurried: false, lens: 0.68, door: shots.slice(0, read).filter(({ at }) => at === "door").length > 1, aim: guide?.aim ?? null, doorSince: guide?.doorSince ?? null, now, sinceShot: now - (shots.at(-1)?.time ?? -Infinity) });
    if (guide.over) return { shots, seconds: now / 1000 };
    if (guide.take !== null) shots.push({ at: guide.take, time: now, weak: false });
    if (read < shots.length && now >= busy + each) {
      const shot = shots[read++]!;
      shot.weak = weak.includes(shot.at as number) && shots.filter(({ at }) => at === shot.at).length < 2;
      busy = now;
    }
    const move = moveOf({ isLoading: now < loading, unread: shots.length - read, round: guide.round, over: guide.over }, time, path.hold);
    if (move === "turn") time = (time + tick / 1000) % length;
    if (move === "back") time = path.hold[0];
  }
  throw new Error("안내가 끝나지 않았다");
}

test("예시 방을 한 바퀴 돌면 쪽마다 한 장씩 찍고 문을 비춘 뒤 끝난다", () => {
  const { shots, seconds } = watch(), round = shots.filter(({ at }) => at !== "door").map(({ at }) => at);
  assert.deepEqual(round, Array.from({ length: round.length }, (_, i) => i));
  assert.ok(round.length >= 17 && shots.length - round.length >= 2);
  assert.ok(seconds < 25, `${seconds}초`);
});
for (const [name, how] of [
  ["AI가 사진 한 장에 6초씩 걸려도", { each: 6000 }],
  ["화면이 1초에 두 번만 그려져도", { tick: 500 }],
  ["화면이 2초씩 멈춰서 여러 쪽을 놓쳐도", { tick: 2000 }],
  ["모델을 1분 동안 받아도", { loading: 60_000 }],
  ["천장이 안 보인 쪽이 많아도", { weak: [2, 3, 4, 9, 10, 11] }],
  ["천장이 안 보인 쪽이 많고 느려도", { weak: [2, 3, 4, 9, 10, 11], each: 4000, tick: 300 }],
] as const) test(`${name} 예시 방의 안내는 끝난다`, () => {
  const { shots } = watch({ ...how, weak: [..."weak" in how ? how.weak : []] });
  assert.ok(shots.filter(({ at }) => at === "door").length > 0, "문을 비추지 못했다");
});

test("예시 방의 영상은 끝에서 처음으로 이어지고, 화면에 적은 넓이는 그린 넓이다", () => {
  const [a, b] = [path.turns[0]!, path.turns.at(-1)!];
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 0.5, `${v} ${b[i]}`));
  assert.ok(SCAN_WORDS.example.rough("2.3").includes(`${path.area}㎡`));
});
