import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { flagWide, layFlags, RULER } from "../lib/flags.ts";
import { SAMPLE } from "../lib/room.ts";
import { flagDongs, rentAt, shownDongs } from "../lib/size.ts";
import { type ContractBook, type GenRankSnapshot, type House, HOUSES } from "../lib/types.ts";
import { contractsFor } from "../lib/verdict.ts";
import { build } from "../lib/view.ts";
import { ROOM_WORDS } from "../lib/words.ts";

const json = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8")) as unknown;
const site = build(json("data/genrank.json") as GenRankSnapshot, json("public/rent/seoul.json") as ContractBook, { weeks: {}, models: [], stale: {} });
const rentsAt = (area: number, names = site.places.map((p) => p.name), house: House = "단독다가구") => names.map((name) => ({ name, ...rentAt(contractsFor(site.book, site.places.find((p) => p.name === name)!.place), house, area) }));
const five = flagDongs(rentsAt(SAMPLE.area), shownDongs(site).map(({ name }) => name));

/** 깃발과 대의 자리. 대의 굵기는 2px이고, 깃발은 대의 바깥쪽 끝까지 덮는다 */
function stand(flags: { name: string; rent: number }[], width: number, top = 100) {
  const named = flags.map(({ name, rent }) => ({ rent, label: ROOM_WORDS.table.flag(name, Math.round(rent)) })).map((f) => ({ ...f, wide: flagWide(f.label) }));
  return layFlags(named, top).map(({ tier, side, at }, i) => { const x = (at / 100) * width, { wide, label, rent } = named[i]!; return { label, rent, tier, x, from: side === "left" ? x + 1 - wide : x - 1, to: side === "left" ? x + 1 : x - 1 + wide }; });
}
/** 깃발끼리, 깃발과 그 옆을 지나 더 높이 올라가는 남의 대 사이에서 가장 좁은 데(px). 월세가 같아 대 하나를 같이 쓰면 대의 굵기만큼 -2다 */
const gapOf = (flags: ReturnType<typeof stand>) => Math.min(Infinity, ...flags.flatMap((a) => flags.filter((b) => b !== a).flatMap((b) => [
  ...(b.tier === a.tier ? [Math.max(b.from - a.to, a.from - b.to)] : []), ...(b.tier > a.tier ? [Math.max(b.x - 1 - a.to, a.from - b.x - 1)] : []),
])));
const WIDTHS = [280, 320, 350, 390, 600, 872, 1312];

test("예시 방 크기의 월세는 저장본을 다시 센 값과 같다", () => {
  assert.equal(SAMPLE.area, 19);
  assert.deepEqual(five, ["봉천동", "신림동", "구로동", "수유동", "사당동"]);
  assert.deepEqual(rentsAt(19, five).map(({ n, rent }) => [n, Math.round(rent!.mid * 10) / 10]), [[449, 55.6], [679, 46.2], [87, 35.2], [60, 40], [196, 60]]);
});

test("어느 집 종류, 어느 크기, 어느 동네를 골라도 대는 제 월세에 서고 깃발끼리 가리지 않는다", () => {
  for (const house of HOUSES) for (let area = 8; area <= site.book.areaMax; area++) {
    const all = rentsAt(area, undefined, house);
    for (const { name } of site.places) {
      const flags = all.filter((r) => five.includes(r.name) || r.name === name).flatMap(({ name, rent }) => (rent ? [{ name, rent: rent.mid }] : []));
      for (const width of WIDTHS) {
        const stood = stand(flags, width, RULER[house]), says = `${house} ${area}㎡ ${name} ${width}px`;
        assert.ok(gapOf(stood) >= -2.001, `${says}: ${gapOf(stood)}px`);
        assert.ok(stood.every(({ rent, x }) => Math.abs(x - (Math.min(rent, RULER[house]) * width) / RULER[house]) < 1e-9), says);
        // 가장 긴 이름도 본문의 여백(20px)과 깃발 안의 여백(7px)까지만 나가서 글자가 잘리지 않는다
        assert.ok(stood.every(({ from, to }) => from > -28 && to < width + 28), `${says}: ${stood.map(({ from, to }) => [from, to])}`);
      }
    }
  }
});

test("월세가 같거나 줄자 끝에 몰리거나 한두 곳뿐이어도 깃발은 화면 안에 들고 서로 가리지 않는다", () => {
  const at = (...rents: number[]) => rents.map((rent, i) => ({ name: `${"가나다라마바"[i]}천동`, rent }));
  for (const flags of [at(46.2, 46.2), at(...Array<number>(6).fill(46.2)), at(0, 1, 2, 3, 4, 5), at(120, 97, 98, 99, 130, 100), at(40), at(3), at(99), at(35, 99, 50), at()]) for (const width of WIDTHS) {
    const stood = stand(flags, width), says = `${flags.map(({ rent }) => rent)} ${width}px`;
    assert.ok(gapOf(stood) >= -2.001, `${says}: ${gapOf(stood)}px`);
    assert.ok(stood.every(({ from, to }) => from > -16 && to < width + 16), says);
  }
});

test("예시 방에서는 싼 세 곳이 왼쪽, 비싼 두 곳이 오른쪽으로 세 층에 달린다", () => {
  const stood = layFlags(rentsAt(19, five).map(({ name, rent }) => ({ rent: rent!.mid, wide: flagWide(ROOM_WORDS.table.flag(name, Math.round(rent!.mid))) })), RULER.단독다가구);
  assert.deepEqual(stood.map(({ side, tier }, i) => `${five[i]} ${side} ${tier}`), ["봉천동 right 1", "신림동 left 2", "구로동 left 0", "수유동 left 1", "사당동 right 0"]);
});
