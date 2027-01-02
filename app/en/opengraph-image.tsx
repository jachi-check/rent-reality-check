import { askedTotal } from "../../lib/asked.ts";
import { LOOK_WORDS_EN, TOPICS_EN } from "../../lib/en.ts";
import { getAsked } from "../../lib/load.ts";
import { SPOTS } from "../../lib/look.ts";
import { lookImage, ogSize } from "../../lib/og.tsx";

export const alt = "A sample room with tags on the window, a ceiling corner and the floor for what AIs said to check";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const { said } = askedTotal((await getAsked()).flatMap((q) => q.weeks));
  // 그림 왼쪽의 빈 자리에 들어가게 제목을 세 줄로 나누고, 천장 이름은 창의 이름표와 붙지 않게 줄인다
  return lookImage((["sun", "mold", "size"] as const).map((id) => ({ name: id === "mold" ? "Mold, leaks" : TOPICS_EN[id], count: LOOK_WORDS_EN.count(said.find((s) => s.topic === id)!.answers), at: SPOTS[id] })), { ...LOOK_WORDS_EN, title: ["Scan a room", "and see what", "to check"], site: "Rent Reality Check" });
}
