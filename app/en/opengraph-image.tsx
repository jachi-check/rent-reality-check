import { money, openingEn, ROOM_WORDS_EN } from "../../lib/en.ts";
import { getSite } from "../../lib/load.ts";
import { ogImage, ogSize, roomsImage } from "../../lib/og.tsx";
import { newestTold } from "../../lib/size.ts";

export const alt = "A model of a room in one Seoul neighborhood, with the outline of a room in another that rents for the same money";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const site = await getSite();
  const { money: paid, here, there } = openingEn(site, newestTold(site.claims));
  if (!here.room || !there) return ogImage({ lines: ROOM_WORDS_EN.title, hist: [], hit: () => false });
  return roomsImage(paid, here, there, {
    site: "Rent Reality Check", title: ROOM_WORDS_EN.title,
    name: ROOM_WORDS_EN.name, size: ROOM_WORDS_EN.size, paid: ({ deposit, rent }) => [`${money(rent)} a month,`, `${money(deposit)} deposit`],
    letters: { title: 66, badge: 28, name: 31, size: 76, gap: 40 },
  });
}
