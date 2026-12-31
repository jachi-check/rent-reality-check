import type { Metadata } from "next";
import { ScanRoomEn } from "../../../components/ScanRoomEn.tsx";
import { namedEn, openingEn } from "../../../lib/en.ts";
import { getSite } from "../../../lib/load.ts";
import { newestTold, shownDongs } from "../../../lib/size.ts";
import "../en.css";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: { absolute: "Scan your room | Rent Reality Check" },
  description: "Turn around once with your phone. AI draws a floor plan of your room, and you can compare its size with rooms in Seoul contracts.",
  alternates: { canonical: "/en/scan" },
  openGraph: { siteName: "Rent Reality Check", locale: "en_US", type: "website" },
};

export default async function ScanEnglish() {
  const site = await getSite();
  // 첫 화면에서 들고 온 것이 없으면 영어 첫 화면이 처음 보여 주는 돈과 동네로 견준다
  const named = namedEn(site.places), { money, sizes, here } = openingEn(site, newestTold(site.claims)), shown = new Set(shownDongs({ places: named, book: site.book }).map(({ name }) => name));
  return (
    <div lang="en" className="en">
      <ScanRoomEn money={money} dongs={sizes.filter((d) => shown.has(d.name))} first={here.name} places={named.map(({ name, place }) => ({ name, place }))} />
    </div>
  );
}
