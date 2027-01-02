import type { Metadata } from "next";
import { RoomCheck, type RoomPlace, type Start } from "../../components/RoomCheck.tsx";
import { WRITER } from "../../components/CheckMemo.tsx";
import { GenRankSource } from "../../components/GenRankSource.tsx";
import { StaleNotice } from "../../components/StaleNotice.tsx";
import { askedLine, askedTotal } from "../../lib/asked.ts";
import { gapHeadline, gapRows } from "../../lib/gap.ts";
import { Q_JACHI } from "../../lib/site-info.ts";
import { checkRoom, SAMPLE } from "../../lib/room.ts";
import { isDong, newestTold, opening, rentAt, shownDongs, START_MONEY } from "../../lib/size.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../../lib/verdict.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { addDays, ageNote, dayName, keep, monthSpan, period, shorten } from "../../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = { title: "이 방이면 동네마다 월세 얼마", description: "방 크기를 정하거나 휴대폰으로 방을 찍으면, 그 크기의 방이 서울 동네마다 월세 얼마에 계약됐는지 보여 줘요.", alternates: { canonical: "/rent" } };

export default async function Home() {
  const site = await getSite();
  const asked = askedTotal((await getAsked()).flatMap((q) => q.weeks));
  const told = newestTold(site.claims);
  const roomPlaces: RoomPlace[] = site.places
    .map((p) => {
      const href = `/n/${encodeURIComponent(p.name)}`;
      const answer = p.answers.find((a) => a.sentences.length > 0);
      return {
        name: p.name, names: p.names, href, place: p.place, entity: p.entity,
        claim: told.find((c) => c.placeHref === href) ?? null,
        sentence: answer ? { text: shorten(answer.sentences[0]!), week: answer.week, model: answer.model } : null,
        said: site.weeks.map((week) => p.answers.filter((a) => a.week === week).length),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  const { money, claim, sizes, here, there } = opening(site, told);
  // 새 주에 동의 월세를 말한 답이 없으면 동은 처음 화면과 같은 주의 말을 보여 준다
  const dongs = new Set(roomPlaces.filter((p) => isDong(p.place)).map((p) => p.href));
  const picks = told.filter((c) => c.week === (dongs.has(c.placeHref ?? "") ? claim?.week ?? told[0]!.week : told[0]!.week));
  const nearHere = wolse(contractsFor(site.book, site.places.find((p) => p.name === here.name)!.place));
  const start: Start = { money, claim, here: here.name, there: claim && there ? there.name : null, sizes, area: SAMPLE.area, rents: site.places.map((p) => ({ name: p.name, ...rentAt(contractsFor(site.book, p.place), START_MONEY.house, SAMPLE.area) })), hist: histogram(nearHere.map(convertedRent)), check: checkRoom(nearHere, { place: here.name, ...money, area: null }) };
  const gaps = gapRows(site.claims);

  // 측정이 늦어 날짜가 지났으면 말하지 않는다
  const nextWeek = addDays(site.week, 7);
  const next = Date.parse(nextWeek) + 86_400_000 > Date.now() ? `다음 답은 ${dayName(nextWeek)}에 나와요.` : "";

  return (
    <>
      <RoomCheck places={roomPlaces} shown={shownDongs(site)} picks={picks} start={start} next={next} asked={`방 구할 때 묻는 ${askedLine(asked)}.`} weeks={site.weeks} answers={site.jachi.map((w) => w.answers.length)} areaMax={site.book.areaMax} contracted={monthSpan(site.book.from, site.book.to)}
        basis={`${period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약, 임대면적 ${site.book.areaMax}㎡ 이하, 아파트 제외. ${ageNote(site.book.to, site.week)}`}>
        {site.stale[Q_JACHI] && <StaleNotice week={site.week} reason={site.stale[Q_JACHI]} />}
      </RoomCheck>
      <section className="in section more">
        <h2>더 보기</h2>
        <ul>
          {gaps.length > 0 && <li><a href="/gap">{keep(gapHeadline(gaps).join(" "))}</a></li>}
          <li><a href={`/q/${Q_JACHI}`}>AI가 한 월세 이야기 {site.claims.length}개</a></li>
          <li><a href="/n">AI가 말한 동네 {site.places.length}곳</a></li>
        </ul>
        <GenRankSource since={site.weeks.at(-1)} week={site.week} question={Q_JACHI} />
        <p className="read maker"><b>만든 사람.</b> {WRITER}</p>
      </section>
    </>
  );
}
