import assert from "node:assert/strict";
import { test } from "node:test";
import { dropRoom, type KeptRoom, keepRoom, layOver, readKept, seenRooms, writeKept } from "../lib/scan/kept.ts";
import { josa, laidLines, ROOM_WORDS, SCAN_WORDS } from "../lib/words.ts";

const BENT: [number, number][] = [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]];
const room = (id: string, more: Partial<KeptRoom> = {}) => ({ id, day: "2026-12-31", corners: BENT, holes: [{ name: "창" as const, wall: 0, from: 0.5, to: 2.1 }], high: 2.3, area: 12.8, doubt: false, facing: 225, checked: ["sun"], deposit: 1000, rent: 50, ...more });
const names = (rooms: KeptRoom[]) => rooms.map(({ as, id }) => `${as} ${id}`);

test("남긴 방을 적은 그대로 읽는다", () => {
  const rooms = keepRoom(keepRoom([], room("a", { deposit: null, rent: null, doubt: true })), room("b"), "home");
  assert.deepEqual(readKept(writeKept(rooms)), rooms);
});

test("아직 없거나 글이 깨졌으면 남긴 방이 없는 것이고, 한 방만 깨졌으면 그 방만 버린다", () => {
  for (const text of [null, "", "[{", "null", "3", "{}", "\"방\""]) assert.deepEqual(readKept(text), [], String(text));
  const good = { ...room("a"), as: 1 }, broken = [
    null, 7, {}, { ...good, id: 3 }, { ...good, as: "house" }, { ...good, as: 0 }, { ...good, as: 1.5 }, { ...good, day: "12/31" }, { ...good, day: "2026-13-40" },
    { ...good, corners: BENT.slice(3) }, { ...good, corners: Array(15).fill([0, 0]) }, { ...good, corners: BENT.with(2, [1, null as unknown as number]) }, { ...good, corners: [...BENT, [1]] }, { ...good, corners: "네모" },
    { ...good, area: 0 }, { ...good, area: 900 }, { ...good, area: "12.8" }, { ...good, high: null }, { ...good, holes: null }, { ...good, holes: [{ name: "창", wall: 9, from: 0, to: 1 }] }, { ...good, holes: [{ name: "굴", wall: 0, from: 0, to: 1 }] }, { ...good, holes: [null] },
  ];
  assert.deepEqual(readKept(JSON.stringify([...broken, good])), [good]);
  // 돈만 이상하면 돈만 비우고, 틀릴 수 있다는 표시가 깨졌으면 틀릴 수 있다고 본다
  assert.deepEqual(readKept(JSON.stringify([{ ...good, deposit: -1, rent: "50", doubt: undefined }])), [{ ...good, deposit: null, rent: null, doubt: true }]);
  // 창 방향과 확인한 것을 적기 전에 남긴 방도 그대로 읽는다
  const { facing: _, checked: __, ...old } = good;
  assert.deepEqual(readKept(JSON.stringify([old, { ...good, facing: 360, checked: [3, "mold"] }])), [{ ...good, facing: null, checked: [] }, { ...good, facing: null, checked: ["mold"] }]);
});

test("지금 사는 방은 하나뿐이라 바꿔 넣고, 본 방은 차례대로 번호를 붙인다", () => {
  let rooms = keepRoom(keepRoom(keepRoom([], room("a")), room("b")), room("c"), "home");
  assert.deepEqual(names(rooms), ["home c", "1 a", "2 b"]);
  rooms = keepRoom(rooms, room("d"), "home");
  assert.deepEqual(names(rooms), ["home d", "1 a", "2 b"]);
  // 앞의 방을 지워도 남은 방의 번호는 그대로고, 되돌리면 제자리로 온다
  const without = dropRoom(rooms, "a");
  assert.deepEqual(names(keepRoom(without, room("e"))), ["home d", "2 b", "3 e"]);
  assert.deepEqual(names(keepRoom(without, room("a"), 1)), names(rooms));
});

