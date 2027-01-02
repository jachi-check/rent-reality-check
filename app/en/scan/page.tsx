import type { Metadata } from "next";
import { ScanRoomEn } from "../../../components/ScanRoomEn.tsx";
import { askedTotal } from "../../../lib/asked.ts";
import { CHECK_TIPS_EN, keepEn, LOOK_WORDS_EN, namedEn, openingEn, periodEn, TOPICS_EN } from "../../../lib/en.ts";
import { getAsked, getSite } from "../../../lib/load.ts";
import { seenHere } from "../../../lib/scan/checks.ts";
import { genrankQuestion, Q_JACHI } from "../../../lib/site-info.ts";
import { newestTold, shownDongs } from "../../../lib/size.ts";
import "../en.css";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: { absolute: "Scan your room | Rent Reality Check" },
  description: "Turn around once with your phone. AI finds the windows, doors, walls and ceiling, tags what to check and draws a floor plan. It also tells you when the sun comes in and how the size compares with rooms in Seoul contracts.",
  alternates: { canonical: "/en/scan" },
  openGraph: { siteName: "Rent Reality Check", locale: "en_US", type: "website" },
};

export default async function ScanEnglish() {
  const [site, asked] = await Promise.all([getSite(), getAsked()]), { answers, said } = askedTotal(asked.flatMap((q) => q.weeks));
  const checks = seenHere(said).map(({ topic, answers: n }) => ({ topic, name: TOPICS_EN[topic], count: LOOK_WORDS_EN.count(n), tip: CHECK_TIPS_EN[topic]! }));
  // 월세 줄자에서 들고 온 것이 없으면 /en이 처음 보여 주는 돈과 동네로 견준다
  const named = namedEn(site.places), { money, sizes, here } = openingEn(site, newestTold(site.claims)), shown = new Set(shownDongs({ places: named, book: site.book }).map(({ name }) => name));
  return (
    <div lang="en" className="en">
      <ScanRoomEn checks={checks} answers={answers} money={money} dongs={sizes.filter((d) => shown.has(d.name))} first={here.name} places={named.map(({ name, place }) => ({ name, place }))}
        source={<><p>The neighborhoods come from {site.jachi.reduce((n, w) => n + w.answers.length, 0)} AI answers.</p><p className="source"><span className="clause">Weekly AI answers, {keepEn(periodEn(site.weeks.at(-1)!, site.week))}.</span> <a href={genrankQuestion(Q_JACHI)}>Source: GenRank.com</a></p></>} />
    </div>
  );
}
