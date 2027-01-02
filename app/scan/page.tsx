import type { Metadata } from "next";
import { GenRankSource } from "../../components/GenRankSource.tsx";
import { ScanRoom } from "../../components/ScanRoom.tsx";
import { askedTotal } from "../../lib/asked.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { seenHere } from "../../lib/scan/checks.ts";
import { Q_JACHI } from "../../lib/site-info.ts";
import { newestTold, opening, shownDongs } from "../../lib/size.ts";
import { CHECK_TIPS, keep, LOOK_WORDS } from "../../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "방 찍기",
  description: "휴대폰을 들고 한 바퀴 돌면 AI가 창, 문, 벽, 천장을 찾아 확인할 것을 붙이고 평면도를 그려요. 창에 해 드는 시각과 같은 돈으로 구하는 동네 방의 크기도 알려 줘요.",
};

export default async function Scan() {
  const [site, asked] = await Promise.all([getSite(), getAsked()]), { answers, said } = askedTotal(asked.flatMap((q) => q.weeks));
  const checks = seenHere(said).map(({ topic, name, answers: n }) => ({ topic, name, count: LOOK_WORDS.count(n), tip: CHECK_TIPS[topic]! }));
  // 월세 화면에서 들고 온 것이 없으면 월세 화면이 처음 보여 주는 돈과 동네로 견준다
  const { money, sizes, here } = opening(site, newestTold(site.claims)), shown = new Set(shownDongs(site).map(({ name }) => name));
  return <ScanRoom checks={checks} answers={answers} money={money} dongs={sizes.filter((d) => shown.has(d.name))} first={here.name} places={site.places.map(({ name, place }) => ({ name, place }))}
    source={<><p>{keep(`견줄 동네는 AI 답 ${site.jachi.reduce((n, { answers }) => n + answers.length, 0)}개가 추천한 곳이에요.`)}</p><GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} /></>} />;
}