test("첫 화면의 본 방 수에는 지금 사는 방을 넣지 않고, 안 적은 돈은 안 적었다고 한다", () => {
  const { title, paid } = ROOM_WORDS.table.seen, home = keepRoom([], room("h"), "home"), two = keepRoom(keepRoom(home, room("a")), room("b"));
  assert.deepEqual([[], home, two].map((rooms) => title(seenRooms(rooms).length)), ["본 방 0곳", "본 방 0곳", "본 방 2곳"]);
  assert.deepEqual([null, 0, 50, 55.5, 1000, 10000, 15000].map((money) => paid(money).replaceAll("\u00a0", " ")), ["안 적음", "0만", "50만", "55.5만", "1,000만", "1억", "1억 5,000만"]);
});

test("다른 쪽을 보고 찍은 같은 방은 돌려서 완전히 겹친다", () => {
  let turned = BENT.map(([x, y]): [number, number] => [x + 3, y - 1]);
  for (let quarter = 0; quarter < 4; quarter++) {
    const laid = layOver(BENT, turned);
    assert.ok(BENT.every(([x, y]) => laid.some(([u, v]) => Math.hypot(x - u, y - v) < 1e-9)), `${quarter * 90}도 ${JSON.stringify(laid)}`);
    turned = turned.map(([x, y]) => [y, -x]);
  }
});

test("찍은 두 방은 넓은 쪽과 비싼 쪽을 말하고, 0.3평 안쪽이면 비슷하다고 한다", () => {
  const mine = { name: "이 방", area: 12.8, deposit: 1000, rent: 55 }, home = { name: "지금 사는 방", area: 16.9, deposit: 1000, rent: 50 };
  assert.deepEqual(laidLines(mine, home), ["지금 사는 방이 1.2평 더 넓어요", "월세는 이 방이 5만 원 비싸요", "보증금은 같아요"]);
  assert.deepEqual(laidLines(home, mine), laidLines(mine, home));
  assert.deepEqual(laidLines({ ...mine, rent: null }, { ...home, deposit: null }), ["지금 사는 방이 1.2평 더 넓어요"]);
  // 보증금은 월세 줄에서 부른 방의 이야기를 잇고, 부른 방이 없으면 많은 쪽을 부른다
  const paid = (deposit: number, rent: number | null) => laidLines({ ...mine, rent: rent && 55 }, { ...home, area: 13.8, deposit, rent });
  assert.deepEqual(paid(500, 50), ["두 방은 크기가 비슷해요", "월세는 이 방이 5만 원 비싸요", "보증금은 500만 원 많아요"]);
  assert.deepEqual(paid(3000, 50).at(-1), "보증금은 2,000만 원 적어요");
  assert.deepEqual(paid(3000, 55), ["두 방은 크기가 비슷해요", "월세는 같아요", "보증금은 지금 사는 방이 2,000만 원 많아요"]);
  assert.deepEqual(paid(500, null), ["두 방은 크기가 비슷해요", "보증금은 이 방이 500만 원 많아요"]);
});

test("번호로 끝나는 이름에도 읽는 소리에 맞는 조사를 붙인다", () => {
  assert.deepEqual([1, 2, 3, 10].map((n) => josa(`본 방 ${n}`, "이", "가")), ["본 방 1이", "본 방 2가", "본 방 3이", "본 방 10이"]);
  assert.deepEqual((["home", 9] as const).map((as) => SCAN_WORDS.pause(SCAN_WORDS.keptName(as))), [" ", ", "]);
  assert.deepEqual(([1, 2, 3, 10, "home"] as const).map((as) => SCAN_WORDS.kept.done(as).replaceAll("\u00a0", " ")), ["본 방 1로 남겼어요", "본 방 2로 남겼어요", "본 방 3으로 남겼어요", "본 방 10으로 남겼어요", "지금 사는 방으로 남겼어요"]);
});

test("찍은 결과에서는 방금 찍은 방을 어디서나 이 방이라고 부른다", () => {
  const bong = { name: "봉천동", n: 30, room: { area: 19, built: 2001 } }, plain = (text: string) => text.replaceAll("\u00a0", " ");
  for (const [words, name] of [[SCAN_WORDS, "이 방"], [{ ...SCAN_WORDS, ...SCAN_WORDS.example }, "예시 방"]] as const) {
    assert.equal(plain(words.mine), name);
    assert.equal(plain(words.wider(bong, 11)), `봉천동 방이 ${name}보다 2.4평 넓어요`);
    assert.ok(plain(words.picture(4, "3.3평", null)).includes(name));
  }
});
