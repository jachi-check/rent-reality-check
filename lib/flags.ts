import { emsOf } from "./model-room.ts";
import type { House } from "./types.ts";

/** 월세 줄자의 끝(만 원). 집 종류마다 월세가 드는 범위가 다르다. */
export const RULER: Record<House, number> = { 단독다가구: 100, 연립다세대: 150, 오피스텔: 200 };
/** 가장 좁은 화면(320px)에서 줄자의 길이와, 깃발이 줄자 밖의 여백으로 나가도 되는 길이(px) */
const NARROW = 280, SPARE = 16;

/** 깃발(14px 글자)의 폭(px) */
export const flagWide = (label: string) => emsOf(label) * 14 + 14;
/** tier는 아래에서 센 층이고, at은 대를 세울 자리다(줄자 길이의 %). */
export type Flag = { tier: number; side: "left" | "right"; at: number };

/** 끝이 top인 월세 줄자에 세울 깃발의 자리. 대는 늘 제 월세에 선다. 싼 쪽은 왼쪽으로, 비싼 쪽은 오른쪽으로 달고 바깥부터 한 층씩 올려서, 높이 단 깃발의 대가 낮은 깃발을 지나가지 않는다. */
export function layFlags(flags: { rent: number; wide: number }[], top: number): Flag[] {
  const order = flags.map((_, i) => i).sort((a, b) => flags[a]!.rent - flags[b]!.rent), at = flags.map(({ rent }) => (Math.min(rent, top) / top) * 100);
  /** 싼 곳부터 lefts곳을 왼쪽으로 달 때 좁은 화면에서 밖으로 나가는 길이(px) */
  const over = (lefts: number) => order.reduce((sum, i, k) => sum + Math.max(0, flags[i]!.wide - SPARE - ((k < lefts ? at[i]! : 100 - at[i]!) / 100) * NARROW), 0);
  // 반씩 나누되, 줄자 끝에 몰려서 깃발이 밖으로 나가면 안쪽으로 더 단다
  const half = Math.ceil(order.length / 2), lefts = [...order.keys(), order.length].sort((a, b) => over(a) - over(b) || Math.abs(a - half) - Math.abs(b - half))[0]!;
  return flags.map((_, i) => {
    const k = order.indexOf(i);
    return k < lefts ? { tier: k, side: "left", at: at[i]! } : { tier: order.length - 1 - k, side: "right", at: at[i]! };
  });
}
