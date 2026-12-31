import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DONGS } from "../data/places.ts";
import { checkRoomFor, compareAiRent, compareRoomSize, depositTradeoff } from "../lib/agent.ts";
import { leadEn, metresEn, openingEn, sizeLineEn } from "../lib/en.ts";
import { CEILING } from "../lib/scan/pose.ts";
import { resolvePlace } from "../lib/places.ts";
import { englishPlace, englishWord, placeFrom } from "../lib/romanize.ts";
import { newestTold, opening, startSizes, type SizeRow } from "../lib/size.ts";
import { build } from "../lib/view.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const site = build(read("data/genrank.json"), read("public/rent/seoul.json"), { weeks: {}, models: [], stale: {} });
const q = (values: Record<string, string>) => new URLSearchParams(values);
const room = { place: "Bongcheon-dong", house_type: "detached_or_multi_family", deposit_krw: "20000000", monthly_rent_krw: "680000" };
const said = (a: { ok: boolean; reason?: unknown; summary?: unknown }) => String(a.ok ? a.summary : a.reason);

test("한국어 첫 화면과 같은 비율을 영어로 말하고 자료의 기간과 한계를 붙인다", () => {
  const a = checkRoomFor(site, q(room));
  assert.equal(said(a), "67.8% of 1,439 reported contracts in Bongcheon-dong, Gwanak-gu are cheaper than this room.");
  assert.match(JSON.stringify(a), /August 29 to November 28, 2026.*33 m² or less, apartments not included/);
});

test("계약이 10건이 안 되거나 모르는 동네면 비율을 말하지 않는다", () => {
  for (const place of ["Samcheong-dong", "Atlantis", "Busan", "Sinsa-dong", ""]) assert.doesNotMatch(JSON.stringify(checkRoomFor(site, q({ ...room, place }))), /\d%/, place);
  assert.match(said(checkRoomFor(site, q({ ...room, place: "Sinsa-dong" }))), /Sinsa-dong, Gangnam-gu or Sinsa-dong, Eunpyeong-gu/);
});

test("만 원 단위로 적은 금액이나 모르는 집 종류는 되묻는다", () => {
  assert.match(said(checkRoomFor(site, q({ ...room, monthly_rent_krw: "68" }))), /68 there means 680000/);
  assert.match(said(checkRoomFor(site, q({ ...room, house_type: "castle" }))), /must be one of/);
});

test("AI가 말한 월세를 모아 둔 답이나 방문자가 들은 금액으로 견준다", () => {
  const told = JSON.stringify(compareAiRent(site, q({ place: "Suyu-dong" })));
  assert.match(told, /₩300,000 to under ₩400,000/);
  assert.match(told, /fall in that range/);
  assert.match(said(compareAiRent(site, q({ place: "Hyehwa-dong" }))), /none named a rent for Hyehwa-dong/);
  assert.match(said(compareAiRent(site, q({ place: "Hyehwa-dong", ai_rent_krw: "500000" }))), /% of \d+ reported contracts in Hyehwa-dong, Jongno-gu are at or below that amount/);
});

test("보증금을 올리면 줄어드는 월세와 늘어나는 이자를 함께 말한다", () => {
  const deal = { house_type: "detached_or_multi_family", deposit_krw: "10000000", monthly_rent_krw: "700000", new_deposit_krw: "50000000", yearly_income: "up_to_40m" };
  // 4,000만 원 x 6.66% / 12 = 22.2만 원 줄고, 4,000만 원 x 2.5% / 12 = 8.3만 원 늘어난다
  assert.match(said(depositTradeoff(q(deal))), /about ₩561,000, ₩139,000 less than now.*from ₩700,000 to about ₩478,000.*₩40,000,000 at 2.5% a year costs ₩83,000/);
  assert.match(said(depositTradeoff(q({ ...deal, new_deposit_krw: "60000000" }))), /would not cover/);
});

const pair = { place: "Bongcheon-dong", other_place: "Hwagok-dong", house_type: "detached_or_multi_family", deposit_krw: "10000000", monthly_rent_krw: "500000" };

