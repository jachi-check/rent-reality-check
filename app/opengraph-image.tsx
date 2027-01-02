import { askedTotal } from "../lib/asked.ts";
import { getAsked } from "../lib/load.ts";
import { SPOTS } from "../lib/look.ts";
import { lookImage, ogSize } from "../lib/og.tsx";
import { LOOK_WORDS } from "../lib/words.ts";

export const alt = "자취방의 창과 천장 구석과 바닥에 AI가 확인하라고 한 것이 이름표로 붙은 그림";
export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const { said } = askedTotal((await getAsked()).flatMap((q) => q.weeks));
  return lookImage((["sun", "mold", "size"] as const).map((id) => { const { name, answers } = said.find((s) => s.topic === id)!; return { name, count: LOOK_WORDS.count(answers), at: SPOTS[id] }; }));
}
