import type { Metadata } from "next";
import { Assistant } from "../../components/Assistant.tsx";
import { RoomCheckEn, type EnglishClaim, type EnglishPlace, type EnglishStart } from "../../components/RoomCheckEn.tsx";
import { ageEn, areaLineEn, contractCount, countedByEn, coversEn, dayEn, HOUSE_EN, metresEn, money, namedEn, openingEn, periodEn, saidEn, short, verdictLines } from "../../lib/en.ts";
import { askedTotal } from "../../lib/asked.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { CEILING } from "../../lib/scan/pose.ts";
import { YOUTH_LOAN_CHECKED, YOUTH_LOAN_SOURCE } from "../../lib/loan-facts.ts";
import { checkRoom, SAMPLE } from "../../lib/room.ts";
import { genrankQuestion, Q_JACHI } from "../../lib/site-info.ts";
import { ENOUGH, isDong, NEAR, NEAR_AREA, newestTold, rentAt, rentOf, shownDongs, START_MONEY } from "../../lib/size.ts";
import { HOUSES } from "../../lib/types.ts";
import { CONVERSION_RATES, contractsFor, convertedRent, histogram, MIN_CONTRACTS, wolse } from "../../lib/verdict.ts";
import manifest from "../../public/agent-manifest.json";
import "./en.css";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: { absolute: "Rent Reality Check | What a room your size rents for in Seoul" },
  description: "Pick a room size or scan your room with your phone, and see what rooms that size rent for in each Seoul neighborhood. The neighborhoods come from AI answers and the rents from reported contracts.",
  alternates: { canonical: "/en" },
  openGraph: { siteName: "Rent Reality Check", locale: "en_US", type: "website" },
};

/** agent-manifest.json의 sample_queries와 같은 순서 */
const QUESTIONS = ["Compare rooms at ₩500,000 a month", "Check a room in Bongcheon", "Rents AIs named for Nowon-gu", "An AI said ₩500,000 for Mangwon", "Raise the deposit to ₩50,000,000"];

