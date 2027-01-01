import assert from "node:assert/strict";
import { test } from "node:test";
import { flagDongs, readShared, rentAt, type RentRow, sameMoney, shareHash, sizeOf, startSizes, widerThan, widest, rankOf, type SizeRow, rentOf, RENTS, rivalOf, shownDongs, opening, fits } from "../lib/size.ts";
import type { Contract, House, Place } from "../lib/types.ts";
import { basisLine, keep, rankLine, rentLine, sizeLine, widerLine } from "../lib/words.ts";

const home = (rent: number, area = 20, more: Partial<Contract> = {}): Contract => ({ deposit: 1000, rent, area, house: "단독다가구", built: 2000, floor: 2, ...more });
const money = { house: "단독다가구" as House, deposit: 1000, rent: 50 };
const row = (name: string, n: number, area: number | null, built: number | null = 2000): SizeRow => ({ name, n, room: area === null ? null : { area, built } });

test("같은 돈은 집 종류가 같고 맞춘 월세가 3만 원 안쪽으로 차이 나는 월세 계약이다", () => {
  const near = [home(47), home(50), home(53)];
  assert.deepEqual(sameMoney([...near, home(46.9), home(53.1), home(50, 20, { house: "오피스텔" }), home(0, 20, { deposit: 9000 })], money), near);
  // 보증금이 달라도 맞춘 월세가 같으면 같은 돈이고, 딱 3만 원 차이는 넣는다
  assert.equal(sameMoney([home(65, 20, { deposit: 2000 }), home(71, 20, { deposit: 2000 })], { ...money, deposit: 2000, rent: 68 }).length, 2);
});

test("방 크기와 지은 해는 가운데 값이고, 10건이 안 되면 재지 않는다", () => {
  const nine = Array.from({ length: 9 }, (_, i) => home(50, 15 + i, { built: 1990 + i }));
  assert.deepEqual(sizeOf(nine, money), { n: 9, room: null });
  assert.deepEqual(sizeOf([...nine, home(50, 30, { built: null })], money), { n: 10, room: { area: 19.5, built: 1994 } });
  assert.deepEqual(sizeOf(Array.from({ length: 10 }, () => home(50, 20, { built: null })), money).room, { area: 20, built: null });
});

test("같은 크기는 집 종류가 같고 넓이가 2㎡ 안쪽으로 차이 나는 월세 계약이고, 월세는 보증금을 맞춘 가운데 값과 절반이 드는 구간이다", () => {
  const near = [41, 42, 43, 44, 45, 46, 47, 48, 49].map((rent, i) => home(rent, i % 2 ? 17 : 21, { built: 2001 + i }));
  const others = [home(90, 16.9), home(90, 21.1), home(90, 19, { house: "오피스텔" }), home(0, 19, { deposit: 9000 })];
  assert.deepEqual(rentAt([...near, ...others], "단독다가구", 19), { n: 9, rent: null });
  // 보증금 2,000만 원에 월세 50만 원은 1,000만 원으로 맞추면 55.55만 원이다
  const { n, rent } = rentAt([...near, ...others, home(50, 19, { deposit: 2000, built: null })], "단독다가구", 19);
  assert.deepEqual([n, rent?.mid, rent?.from, rent?.to, rent?.built], [10, 45.5, 43, 48, 2005]);
});

test("줄자에 늘 다는 동네는 차례대로 보아 같은 크기의 계약이 50건 이상인 앞의 다섯 곳이다", () => {
  const rows = [90, 49, 50, 80, 70, 60, 300].map((n, i): RentRow => ({ name: `${i}동`, n, rent: null }));
  assert.deepEqual(flagDongs(rows, ["3동", "1동", "0동", "2동", "없는동", "4동", "5동", "6동"]), ["3동", "0동", "2동", "4동", "5동"]);
});

test("월세의 근거는 넓이의 폭, 동네, 집 종류, 건수, 절반이 드는 구간, 지은 해를 말하고, 적으면 몇 건인지만 말한다", () => {
  const plain = (text: string) => text.replaceAll("\u2060", "").replaceAll("\u00a0", " "), rent = { mid: 55.55, from: 45.4, to: 65.1, built: 2011 };
  assert.equal(plain(rentLine("단독다가구", 19, { name: "봉천동", n: 449, rent })), "넓이가 17~21㎡인 봉천동 단독, 다가구 계약 449건의 가운데 값이에요. 절반은 45만~65만 원이에요. 2011년쯤 지은 집이 가운데예요.");
  assert.match(plain(rentLine("오피스텔", 12.8, { name: "봉천동", n: 12, rent: { ...rent, built: null } })), /^넓이가 10\.8~14\.8㎡인 .*원이에요\.$/);
  assert.equal(plain(rentLine("단독다가구", 10, { name: "봉천동", n: 8, rent: null })), "넓이가 8~12㎡인 봉천동 단독, 다가구 계약이 8건이에요. 10건보다 적으면 월세를 말하지 않아요.");
});

