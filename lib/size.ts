import { HOUSES, type Contract, type House, type Place } from "./types.ts";
import { contractsFor, convertedRent, median, MIN_CONTRACTS, wolse } from "./verdict.ts";
import type { Checked, Site } from "./view.ts";

export type Money = { house: House; deposit: number; rent: number };
/** 처음 화면의 돈. "천에 오십"은 방 구하는 사람이 흔히 쓰는 말이다. */
export const START_MONEY: Money = { house: "단독다가구", deposit: 1000, rent: 50 };

/** 맞춘 월세가 위아래로 이만큼 안쪽이면 같은 돈으로 본다(만 원). */
export const NEAR = 3;
/** 가장 넓은 동네를 고를 때는 몇 건에 휘둘리지 않게 이만큼 있는 곳을 먼저 본다. */
export const ENOUGH = 30;

/** 넓이가 위아래로 이만큼 안쪽이면 같은 크기로 본다(㎡). */
export const NEAR_AREA = 2;

/** 같은 돈으로 계약된 방의 가운데 크기(㎡)와 지은 해. 계약이 적으면 room이 null이다. */
export type Size = { n: number; room: { area: number; built: number | null } | null };
export type SizeRow = Size & { name: string };

export function sameMoney(contracts: Contract[], money: Money): Contract[] {
  const at = convertedRent(money);
  return wolse(contracts).filter((c) => c.house === money.house && Math.abs(convertedRent(c) - at) <= NEAR + 1e-9);
}

export function sizeOf(contracts: Contract[], money: Money): Size {
  const near = sameMoney(contracts, money);
  if (near.length < MIN_CONTRACTS) return { n: near.length, room: null };
  return { n: near.length, room: { area: Math.round(median(near.map((c) => c.area)) * 10) / 10, built: builtOf(near) } };
}
function builtOf(contracts: Contract[]): number | null {
  const built = contracts.flatMap((c) => c.built ?? []);
  return built.length ? Math.floor(median(built)) : null;
}

/** 같은 크기로 계약된 방의 월세와 지은 해의 가운데 값. 월세는 보증금을 1,000만 원으로 맞춘 것이고, 계약의 절반이 from과 to 사이에 든다. 계약이 적으면 rent가 null이다. */
export type Rent = { n: number; rent: { mid: number; from: number; to: number; built: number | null } | null };
export type RentRow = Rent & { name: string };
export function rentAt(contracts: Contract[], house: House, area: number): Rent {
  const near = wolse(contracts).filter((c) => c.house === house && Math.abs(c.area - area) <= NEAR_AREA + 1e-9);
  if (near.length < MIN_CONTRACTS) return { n: near.length, rent: null };
  const rents = near.map(convertedRent).sort((a, b) => a - b), half = rents.length >> 1;
  return { n: near.length, rent: { mid: median(rents), from: median(rents.slice(0, half)), to: median(rents.slice(-half)), built: builtOf(near) } };
}

/** 방 크기가 와닿게 같은 비율로 그려 넣는 가구(m). 한 변이 짧으면 둘이 겹쳐서 넣지 않는다. */
export const BED = { w: 2, h: 1.1 }, DESK = { w: 1.2, h: 0.6 };
export const fits = (area: number) => Math.sqrt(area) >= BED.w + DESK.w + 0.2;

/** 같은 돈으로 계약된 n건 중 내가 본 방보다 넓은 방의 수 */
export function widerThan(contracts: Contract[], room: Money & { area: number | null }): { n: number; wider: number } | null {
  const near = sameMoney(contracts, room);
  return room.area === null || near.length < MIN_CONTRACTS ? null : { n: near.length, wider: near.filter((c) => c.area > room.area!).length };
}

/** 같은 돈으로 방이 가장 넓은 동네 */
export function widest(rows: SizeRow[], except: string): SizeRow | undefined {
  const measured = rows.filter((r) => r.room && r.name !== except).sort((a, b) => b.room!.area - a.room!.area || b.n - a.n);
  return measured.find((r) => r.n >= ENOUGH) ?? measured[0];
}

/** 월세 화면에서 미는 월세(만 원). 보증금과 집 종류는 START_MONEY와 같다. */
export const RENTS = [30, 35, 40, 45, 50, 55, 60, 65, 70];
/** 동네 하나를 RENTS마다 잰 것 */
export type Sized = { name: string; by: Size[] };
/** 월세 화면에 그리는 동 12곳. AI가 많이 말한 곳부터 보고, 같은 돈 계약이 넉넉한 월세가 네 칸은 되는 곳만 고른다. */
export function shownDongs({ places, book }: Pick<Site, "places" | "book">): Sized[] {
  const shown: Sized[] = [];
  for (const { name, place } of places) {
    if (shown.length === 12) break;
    if (!isDong(place)) continue;
    const contracts = contractsFor(book, place), by = RENTS.map((rent) => sizeOf(contracts, { ...START_MONEY, rent }));
    if (by.filter(({ n }) => n >= ENOUGH).length >= 4) shown.push({ name, by });
  }
  return shown;
}
/** 월세 화면의 월세 줄자에 늘 다는 동네 다섯 곳. names의 차례대로 보고, 같은 크기의 계약이 50건은 되는 곳만 고른다. */
export const flagDongs = (rents: RentRow[], names: string[]) => names.filter((name) => rents.some((r) => r.name === name && r.n >= 50)).slice(0, 5);
/** 겹쳐 볼 동네. AI가 가장 많이 말한 first와 견주고, first를 보고 있거나 거기 계약이 적으면 방이 가장 넓은 동네와 견준다. */
export const rivalOf = (rows: SizeRow[], here: string, first: string): SizeRow | undefined =>
  rows.find((r) => r.name === first && r.name !== here && r.room) ?? widest(rows, here);