export default async function English() {
  const site = await getSite();
  const source = genrankQuestion(Q_JACHI);
  const named = namedEn(site.places);
  const measured = newestTold(site.claims);
  const claims = measured.flatMap((c): EnglishClaim[] => {
    const page = named.find((p) => p.href === c.placeHref);
    // 서울 전체를 말한 답은 동네 화면이 없다
    const place = c.placeName === "서울" ? "Seoul" : page?.name;
    if (!place) return [];
    const button = saidEn(c, short).replace("under ", "");
    const [result, detail] = verdictLines(place, c.verdict);
    return [{ id: c.id, place, rent: page && isDong(page.place) && c.range ? rentOf(c) : null, said: saidEn(c), button, result, counted: countedByEn(c.verdict), detail, quote: c.quote, model: c.model, week: c.week, hist: c.hist, mark: { ...c.mark!, label: `AI: ${button}` } }];
  });
  const places: EnglishPlace[] = named
    .map(({ name, place, answers }) => ({ name, place, said: answers.length, claim: claims.find((c) => c.place === name) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const { money: paid, claim, sizes, here, there } = openingEn(site, measured);
  // 새 주에 동의 월세를 말한 답이 없으면 동은 처음 화면과 같은 주의 말을 보여 준다
  const picks = claims.filter((c) => c.week === (c.rent === null ? claims[0]!.week : claim?.week ?? claims[0]!.week));
  const nearHere = wolse(contractsFor(site.book, places.find((p) => p.name === here.name)!.place));
  const start: EnglishStart = {
    money: paid, claim: claims.find((c) => c.id === claim?.id) ?? null, here: here.name, there: claim && there ? there.name : null,
    sizes, area: SAMPLE.area, rents: places.map((p) => ({ name: p.name, ...rentAt(contractsFor(site.book, p.place), START_MONEY.house, SAMPLE.area) })), hist: histogram(nearHere.map(convertedRent)), check: checkRoom(nearHere, { place: here.name, ...paid, area: null }),
  };
  const shown = shownDongs({ places: named, book: site.book }), weeks = periodEn(site.weeks.at(-1)!, site.week);
  const texts = site.jachi.flatMap((w) => w.answers.map((a) => a.text));
  const answers = texts.length;
  const told = askedTotal((await getAsked()).flatMap((q) => q.weeks));
  const total = wolse(contractsFor(site.book, { scope: "seoul" })).length;
  const covers = coversEn(site.book).replace(" m²", "\u00a0m²");

  return (
    <div lang="en" className="en">
      <RoomCheckEn places={places} shown={shown} picks={picks} week={site.week} weeks={weeks} source={source} start={start} answers={answers} areaMax={site.book.areaMax}
        asked={`${told.how === 0 ? "None" : told.how} of ${told.answers} AI answers about finding a room said how to measure one.`}
        collected={`${answers} AI answers over ${site.weeks.length} weeks, ${weeks}. ${areaLineEn(texts, site.claims)}`}
        covers={`${covers}. ${ageEn(site.book.to, site.week).replace("that AI answer", "the newest AI answers")}`.trim()}>
        <section className="in section" id="assistant">
          <h2>Ask the assistant</h2>
          <p className="read">It runs the checks on this page for you and explains the result. It needs your own AI provider key. The checks above and below work without one.</p>
          <Assistant questions={QUESTIONS.map((label, i) => ({ label, text: manifest.networks[0]!.sample_queries[i]! }))} />
          <p className="read note">Your key stays in this browser and goes only to the AI provider you choose. This site never receives it. Your messages go to that provider too. When the assistant runs a check, the place and the amounts come to this site as an ordinary page request.</p>
        </section>
      </RoomCheckEn>
      <div className="in">
      <section className="section read" id="counts">
        <h2>How it counts</h2>
        <details className="fold"><summary>Which contracts are counted</summary><p>{covers}. That is {contractCount(total)}, from <a href="https://data.seoul.go.kr/dataList/OA-21276/S/1/datasetView.do">Seoul Open Data Plaza</a>. A place with fewer than {MIN_CONTRACTS} contracts gets no share and no size.</p></details>
        <details className="fold"><summary>What counts as the same money or the same size</summary><p>Two contracts count as the same money when the house type is the same and the rents are within {money(NEAR)} of each other after the deposits are evened out. The size and the year built are the middle values of those contracts. Contracts don’t say what shape a room is, so the drawing at the top gives it the shape of the room under it. That’s your room once you scan it, and a sample room until then. Rooms over {site.book.areaMax}&nbsp;m² are not in the data, so the real gap between two places can differ. At the top, the same size means the same house type and a size within {NEAR_AREA}&nbsp;m², and the rent shown is the middle one with a {money(START_MONEY.deposit)} deposit. Further down, the page starts with the newest rent an AI named for one neighborhood and a {money(1000)} deposit, and compares that neighborhood with the one AIs named most. A range is measured at its middle. After you change something, it compares with the neighborhood AIs named most. When you’re looking at that one, it compares with the one that has the largest rooms of the {shown.length} at the top, looking first at places with {ENOUGH} or more such contracts. Those {shown.length} are the neighborhoods AIs named most often that have {ENOUGH} or more such contracts at four or more of the rents on the slider.</p></details>
        <details className="fold"><summary>How a scan gets the room size</summary><p>The size of the room you’re in comes from a floor plan. As you turn around, an AI model on your phone finds the lines where the walls meet the ceiling and the floor, and the phone’s motion sensor gives their direction. The ceiling is counted as {metresEn(CEILING)} high until you change it. It’s a rough figure, so use a tape measure before you buy furniture.</p></details>
        <details className="fold"><summary>How deposits are evened out</summary><p>A bigger deposit lowers the rent, so rents are compared after moving every deposit to ₩10,000,000. The rates are the <a href="https://www.reb.or.kr/r-one/">Korea Real Estate Board</a> conversion rates for Seoul: {HOUSES.map((h) => `${HOUSE_EN[h].toLowerCase()} ${(CONVERSION_RATES[h] * 100).toFixed(2)}%`).join(", ")} a year. Multi-family house is {"단독\u2060·\u2060다가구"} in the source, and villa is {"연립\u2060·\u2060다세대"}. When an AI names a range without a deposit, the rents are compared as they were reported.</p></details>
        <details className="fold"><summary>Where the AI answers come from</summary><p>AI answers come from <a href={source}>GenRank.com</a>, which asks several AIs the same question every week, in Korean: good neighborhoods for a first job and a first place. A name inside a neighborhood, like Nakseongdae in Bongcheon, counts as that neighborhood, and an answer that only gives a station name can be missed. This page has {site.weeks.length} weeks of answers, up to {dayEn(site.week)}. {process.env.GENRANK_API_KEY ? "It checks once an hour whether a new week is ready and adds it." : "They are a saved copy from the GenRank.com API, and a new week is added after it comes out."} The same AI can name another amount the week after.</p></details>
        <details className="fold"><summary>What the contracts leave out</summary><p>Only deposits above ₩60,000,000 or rents above ₩300,000 must be reported, so cheap rooms can be under-counted. Maintenance fees are not included.</p></details>
        <details className="fold"><summary>Loan rates</summary><p>The loan rates are for the <a href={YOUTH_LOAN_SOURCE}>youth Beotimmok loan</a> of the National Housing and Urban Fund, checked on {dayEn(YOUTH_LOAN_CHECKED)}.</p></details>
        <p>The rest of the site is in Korean, with a page for each neighborhood: <a href="/" lang="ko">자취 검산표</a>.</p>
      </section>
      </div>
    </div>
  );
}