test("가장 넓은 동네는 30건이 넘는 곳에서 먼저 고르고, 없으면 10건이 넘는 곳에서 고른다", () => {
  const rows = [row("봉천동", 163, 18), row("면목동", 40, 28), row("화곡동", 30, 22), row("응암동", 12, 31), row("증산동", 3, null)];
  assert.equal(widest(rows, "봉천동")?.name, "면목동");
  assert.equal(widest(rows, "면목동")?.name, "화곡동");
  assert.equal(widest(rows.filter((r) => r.n < 30), "봉천동")?.name, "응암동");
  assert.equal(widest([row("봉천동", 163, 18), row("증산동", 3, null)], "봉천동"), undefined);
});

test("더 넓다는 말과 더 오래됐다는 말을 함께 한다", () => {
  const here = row("봉천동", 163, 18, 2007);
  assert.equal(sizeLine(here, row("면목동", 40, 28, 1994)), "같은 돈인데 면목동 방이 3.1평 더 넓고 13년 더 오래됐어요.");
  assert.equal(sizeLine(here, row("가산동", 20, 16.5, 2015)), "같은 돈인데 가산동 방이 0.4평 더 좁고 8년 더 새 건물이에요.");
  assert.equal(sizeLine(here, row("신림동", 20, 18, 2007)), "같은 돈인데 신림동 방이 크기가 같고 지은 해도 같아요.");
  assert.equal(sizeLine(here, row("신림동", 20, 18.3, null)), "같은 돈인데 신림동 방이 0.1평 더 넓어요.");
  assert.equal(sizeLine(here, row("면목동", 40, 28, 1994), true), "같은 돈인데 면목동 방이 봉천동 방보다 3.1평 더 넓고 13년 더 오래됐어요.");
  assert.equal(sizeLine(row("증산동", 3, null), row("면목동", 40, 28)), "증산동은 이 돈으로 신고된 계약이 3건이라 재지 않았어요. 면목동은 40건이에요.");
  assert.equal(sizeLine(row("봉천동", 9, null), row("증산동", 0, null)), "두 동네 모두 이 돈으로 신고된 계약이 적어요. 월세나 집 종류를 바꿔 보세요.");
  assert.equal(sizeLine(here, row("증산동", 0, null)), "증산동은 이 돈으로 신고된 계약이 0건이라 재지 않았어요. 봉천동은 163건이에요.");
});

test("보낸 주소를 열면 같은 숫자가 나오고, 모르는 꼴이면 읽지 않는다", () => {
  const shared = { here: "봉천동", there: "면목동", house: "단독다가구" as House, deposit: 1000, rent: 47.5 };
  assert.deepEqual(readShared(shareHash(shared)), shared);
  for (const bad of ["", "#paper", "#봉천동", "#%E0%A4%A", "#봉천동,아파트,1000,50,면목동", "#봉천동,오피스텔,-1,50,면목동", "#봉천동,오피스텔,1000,0,면목동", "#봉천동,오피스텔,1000,abc,면목동"]) assert.equal(readShared(bad), null, bad);
});

test("잰 넓이는 동네와 돈과 함께 주소로 돌아오고, 크게 틀릴 수 있다는 표시도 따라온다", () => {
  const carried = { here: "봉천동", there: "-", house: "오피스텔" as House, deposit: 2000, rent: 65 };
  for (const mine of [{ area: 18.4, doubt: false }, { area: 18.4, doubt: true }]) assert.deepEqual(readShared(shareHash({ ...carried, mine })), { ...carried, mine });
  // 재지 않고 돌아오면 넓이만 없다
  assert.deepEqual(readShared(shareHash(carried)), carried);
});

test("주소의 넓이가 방 하나로 볼 수 없는 값이면 넓이만 버리고 동네와 돈은 남긴다", () => {
  const at = (area: string) => readShared(`#봉천동,오피스텔,2000,65,면목동,${area}`), room = { here: "봉천동", there: "면목동", house: "오피스텔", deposit: 2000, rent: 65 };
  for (const bad of ["", "0,0", "-18,0", "0.9,0", "200.1,0", "1e9,0", "Infinity,0", "abc,0"]) assert.deepEqual(at(bad), room, bad);
  for (const area of [1, 200]) assert.deepEqual(at(`${area},0`), { ...room, mine: { area, doubt: false } });
  // 표시가 잘렸거나 깨졌으면 틀릴 수 있다고 본다
  for (const cut of ["18.4", "18.4,", "18.4,x"]) assert.deepEqual(at(cut)?.mine, { area: 18.4, doubt: true }, cut);
});

