import assert from "node:assert/strict";
import { test } from "node:test";
import { TOPICS } from "../lib/asked.ts";
import { areaLineEn, basisLineEn, CHECK_TIPS_EN, doubtEn, keepEn, laidLinesEn, linkEn, linkName, LOOK_WORDS_EN, NEXT_WORDS_EN, rankLineEn, rentLineEn, ROOM_WORDS_EN, SCAN_WORDS_EN, TOPICS_EN, widerLineEn } from "../lib/en.ts";
import { NEXT_WORDS } from "../lib/questions.ts";
import { readShared, RENTS, type SizeRow } from "../lib/size.ts";
import { CHECK_TIPS, laidLines, LOOK_WORDS, SCAN_WORDS } from "../lib/words.ts";

test("순위는 가까운 쪽 끝에서 세고, 1등이면 숫자를 쓰지 않는다", () => {
  assert.equal(rankLineEn("Bongcheon-dong", { narrow: 3, wide: 23, of: 25 }, true),
    "Bongcheon-dong, the neighborhood AIs named most, has the 3rd smallest rooms of 25 AI-named neighborhoods for this money. Only places with 30 or more of these contracts are counted.");
  assert.match(rankLineEn("Hwagok-dong", { narrow: 25, wide: 1, of: 25 }, false), /^Hwagok-dong has the largest rooms of 25 /);
  for (const [n, nth] of [[2, "2nd"], [4, "4th"], [11, "11th"], [12, "12th"], [21, "21st"], [22, "22nd"]] as const)
    assert.match(rankLineEn("A-dong", { narrow: n, wide: 40, of: 50 }, false), new RegExp(` ${nth} smallest `));
});

test("숫자와 단위는 줄 끝에서 갈라지지 않는다", () => {
  assert.equal(keepEn("10 m² (108 sq ft), 3.6 m, 117 in Nowon-gu"), "10\u00a0m²\u00a0(108\u00a0sq\u00a0ft), 3.6\u00a0m, 117 in Nowon-\u2060gu");
});

test("월세를 말한 답은 구나 동의 금액을 적은 답만, 같은 답은 한 번만 센다", () => {
  const claim = (week: string, placeName: string, range: { from: number; to: number } | null) => ({ week, model: "A", placeName, range });
  const rent = { from: 50, to: 51 };
  const claims = [claim("2026-12-20", "봉천동", rent), claim("2026-12-20", "노원구", rent), claim("2026-12-13", "서울", rent), claim("2026-12-06", "노원구", null), claim("2026-11-29", "관악구", rent)];
  assert.equal(areaLineEn(["전용 6평 안팎", "33㎡ 이하", "월세 50만 원"], claims), "2 of them named a rent in won for a neighborhood or district, leaving out prices that include goshiwon (tiny rooms), and 2 gave a room size in m² or pyeong.");
});

test("영어 화면에서 보낸 주소를 열면 같은 돈과 같은 두 동네가 나온다", () => {
  const sent = { house: "단독다가구", deposit: 1000, rent: 58.9, here: "Bongcheon-dong, Gwanak-gu", there: "Seongsu-dong 1-ga, Seongdong-gu" } as const;
  const link = new URL(linkEn(sent), "https://example.com");
  assert.equal(link.pathname, "/en");
  assert.deepEqual(readShared(link.hash), { ...sent, here: linkName(sent.here), there: linkName(sent.there) });
});
test("잰 넓이는 /en/scan에 들고 갔다 와도 그대로다", () => {
  const sent = { house: "단독다가구", deposit: 1000, rent: 50, here: "Bongcheon-dong, Gwanak-gu", there: "-", mine: { area: 15.8, doubt: true } } as const;
  const went = new URL(linkEn(sent, "/en/scan"), "https://example.com"), back = new URL(SCAN_WORDS_EN.link(readShared(went.hash)!), went);
  assert.deepEqual([went.pathname, back.pathname], ["/en/scan", "/en"]);
  assert.deepEqual(readShared(back.hash), { ...sent, here: linkName(sent.here) });
});
test("찍은 방의 창과 문은 수에 맞게 적고, 어림한 천장 높이를 늘 말한다", () => {
  assert.deepEqual([SCAN_WORDS_EN.holes("창", 2), SCAN_WORDS_EN.holes("문", 1), SCAN_WORDS_EN.hole("문")], ["2\u00a0windows", "1\u00a0door", "door"]);
  assert.match(SCAN_WORDS_EN.rough("2.3"), /assumes a 2\.3\sm ceiling/);
  assert.match(SCAN_WORDS_EN.example.rough("2.3"), /drawn on a computer to be 12\.8 m² \(138 sq ft\)\..* assumes a 2\.3\sm ceiling/);
});