export type Rank = { narrow: number; wide: number; of: number };
/** 같은 돈 계약이 충분한 동네끼리 견줘 좁은 쪽과 넓은 쪽에서 몇 번째인지. 몇 곳 안 되면 말하지 않는다. */
export function rankOf(rows: SizeRow[], name: string): Rank | null {
  const areas = rows.flatMap((r) => (r.room && r.n >= ENOUGH ? { name: r.name, area: r.room.area } : []));
  const own = areas.find((r) => r.name === name);
  if (!own || areas.length < 5) return null;
  return { narrow: 1 + areas.filter((r) => r.area < own.area).length, wide: 1 + areas.filter((r) => r.area > own.area).length, of: areas.length };
}

/** 동 하나로 풀리는 곳. 구와 여러 동을 묶은 곳은 견줄 동네로 쓰지 않는다. */
export const isDong = (place: Place) => place.scope === "dongs" && place.dongs.length === 1;

/** 같은 돈으로 잰 두 동네. AI가 가장 많이 말한 동과, 같은 돈으로 방이 가장 넓은 동이다. places는 많이 말한 곳이 먼저다. */
export function startSizes({ places, book }: Pick<Site, "places" | "book">, money = START_MONEY): { sizes: SizeRow[]; here: SizeRow; there: SizeRow | undefined } {
  const sizes = places.map((p) => ({ name: p.name, ...sizeOf(contractsFor(book, p.place), money) }));
  const dongs = sizes.filter((_, i) => isDong(places[i]!.place));
  return { sizes, here: dongs[0]!, there: widest(dongs, dongs[0]!.name) };
}

/** 금액을 말한 답. 새 주가 먼저고, 같은 주에서는 구간을 말한 것이 평균을 옮긴 것보다 바로 이해돼서 앞선다. */
export const newestTold = (claims: Checked[]) =>
  claims.filter((c) => c.hist.some((n) => n > 0) && c.mark).toSorted((a, b) => b.week.localeCompare(a.week) || Number(b.verdict.kind === "band") - Number(a.verdict.kind === "band"));

export type Opening = { money: Money; claim: Checked | null; sizes: SizeRow[]; here: SizeRow; there: SizeRow | undefined };
/** 처음 화면. AI가 어느 동의 월세를 말했으면 그 돈으로, 그 동과 AI가 가장 많이 말한 동을 잰다. 계약이 적거나 새 주에 동을 말한 답이 없으면 다음 말을 본다. */
export function opening(site: Pick<Site, "places" | "book">, claims: Checked[]): Opening {
  for (const claim of claims) {
    const said = site.places.find((p) => `/n/${encodeURIComponent(p.name)}` === claim.placeHref);
    if (!said || !isDong(said.place) || !claim.range) continue;
    const money = { ...START_MONEY, rent: rentOf(claim) };
    const { sizes, here } = startSizes(site, money);
    const there = sizes.find((r) => r.name === said.name)!;
    if (there.name !== here.name && here.room && there.room && there.n >= ENOUGH) return { money, claim, sizes, here, there };
  }
  return { money: START_MONEY, claim: null, ...startSizes(site) };
}

/** AI가 말한 월세로 잴 때 쓸 금액. 구간이면 가운데, 한 금액이면 그대로. range.to는 "55만 원"까지 세려고 끝값보다 1 크고, "30만 원대"는 40 그대로다. */
export const rentOf = ({ range, said }: Pick<Checked, "range" | "said">) => Math.round((range!.from + range!.to - (said.endsWith("대") ? 0 : 1)) * 50) / 100;

/** /scan에서 잰 내 방(㎡). doubt면 크게 틀릴 수 있다고 알린 값이다. */
export type Mine = { area: number; doubt: boolean };
/** 이 밖의 넓이는 방 하나로 보지 않는다(㎡). 찍어서 나올 수 있는 값은 모두 들어간다. */
export const MINE_FROM = 1, MINE_TO = 200;

/** 친구에게 보내거나 /scan에 다녀오는 주소에 담는 것. # 뒤는 서버로 가지 않는다. */
export type Shared = Money & { here: string; there: string; mine?: Mine };
export const shareHash = ({ here, house, deposit, rent, there, mine }: Shared) => `#${encodeURIComponent([here, house, deposit, rent, there, ...(mine ? [mine.area, Number(mine.doubt)] : [])].join())}`;

export function readShared(hash: string): Shared | null {
  let parts: string[];
  try {
    parts = decodeURIComponent(hash.slice(1)).split(",");
  } catch {
    return null;
  }
  const [here, houseName, deposit, rent, there] = [parts[0], parts[1], Number(parts[2]), Number(parts[3]), parts[4]];
  const house = HOUSES.find((h) => h === houseName);
  if (!here || !there || !house || !(deposit >= 0) || !(rent > 0) || !Number.isFinite(deposit + rent)) return null;
  const area = Number(parts[5]);
  // 잰 넓이가 이상하면 넓이만 버린다. 틀릴 수 있다는 표시가 깨졌으면 틀릴 수 있다고 본다
  return { here, there, house, deposit, rent, ...(area >= MINE_FROM && area <= MINE_TO && { mine: { area, doubt: parts[6] !== "0" } }) };
}
