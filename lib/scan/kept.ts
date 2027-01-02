import { isAmount, isDay } from "../room.ts";
import { MINE_FROM, MINE_TO } from "../size.ts";
import type { Hole, Point } from "./outline.ts";

/** 찍어서 남겨 둔 방. 브라우저 밖으로 보내지 않는다. */
export type KeptRoom = {
  id: string;
  /** home은 지금 사는 방(하나뿐), 숫자는 본 방의 차례 */
  as: "home" | number;
  /** 찍은 날. YYYY-MM-DD */
  day: string;
  /** 단위는 m와 ㎡다. */
  corners: Point[]; holes: Hole[]; high: number; area: number;
  /** 크게 틀릴 수 있다고 알린 방인지 */
  doubt: boolean;
  /** 창이 보는 쪽(진짜 북쪽에서 시계 방향으로 잰 도). 모르면 null */
  facing: number | null;
  /** 그 방에서 확인한 것(asked.ts의 Topic) */
  checked: string[];
  /** 만 원. 안 적었으면 null */
  deposit: number | null; rent: number | null;
};

const isNumber = (v: unknown): v is number => Number.isFinite(v);
const isPoint = (v: unknown): v is Point => Array.isArray(v) && v.length === 2 && v.every(isNumber);
function readRoom(raw: unknown): KeptRoom | null {
  const { id, as, day, corners, holes, high, area, doubt, facing, checked, deposit, rent } = (raw ?? {}) as Partial<Record<keyof KeptRoom, unknown>>;
  if (typeof id !== "string" || !(as === "home" || (Number.isInteger(as) && Number(as) > 0)) || !isDay(day)) return null;
  // 그려 낼 수 있는 방 가운데 가장 많이 꺾인 방의 모서리가 14개다
  if (!Array.isArray(corners) || corners.length < 4 || corners.length > 14 || !corners.every(isPoint)) return null;
  const isHole = (v: Partial<Record<keyof Hole, unknown>> | null): v is Hole => (v?.name === "창" || v?.name === "문") && Number.isInteger(v.wall) && corners[v.wall as number] !== undefined && isNumber(v.from) && isNumber(v.to);
  if (!Array.isArray(holes) || !holes.every(isHole) || !isNumber(high) || high <= 0 || !isNumber(area) || area < MINE_FROM || area > MINE_TO) return null;
  return { id, as: as as KeptRoom["as"], day, corners, holes, high, area, doubt: doubt !== false, facing: isNumber(facing) && facing >= 0 && facing < 360 ? facing : null, checked: Array.isArray(checked) ? checked.filter((t) => typeof t === "string") : [], deposit: isAmount(deposit) ? deposit : null, rent: isAmount(rent) ? rent : null };
}
/** 저장된 글을 읽는다. 깨진 방만 버린다. */
export function readKept(text: string | null): KeptRoom[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? "null");
  } catch {
    raw = null;
  }
  return Array.isArray(raw) ? raw.flatMap((room: unknown) => readRoom(room) ?? []) : [];
}
export const writeKept = (rooms: KeptRoom[]) => JSON.stringify(rooms);

const turnOf = ({ as }: Pick<KeptRoom, "as">) => (as === "home" ? 0 : as);
/** 방을 남긴다. 자리(as)를 안 주면 다음 차례의 본 방이고, 이미 찬 자리면 바꿔 넣는다. */
export const keepRoom = (rooms: KeptRoom[], room: Omit<KeptRoom, "as">, as: KeptRoom["as"] = 1 + Math.max(0, ...rooms.map(turnOf))): KeptRoom[] =>
  [...rooms.filter((r) => r.as !== as), { ...room, as }].sort((a, b) => turnOf(a) - turnOf(b));
/** 보러 간 방만. 지금 사는 방은 세지 않는다. */
export const seenRooms = <R extends Pick<KeptRoom, "as">>(rooms: R[]) => rooms.filter(({ as }) => as !== "home");
export const dropRoom = (rooms: KeptRoom[], id: string) => rooms.filter((r) => r.id !== id);

const contains = (corners: Point[], x: number, y: number) => corners.reduce((inside, [ax, ay], i) => { const [bx, by] = corners[(i + 1) % corners.length]!; return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !inside : inside; }, false);
/** 남겨 둔 방을 내 방 위에 놓은 모서리. 찍을 때마다 방이 향한 쪽이 달라서, 네 방향으로 돌려 보고 가운데를 맞췄을 때 가장 많이 겹치는 쪽으로 놓는다. */
export function layOver(mine: Point[], kept: Point[]): Point[] {
  const span = (corners: Point[], k: 0 | 1) => { const list = corners.map((p) => p[k]), low = Math.min(...list), wide = Math.max(...list) - low; return { low, wide, middle: low + wide / 2 }; };
  const [mx, my, kx, ky] = [span(mine, 0), span(mine, 1), span(kept, 0), span(kept, 1)], N = 60, steps = Array.from({ length: N }, (_, i) => (i + 0.5) / N);
  // 겹친 넓이는 내 방을 60×60칸으로 나눠 두 방에 다 드는 칸을 세어 견준다
  const spots = steps.flatMap((i) => steps.map((j): Point => [mx.low + mx.wide * i, my.low + my.wide * j])).filter(([x, y]) => contains(mine, x, y));
  const turned = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([cos, sin]) => kept.map(([x, y]): Point => { const [u, v] = [x - kx.middle, y - ky.middle]; return [mx.middle + u * cos! + v * sin!, my.middle + v * cos! - u * sin!]; }));
  const shared = (corners: Point[]) => spots.filter(([x, y]) => contains(corners, x, y)).length;
  return turned.reduce((a, b) => (shared(b) > shared(a) ? b : a));
}