const row = (name: string, area: number | null, n = 81): SizeRow => ({ name, n, room: area === null ? null : { area, built: 2001 } });

test("첫 화면의 한 줄은 넓은 쪽을 말하고, 피트는 화면에 적힌 두 크기의 차와 같다", () => {
  const here = row("Bongcheon-dong, Gwanak-gu", 19), dong = (area: number) => ({ label: "Myeonmok", area, mine: false }), seen = (area: number) => ({ label: "The room you saw", area, mine: true });
  assert.equal(widerLineEn(here, dong(27)), "For the same money, you’d get 8 m² (86 sq ft) more in Myeonmok.");
  assert.equal(widerLineEn(here, dong(18.4)), "For the same money, you’d get 0.6 m² (7 sq ft) more in Bongcheon than in Myeonmok.");
  assert.equal(widerLineEn(here, dong(19)), "For the same money, rooms in Bongcheon and Myeonmok are the same size.");
  assert.equal(widerLineEn(here, seen(22)), "The room you saw is 3 m² (32 sq ft) larger than a Bongcheon room.");
  assert.equal(widerLineEn(here, seen(12)), "A Bongcheon room is 7 m² (76 sq ft) larger than the room you saw.");
  assert.equal(widerLineEn(row("Hwagok-dong, Gangseo-gu", null, 8), dong(27)), "Too few contracts were reported in Hwagok at this rent.");
});

test("월세는 원으로 다 적고, 계약이 적으면 크기 대신 건수를 말한다", () => {
  const paid = { house: "단독다가구", deposit: 1000, rent: 35 } as const, hwagok = (n: number) => basisLineEn(paid, row("Hwagok-dong, Gangseo-gu", null, n));
  assert.deepEqual([ROOM_WORDS_EN.won(35), ...RENTS.slice(0, 2).map(ROOM_WORDS_EN.tick)], ["₩350,000", "₩300K", "₩350K"]);
  assert.equal(basisLineEn(paid, row("Bongcheon-dong, Gwanak-gu", 19)), "This is the middle size of 81 reported contracts in Bongcheon at about ₩350,000 a month with a ₩10,000,000 deposit (multi-family houses only). It includes the kitchen and bathroom.");
  assert.match(hwagok(8), /^Only 8 contracts were reported in Hwagok at about /);
  assert.match(hwagok(1), /^Only 1 contract was reported /);
  assert.match(hwagok(0), /^No contracts were reported .* A size needs at least \d+\.$/);
});

test("찍은 두 방은 한국어와 같은 가짓수의 말로 견주고, 넓은 쪽과 비싼 쪽을 부른다", () => {
  const room = (name: string, area: number, rent: number | null = null, deposit: number | null = null) => ({ name, area, rent, deposit });
  const cases: [...Parameters<typeof laidLinesEn>, string[]][] = [
    [room("This room", 12.8), room("Room\u00a01", 15), ["Room\u00a01 is 2.2 m² (23 sq ft) larger."]],
    [room("Your room", 16, 50, 1000), room("Room\u00a02", 12.8, 55, 500), ["Your room is 3.2 m² (34 sq ft) larger.", "Room\u00a02 costs ₩50,000 more a month.", "Its deposit is ₩5,000,000 lower."]],
    [room("Your room", 16, 55, 1000), room("Room\u00a02", 16.4, 50, 500), ["The two rooms are about the same size.", "Your room costs ₩50,000 more a month.", "Its deposit is ₩5,000,000 higher."]],
    [room("Your room", 16, 50, 1000), room("Room\u00a02", 16, 50, 1000), ["The two rooms are about the same size.", "The rent is the same.", "The deposit is the same."]],
    [room("Your room", 16, null, 1000), room("Room\u00a02", 16, 50, 2000), ["The two rooms are about the same size.", "Room\u00a02 has a deposit ₩10,000,000 higher."]],
    [room("Sample", 12.8), room("Saved sample", 16.3), ["The saved sample room is 3.5 m² (37 sq ft) larger."]],
  ];
  for (const [mine, other, said] of cases) {
    assert.deepEqual(laidLinesEn(mine, other), said);
    assert.equal(laidLines(mine, other).length, said.length);
  }
});