test("처음 화면은 AI가 가장 많이 말한 동과 같은 돈으로 가장 넓은 동을 견주고, 구는 견줄 동네로 쓰지 않는다", () => {
  const packed = (area: number) => Array.from({ length: 30 }, () => [1000, 50, area, 0, 2000, 2] as [number, number, number, number, number, number]);
  const at = (name: string, place: Place) => ({ name, names: [name], place, entity: { slug: name, name }, answers: [] });
  const { sizes, here, there } = startSizes({
    places: [at("관악구", { scope: "gu", gu: "관악구" }) as never, at("봉천동", { scope: "dongs", gu: "관악구", dongs: ["관악구 봉천동"] }) as never, at("면목동", { scope: "dongs", gu: "중랑구", dongs: ["중랑구 면목동"] }) as never],
    book: { from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33, dongs: { "관악구 봉천동": packed(18), "관악구 신림동": packed(33), "중랑구 면목동": packed(28) } },
  });
  assert.deepEqual([sizes.length, here.name, here.room?.area, there?.name], [3, "봉천동", 18, "면목동"]);
});

test("같은 돈으로 계약된 방 중 본 방보다 넓은 방만 센다", () => {
  const ten = [12, 14, 16, 16, 18, 20, 22, 24, 26, 28].map((area) => home(50, area));
  assert.deepEqual(widerThan(ten, { ...money, area: 16 }), { n: 10, wider: 6 });
  assert.equal(widerThan(ten, { ...money, area: null }), null);
  assert.equal(widerThan(ten.slice(1), { ...money, area: 16 }), null);
});

test("AI가 구간으로 말한 월세는 가운데로, 한 금액으로 말한 월세는 그대로 잰다", () => {
  assert.equal(rentOf({ said: "30만 원대", range: { from: 30, to: 40 } }), 35);
  assert.equal(rentOf({ said: "50만~55만 원", range: { from: 50, to: 56 } }), 52.5);
  assert.equal(rentOf({ said: "61.8만 원", range: { from: 61.8, to: 62.8 } }), 61.8);
});

test("처음 화면은 AI가 월세를 말한 동을 그 돈으로 재고, 계약이 적거나 구를 말했으면 다음 말로 넘어간다", () => {
  const rows = (n: number, rent: number, area: number) => Array.from({ length: n }, () => [1000, rent, area, 0, 2000, 2] as [number, number, number, number, number, number]);
  const dong = (name: string, gu: string) => ({ name, names: [name], place: { scope: "dongs", gu, dongs: [`${gu} ${name}`] }, entity: { slug: name, name }, answers: [] }) as never;
  const site = {
    places: [dong("봉천동", "관악구"), dong("창동", "도봉구"), dong("면목동", "중랑구")],
    book: { from: "2025-10-01", to: "2025-12-31", fetchedAt: "", areaMax: 33, dongs: { "관악구 봉천동": [...rows(30, 35, 19), ...rows(30, 50, 18)], "도봉구 창동": rows(12, 35, 20), "중랑구 면목동": [...rows(30, 35, 27), ...rows(30, 50, 30)] } },
  };
  const said = (name: string, from: number, to: number) => ({ id: name, placeHref: `/n/${encodeURIComponent(name)}`, said: `${from}만 원대`, range: { from, to } }) as never;
  const first = opening(site, [said("노원구", 30, 40), said("창동", 30, 40), said("면목동", 30, 40)]);
  assert.deepEqual([first.money.rent, first.here.name, first.here.room?.area, first.there?.name, first.there?.room?.area, first.claim?.id], [35, "봉천동", 19, "면목동", 27, "면목동"]);
  const none = opening(site, [said("창동", 30, 40)]);
  assert.deepEqual([none.money.rent, none.there?.name, none.claim], [50, "면목동", null]);
});

test("침대와 책상은 한 벽에 나란히 놓을 수 있을 때만 그린다", () => {
  assert.deepEqual([fits(11.5), fits(11.6)], [false, true]);
});

test("좁은 편인지 넓은 편인지는 같은 돈 계약이 30건 이상인 동 다섯 곳부터 말한다", () => {
  const rows = [row("가동", 40, 18), row("나동", 40, 18), row("다동", 40, 19), row("라동", 40, 25), row("마동", 40, 30), row("바동", 29, 10), row("사동", 5, null)];
  assert.deepEqual(rankOf(rows, "다동"), { narrow: 3, wide: 3, of: 5 });
  assert.equal(rankOf(rows, "바동"), null);
  assert.equal(rankOf(rows.slice(1), "다동"), null);
  assert.equal(rankLine("다동", rankOf(rows, "다동")!, true), "AI가 가장 많이 말한 다동은 같은 돈이면 AI 답에 나온 동\u00a05곳 중 3번째로 방이 좁아요. 계약이 30건 이상인 곳만 셌어요.");
  assert.equal(rankLine("가동", rankOf(rows, "가동")!, false), "가동은 같은 돈이면 AI 답에 나온 동\u00a05곳 중 방이 가장 좁아요. 계약이 30건 이상인 곳만 셌어요.");
  assert.equal(rankLine("라동", rankOf(rows, "라동")!, false), "라동은 같은 돈이면 AI 답에 나온 동\u00a05곳 중 2번째로 방이 넓어요. 계약이 30건 이상인 곳만 셌어요.");
});

