import { money, openingEn, ROOM_WORDS_EN, SCAN_WORDS_EN } from "../../lib/en.ts";
import { getSite } from "../../lib/load.ts";
import { ogImage, ogSize, roomsImage } from "../../lib/og.tsx";
import { newestTold } from "../../lib/size.ts";

export const alt = "A model of a sample room with the outline of a Seoul room laid on top";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  const { money: paid, here } = openingEn(site, newestTold(site.claims));
  if (!here.room) return ogImage({ lines: ROOM_WORDS_EN.title, hist: [], hit: () => false });
  return roomsImage(paid, here, {
    site: "Rent Reality Check", title: ROOM_WORDS_EN.title, sample: SCAN_WORDS_EN.example.mine,
    name: ROOM_WORDS_EN.name, size: ROOM_WORDS_EN.size, paid: ({ deposit, rent }) => [`${money(rent)} a month,`, `${money(deposit)} deposit`],
    letters: { title: 72, badge: 36, name: 31, size: 95, gap: 40 },
  });
}
