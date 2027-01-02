import { HOUSES, type Contract, type House } from "./types.ts";
import { HIGH, sideOf } from "./model-room.ts";
import type { KeptRoom } from "./scan/kept.ts";
import { widerThan } from "./size.ts";
import { convertedRent, median, MIN_CONTRACTS, wolse } from "./verdict.ts";

/** 내가 본 방. 금액은 만 원. 브라우저 밖으로 보내지 않는다. */
export type Room = {
  place: string; house: House; deposit: number; rent: number;
  /** 들은 넓이(㎡). 모르면 null */
  area: number | null;
};
export type SavedRoom = Room & {
  id: string;
  /** 들은 관리비 */
  fee: number | null;
  /** 방 보는 날. YYYY-MM-DD */
  visit: string | null;
  /** 체크한 물어볼 것의 id */
  done: string[];
};
/** seenWeek = 마지막으로 본 측정 주, unread = 지금은 읽지 못하지만 지우지 않고 다시 적어 두는 방 */
export type Notebook = { seenWeek: string; rooms: SavedRoom[]; unread: unknown[] };

export type RoomCheck =
  | { kind: "tooFew"; n: number }
  /** converted, median은 보증금을 1,000만 원으로 맞춘 월세다. below = 내 방보다 싼 계약 수. same = 집 종류가 같은 계약만 센 것, size = 같은 돈으로 계약된 방 중 더 넓은 방 */
  | { kind: "share"; n: number; below: number; share: number; converted: number; median: number; same: { house: House; n: number; share: number; median: number } | null; size: { n: number; wider: number } | null };

export function checkRoom(contracts: Contract[], room: Room): RoomCheck {
  const paid = wolse(contracts);
  const rents = paid.map(convertedRent);
  const n = rents.length;
  if (n < MIN_CONTRACTS) return { kind: "tooFew", n };
  const converted = convertedRent(room);
  const cheaper = (all: number[]) => all.filter((r) => r < converted).length;
  const below = cheaper(rents);
  const alike = paid.filter((c) => c.house === room.house).map(convertedRent);
  const same = alike.length < MIN_CONTRACTS || alike.length === n ? null : { house: room.house, n: alike.length, share: cheaper(alike) / alike.length, median: median(alike) };
  return { kind: "share", n, below, share: below / n, converted, median: median(rents), same, size: widerThan(contracts, room) };
}

export const sameRoom = (a: Room, b: Room) => a.place === b.place && a.house === b.house && a.deposit === b.deposit && a.rent === b.rent && a.area === b.area;

/** 월세 화면에서 동네 방을 겹쳐 볼 바탕 방 */
export type BaseRoom = Pick<KeptRoom, "corners" | "holes" | "high" | "area" | "doubt"> & {
  /** 어느 방의 모양인지. 남겨 둔 방이면 그 자리고, 넓이만 알아서 네모로 그리면 null이다. */
  as: KeptRoom["as"] | "sample" | null;
  /** 침대의 머리를 댈 벽. 예시 방에만 놓는다. */
  bed?: number;
};
/** 찍은 방이 없을 때 보여 주는 방. 동네마다 계약이 많은 19㎡다. */
export const SAMPLE: BaseRoom = { as: "sample", corners: [[-1.7, 2.8], [1.7, 2.8], [1.7, 0.3], [3.3, 0.3], [3.3, -1.8], [-1.7, -1.8]], holes: [{ name: "창", wall: 0, from: 0.7, to: 2.3 }], high: HIGH, area: 19, doubt: false, bed: 1 };
/** 적거나 방금 찍은 넓이(heard)가 있으면 그 방, 없으면 지금 사는 방, 가장 나중에 본 방, 예시 방 차례로 고른다. */
export function baseRoom(heard: number | null, kept: KeptRoom[]): BaseRoom {
  if (heard === null) return kept.find((r) => r.as === "home") ?? kept.at(-1) ?? SAMPLE;
  const half = sideOf(heard) / 2;
  return kept.find((r) => r.area === heard) ?? { as: null, corners: [[-half, half], [half, half], [half, -half], [-half, -half]], holes: [], high: HIGH, area: heard, doubt: false };
}

export const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

function readRoom(raw: unknown, placeNames: ReadonlyMap<string, string>): SavedRoom | null {
  const r = (raw ?? {}) as Partial<Record<keyof SavedRoom, unknown>>;
  const place = placeNames.get(r.place as string);
  const house = HOUSES.find((h) => h === r.house);
  if (typeof r.id !== "string" || !place || !house || !isAmount(r.deposit) || !isAmount(r.rent) || r.rent === 0) return null;
  return {
    id: r.id, place, house, deposit: r.deposit, rent: r.rent,
    area: isAmount(r.area) && r.area > 0 ? r.area : null,
    fee: isAmount(r.fee) ? r.fee : null,
    visit: isDay(r.visit) ? r.visit : null,
    done: Array.isArray(r.done) ? r.done.filter((d) => typeof d === "string") : [],
  };
}

/** 저장된 글을 읽는다. 모르는 꼴인 방은 따로 둔다. placeNames는 옛 화면 이름 → 지금 화면 이름. */
export function readNotebook(text: string | null, placeNames: ReadonlyMap<string, string>): Notebook {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "null");
  } catch {
    raw = null;
  }
  const { seenWeek, rooms } = (raw ?? {}) as Partial<Record<keyof Notebook, unknown>>;
  const read = Array.isArray(rooms) ? rooms.map((raw: unknown) => ({ raw, room: readRoom(raw, placeNames) })) : [];
  return {
    seenWeek: typeof seenWeek === "string" ? seenWeek : "",
    rooms: read.flatMap(({ room }) => room ?? []),
    unread: read.flatMap(({ raw, room }) => (room ? [] : [raw])),
  };
}
export const writeNotebook = ({ seenWeek, rooms, unread }: Notebook) => JSON.stringify({ seenWeek, rooms: [...rooms, ...unread] });

export type PlaceNews = { place: string; before: number | null; now: number };

/** 적어 둔 동네를 말한 답이 지난번에 본 주와 지금 주에 몇 개인지. weeks와 saidIn의 순서는 새 주가 먼저다. */
export function newsSince(seenWeek: string, weeks: string[], rooms: Room[], saidIn: (place: string) => number[]): PlaceNews[] {
  if (!seenWeek || seenWeek >= weeks[0]!) return [];
  return [...new Set(rooms.map((r) => r.place))].map((place) => ({ place, before: saidIn(place)[weeks.indexOf(seenWeek)] ?? null, now: saidIn(place)[0] ?? 0 }));
}