test("방 이름은 문장 안에서 소문자로 쓰고, 예시 방에는 관사를 붙인다", () => {
  const home = SCAN_WORDS_EN.keptName("home"), second = SCAN_WORDS_EN.keptName(2);
  assert.equal(doubtEn(home), "The size of your room could be far off.");
  assert.equal(SCAN_WORDS_EN.laidRough(second), "Both sizes are estimates, so the difference is only rough. The size of room\u00a02 could be far off.");
  assert.equal(SCAN_WORDS_EN.wider(row("Bongcheon-dong, Gwanak-gu", 19), 12.8), "A Bongcheon room is 6.2 m² (67 sq ft) larger than this room.");
  assert.equal(SCAN_WORDS_EN.example.wider(row("Bongcheon-dong, Gwanak-gu", 12), 12.8), "The sample room is 0.8 m² (9 sq ft) larger than a Bongcheon room.");
  assert.equal(SCAN_WORDS_EN.laidPicture(home, 6, "16 m²", { name: second, size: "20 m²" }), "Your room from above, at an angle. 6 walls, about 16 m², with an outline of room\u00a02, 20 m²");
  assert.equal(ROOM_WORDS_EN.picture(SCAN_WORDS_EN.example.mine, 6, "12.8 m²", { name: "Bongcheon", size: "19 m²" }), "The sample room from above, at an angle. 6 walls, about 12.8 m², with an outline of a Bongcheon room, 19 m²");
  assert.match(ROOM_WORDS_EN.shape(second, false), /copies the shape of room\u00a02, since/);
  assert.deepEqual([home, second, ROOM_WORDS_EN.name("Seongsu-dong 1-ga, Seongdong-gu"), ROOM_WORDS_EN.name("Nowon-gu")].map((name) => `${name}${SCAN_WORDS_EN.pause(name)}20 m²`), ["Your room 20 m²", "Room\u00a02, 20 m²", "Seongsu 1-ga 20 m²", "Nowon-gu 20 m²"]);
});

test("첫 화면의 월세는 어떤 계약을 몇 건 세었는지 말하고, 계약이 적으면 월세를 말하지 않는다", () => {
  const rent = { mid: 55.6, from: 45, to: 65, built: 2011 }, name = "Bongcheon-dong, Gwanak-gu";
  assert.equal(rentLineEn("단독다가구", 19, { name, n: 449, rent }), "Middle rent of 449 reported contracts in Bongcheon for multi-family house rooms of 17 to 21 m². Half are ₩450,000 to ₩650,000. A typical building dates from about 2011.");
  assert.equal(rentLineEn("연립다세대", 19, { name, n: 6, rent: null }), "Bongcheon has 6 reported contracts for a villa room of 17 to 21 m². With fewer than 10, no rent is shown.");
  const { table, tick } = ROOM_WORDS_EN;
  assert.deepEqual([table.title(name), table.rent(56), table.flag(name, 56), tick(0), tick(20), table.end(100), table.end(150)], ["Rent in Bongcheon", "₩560,000 a month", "Bongcheon ₩560K", "₩0", "₩200K", "₩1M", "₩1.5M"]);
  assert.deepEqual([["Bongcheon-dong"], ["Bongcheon-dong", "Sillim-dong"]].map(table.few), ["Bongcheon has few contracts at this size.", "Bongcheon and Sillim have few contracts at this size."]);
});

