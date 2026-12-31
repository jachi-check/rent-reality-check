import assert from "node:assert/strict";
import { test } from "node:test";
import { areaLineEn, basisLineEn, keepEn, linkEn, linkName, rankLineEn, ROOM_WORDS_EN, SCAN_WORDS_EN, widerLineEn } from "../lib/en.ts";
import { readShared, RENTS, type SizeRow } from "../lib/size.ts";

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
  assert.match(SCAN_WORDS_EN.rough("2.3"), /takes the ceiling as 2\.3 m high/);
  assert.match(SCAN_WORDS_EN.example.rough("2.3"), /drawn on a computer to be 12\.8 m² \(138 sq ft\)\..* takes the ceiling as 2\.3 m high/);
});

const row = (name: string, area: number | null, n = 81): SizeRow => ({ name, n, room: area === null ? null : { area, built: 2001 } });

test("첫 화면의 한 줄은 넓은 쪽을 말하고, 피트는 화면에 적힌 두 크기의 차와 같다", () => {
  const here = row("Bongcheon-dong, Gwanak-gu", 19), dong = (area: number) => ({ label: "Myeonmok-dong", area, mine: false }), seen = (area: number) => ({ label: "The room you saw", area, mine: true });
  assert.equal(widerLineEn(here, dong(27)), "For the same money, you’d get 8 m² (86 sq ft) more in Myeonmok-dong.");
  assert.equal(widerLineEn(here, dong(18.4)), "For the same money, you’d get 0.6 m² (7 sq ft) more in Bongcheon-dong than in Myeonmok-dong.");
  assert.equal(widerLineEn(here, dong(19)), "For the same money, rooms in Bongcheon-dong and Myeonmok-dong are the same size.");
  assert.equal(widerLineEn(here, seen(22)), "The room you saw is 3 m² (32 sq ft) larger than a typical Bongcheon-dong room.");
  assert.equal(widerLineEn(here, seen(12)), "A typical Bongcheon-dong room is 7 m² (76 sq ft) larger than the room you saw.");
  assert.equal(widerLineEn(row("Hwagok-dong, Gangseo-gu", null, 8), dong(27)), "Too few contracts were reported in Hwagok-dong at this rent.");
});

test("월세는 원으로 다 적고, 계약이 적으면 크기 대신 건수를 말한다", () => {
  const paid = { house: "단독다가구", deposit: 1000, rent: 35 } as const, hwagok = (n: number) => basisLineEn(paid, row("Hwagok-dong, Gangseo-gu", null, n));
  assert.deepEqual([ROOM_WORDS_EN.won(35), ...RENTS.slice(0, 2).map(ROOM_WORDS_EN.tick)], ["₩350,000", "₩300K", "₩350K"]);
  assert.equal(basisLineEn(paid, row("Bongcheon-dong, Gwanak-gu", 19)), "This is the middle size of 81 reported contracts in Bongcheon-dong at about ₩350,000 a month with a ₩10,000,000 deposit (multi-family houses only). It includes the kitchen and bathroom.");
  assert.match(hwagok(8), /^Only 8 contracts were reported in Hwagok-dong at about /);
  assert.match(hwagok(1), /^Only 1 contract was reported /);
  assert.match(hwagok(0), /^No contracts were reported .* A size needs at least \d+\.$/);
});