test("같은 돈으로 두 동네의 방 크기를 견주면 한국어 첫 화면과 같은 크기가 나온다", () => {
  const a = compareRoomSize(site, q(pair)) as { ok: boolean; rooms: { contracts: number; middle_size: string; middle_year_built: number }[] };
  assert.equal(said(a), "For the same money, the Hwagok-dong, Gangseo-gu room is 7.4 m² (80 sq ft) larger and 11 years older.");
  const { here, there } = startSizes(site);
  assert.deepEqual(a.rooms.map((r) => [r.contracts, r.middle_size, r.middle_year_built]), [[here.n, "18.6 m² (200 sq ft)", here.room!.built], [there!.n, "26 m² (280 sq ft)", there!.room!.built]]);
  assert.match(JSON.stringify(a), /August 29 to November 28, 2026.*33 m² or less, apartments not included/);
});

test("같은 돈으로 계약된 방이 10건이 안 되면 크기를 말하지 않는다", () => {
  const a = compareRoomSize(site, q({ ...pair, other_place: "Sangam-dong" }));
  assert.equal(said(a), "For this money, Sangam-dong, Mapo-gu has 2 reported contracts, so it was not measured. Bongcheon-dong, Gwanak-gu has 118.");
  assert.equal(JSON.stringify(a).match(/middle_size/g)?.length, 1);
  for (const other_place of ["Atlantis", "Busan", "Sinsa-dong", "", "봉천동"]) assert.doesNotMatch(JSON.stringify(compareRoomSize(site, q({ ...pair, other_place }))), /m²/, other_place);
  assert.match(said(compareRoomSize(site, q({ ...pair, other_place: "" }))), /^other_place must be/);
});

test("더 넓은지와 더 오래됐는지를 영어 한 문장으로 말한다", () => {
  const row = (name: string, n: number, area: number | null, built: number | null = 2000): SizeRow => ({ name, n, room: area === null ? null : { area, built } });
  const here = row("A-dong", 163, 18, 2007);
  assert.equal(sizeLineEn(here, row("B-dong", 20, 16.5, 2008)), "For the same money, the B-dong room is 1.5 m² (16 sq ft) smaller and 1 year newer.");
  assert.equal(sizeLineEn(here, row("B-dong", 20, 18, 2007)), "For the same money, the B-dong room is the same size and the same age.");
  assert.equal(sizeLineEn(here, row("B-dong", 20, 18.3, null)), "For the same money, the B-dong room is 0.3 m² (3 sq ft) larger.");
  assert.equal(sizeLineEn(row("A-dong", 9, null), row("B-dong", 0, null)), "Both places have too few reported contracts for this money. Try another rent or house type.");
});

test("영어 첫 화면은 한국어 첫 화면과 같은 돈, 같은 두 동네로 연다", () => {
  const newest = newestTold(site.claims);
  const [ko, en] = [opening(site, newest), openingEn(site, newest)];
  const inEnglish = (row: SizeRow | undefined) => row && { ...row, name: englishPlace(row.name, site.places.find((p) => p.name === row.name)!.place) };
  assert.ok(ko.claim);
  assert.deepEqual([en.money, en.claim?.id, en.here, en.there], [ko.money, ko.claim.id, inEnglish(ko.here), inEnglish(ko.there)]);
  assert.equal(openingEn(site, []).claim, null);
});

test("AI가 말한 월세로 잴 때의 안내는 월세 칸의 금액이 AI가 말한 금액이거나 그 구간의 가운데라고 한다", () => {
  assert.equal(leadEn("Myeonmok-dong, Jungnang-gu", 35, "₩300K to ₩400K"), "₩350,000 is the middle of the ₩300K to ₩400K an AI mentioned for Myeonmok.");
  assert.equal(leadEn("Sillim-dong, Gwanak-gu", 58.9, null), "₩589,000 is the rent an AI mentioned for Sillim.");
});

test("영어로 적은 동 이름을 다시 읽으면 같은 곳이다", () => {
  for (const [gu, dongs] of Object.entries(DONGS)) for (const dong of dongs.split(" ")) {
    assert.deepEqual(placeFrom(`${englishWord(dong)}, ${englishWord(gu)}`), resolvePlace(`${gu} ${dong}`));
  }
});

test("도우미 지시문이 말하는 단추 이름과 천장 높이는 화면과 같다", () => {
  const [hocon, network, screen] = ["public/rent_reality_check.hocon", "public/rent_reality_check.network.json", "components/RoomCheckEn.tsx"].map((f) => readFileSync(f, "utf8"));
  const button = `tap "${/\? "Scan again" : "([^"]+)"\}<\/a>/.exec(screen!)![1]!}"`;
  for (const text of [hocon!, network!]) {
    assert.ok(text.replaceAll('\\"', '"').includes(button), button);
    assert.ok(text.includes(`counts the ceiling as ${metresEn(CEILING)} high`));
  }
});