test("중개사에게 보낼 글은 한국어와 영어가 같은 수의 질문을 같은 금액으로 묻는다", () => {
  const seen = { id: "a", as: 1, day: "2027-01-01", corners: [], holes: [], high: 2.3, area: 19, doubt: false, deposit: 1000, rent: 50 } as never;
  for (const room of [null, seen]) {
    const [korean, english] = NEXT_WORDS_EN.message(room).split("(English)") as [string, string], asks = (text: string) => text.match(/^\d+\. /gm)?.length;
    assert.equal(asks(korean), asks(english));
    assert.match(korean, /500만 원/);
    assert.match(english, /₩5,000,000/);
    assert.equal(english.includes("₩10,000,000 deposit and ₩500,000 a month"), room !== null);
  }
});

test("첫 화면과 방 찍기의 말은 한국어와 같은 칸이 모두 영어로 차 있다", () => {
  /** 두 벌의 말을 같이 훑어 영어 쪽에 빠졌거나 한글이 남은 칸을 찾는다 */
  const gaps = (korean: unknown, english: unknown, at: string): string[] => {
    if (korean && typeof korean === "object") return Object.keys(korean).flatMap((key) => gaps(korean[key as never], (english as Record<string, unknown> | undefined)?.[key], `${at}.${key}`));
    return typeof english === typeof korean && !(typeof english === "string" && (!english.trim() && korean || /[가-힣]/.test(english))) ? [] : [at];
  };
  const names = Object.fromEntries(Object.entries(TOPICS).map(([topic, { name }]) => [topic, name]));
  assert.deepEqual([...gaps(names, TOPICS_EN, "TOPICS"), ...gaps(CHECK_TIPS, CHECK_TIPS_EN, "CHECK_TIPS"), ...gaps(LOOK_WORDS, LOOK_WORDS_EN, "LOOK"), ...gaps(SCAN_WORDS, SCAN_WORDS_EN, "SCAN"), ...gaps({ ...NEXT_WORDS }, NEXT_WORDS_EN, "NEXT")], []);
  const bullets = (note: string) => note.match(/^- /gm)?.length;
  assert.equal(bullets(NEXT_WORDS_EN.note("/")), bullets(NEXT_WORDS.note("/")));
  assert.deepEqual(SCAN_WORDS_EN.kept.looked({ facing: 225, checked: ["sun", "mold"] }), ["southwest window", "2 checked"]);
  assert.equal(LOOK_WORDS_EN.facing(718, 4).startsWith("4 of 718 AI answers"), true);
});

test("창에 해 드는 시각은 어느 쪽, 어느 달이든 한국어와 같은 시각이다", () => {
  const plain = (text: string) => text.replaceAll("\u00a0", " ");
  const read = (text: string) => [...plain(text).matchAll(/(\d+|noon)(?: ([ap])\.m\.)? to (\d+|noon)(?: ([ap])\.m\.)?/g)].map(([, from, a, to, b]) => {
    const hour = (v: string, half?: string) => (v === "noon" ? 12 : Number(v) + (half === "p" ? 12 : 0));
    return `${hour(from!, a ?? b)}~${hour(to!, b)}`;
  });
  for (let side = 0; side < 8; side++) for (let month = 1; month <= 12; month++) {
    const korean = SCAN_WORDS.checks.sun(side * 45, month).replaceAll("\u2060", "").match(/\d+~\d+/g) ?? [];
    for (const say of [SCAN_WORDS_EN.checks.sun, LOOK_WORDS_EN.sun]) assert.deepEqual(read(say(side * 45, month)), korean, `${side * 45}도 ${month}월 ${say(side * 45, month)}`);
  }
  assert.equal(plain(SCAN_WORDS_EN.checks.sun(0, 1)), "No direct sun in January");
  assert.equal(plain(LOOK_WORDS_EN.sun(225, 1)), "A southwest window gets January sun from 11 a.m. to 5 p.m.");
});