test("겹쳐 볼 동네는 AI가 가장 많이 말한 곳이고, 그곳을 보고 있거나 계약이 적으면 가장 넓은 곳이다", () => {
  const rows = [row("봉천동", 163, 18), row("면목동", 40, 28), row("화곡동", 35, 22)];
  assert.equal(rivalOf(rows, "화곡동", "봉천동")?.name, "봉천동");
  assert.equal(rivalOf(rows, "봉천동", "봉천동")?.name, "면목동");
  assert.equal(rivalOf([row("봉천동", 4, null), ...rows.slice(1)], "면목동", "봉천동")?.name, "화곡동");
  assert.equal(rivalOf([row("봉천동", 163, 18)], "봉천동", "봉천동"), undefined);
});

test("첫 화면에는 월세 네 칸에서 같은 돈 계약이 30건 넘는 동만 AI가 많이 말한 순서대로 12곳까지 나온다", () => {
  const at = (rents: number[], n = 30) => rents.flatMap((rent) => Array.from({ length: n }, () => [1000, rent, 20, 0, 2000, 2] as [number, number, number, number, number, number]));
  const dong = (name: string, dongs = [`관악구 ${name}`]) => ({ name, names: [name], place: { scope: "dongs", gu: "관악구", dongs }, entity: { slug: name, name }, answers: [] }) as never;
  const names = Array.from({ length: 13 }, (_, i) => `넉넉${i}동`), four = at([30, 40, 50, 60]);
  const book = { from: "", to: "", fetchedAt: "", areaMax: 33, dongs: { "관악구 세칸동": at([30, 40, 50]), "관악구 모자란동": at([30, 40, 50, 60], 29), ...Object.fromEntries(names.map((n) => [`관악구 ${n}`, four])) } };
  const shown = shownDongs({ places: [dong("세칸동"), dong("모자란동"), dong("두 동", ["관악구 넉넉0동", "관악구 넉넉1동"]), ...names.map((n) => dong(n))], book });
  assert.deepEqual(shown.map(({ name }) => name), names.slice(0, 12));
  assert.deepEqual(shown[0]!.by.map(({ n }) => n), RENTS.map((rent) => (rent % 10 === 0 && rent < 70 ? 30 : 0)));
});

test("첫 화면의 한 줄은 넓은 쪽을 말하고, 화면에 적힌 평수끼리 뺀 값과 같다", () => {
  const bong = row("봉천동", 81, 19), other = (label: string, area: number, mine = false) => ({ label, area, mine });
  assert.equal(widerLine(bong, other("면목동", 27)), "같은 돈이면 면목동 방이 2.5평 넓어요");
  assert.equal(widerLine(bong, other("화양동", 17)), "같은 돈이면 화양동 방보다 0.6평 넓어요");
  assert.equal(widerLine(bong, other("내 방", 25, true)), "내 방이 봉천동 방보다 1.9평 넓어요");
  assert.equal(widerLine(bong, other("내 방", 11, true)), "봉천동 방이 내 방보다 2.4평 넓어요");
  assert.equal(widerLine(bong, other("구로동", 19)), "봉천동 방과 구로동 방은 크기가 같아요");
  assert.equal(widerLine(row("봉천동", 3, null), other("면목동", 27)), "봉천동은 이 월세로 신고된 계약이 적어요");
  assert.equal(keep(widerLine(bong, other("내 방", 11, true))), "봉천동 방이 내 방보다 2.4평\u00a0넓어요");
});

test("평수 옆의 조건은 보증금, 월세, 집 종류, 건수, 부엌과 화장실이 들어간 넓이인지를 말한다", () => {
  assert.equal(basisLine({ ...money, rent: 35 }, row("봉천동", 81, 19)), "보증금 1,000만 원에 월세 35만 원쯤으로 신고된 봉천동 단독,\u00a0다가구 계약 81건의 가운데 크기예요. 부엌과 화장실도 들어간 넓이예요.");
  assert.match(basisLine({ ...money, rent: 70 }, row("독산동", 6, null)), /계약이 6건이에요\. 10건보다 적으면/);
});
