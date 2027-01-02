import { claimImage, ogSize, roomsImage } from "../../lib/og.tsx";
import { getSite } from "../../lib/load.ts";
import { newestTold, opening } from "../../lib/size.ts";

export const alt = "예시 방 위에 같은 돈으로 계약된 동네 방을 겹쳐 놓은 모형";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  // 예시 방과 크기가 같은 동네를 겹치면 선이 안 보여서, 월세 화면의 겹쳐 보기처럼 견줄 동네를 겹친다
  const { money, there } = opening(site, newestTold(site.claims));
  if (there?.room) return roomsImage(money, there);
  return claimImage(site.claims, { lines: ["AI가 말한 자취 동네,", "같은 돈이면 방이 얼마나 클까"], hist: [], hit: () => false });
}
