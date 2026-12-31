import type { Metadata } from "next";
import { ScanRoom } from "../../components/ScanRoom.tsx";
import { getSite } from "../../lib/load.ts";
import { newestTold, opening, shownDongs } from "../../lib/size.ts";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "방 찍기",
  description: "휴대폰을 들고 한 바퀴 돌면 AI가 내 방 평면도를 그리고, 서울에 신고된 계약의 방 크기와 견줘 줘요.",
};

export default async function Scan() {
  const site = await getSite();
  // 첫 화면에서 들고 온 것이 없으면 첫 화면이 처음 보여 주는 돈과 동네로 견준다
  const { money, sizes, here } = opening(site, newestTold(site.claims)), shown = new Set(shownDongs(site).map(({ name }) => name));
  return <ScanRoom money={money} dongs={sizes.filter((d) => shown.has(d.name))} first={here.name} places={site.places.map(({ name, place }) => ({ name, place }))} />;
}
