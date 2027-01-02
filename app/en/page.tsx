import type { Metadata } from "next";
import { AskAgentEn } from "../../components/AskAgentEn.tsx";
import { Assistant } from "../../components/Assistant.tsx";
import { LookRoom, type LookTag } from "../../components/LookRoom.tsx";
import { RoomCheckEn, type EnglishClaim, type EnglishPlace, type EnglishStart } from "../../components/RoomCheckEn.tsx";
import { ageEn, areaLineEn, CHECK_TIPS_EN, contractCount, countedByEn, coversEn, dayEn, HOUSE_EN, keepEn, LOOK_WORDS_EN, metresEn, money, namedEn, openingEn, periodEn, saidEn, short, TOPICS_EN, verdictLines, weekEn } from "../../lib/en.ts";
import { askedTotal } from "../../lib/asked.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { SPOTS, WINDOW_FACING } from "../../lib/look.ts";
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
  title: { absolute: "Rent Reality Check | Scan a room and see what to check" },
  description: "Turn around once with your phone, and AI finds the windows, doors, walls and ceiling and tags what to check. You get a floor plan too, and what rooms that size rent for in each Seoul neighborhood.",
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
  const shown = shownDongs({ places: named, book: site.book }), weeks = keepEn(periodEn(site.weeks.at(-1)!, site.week));
  const texts = site.jachi.flatMap((w) => w.answers.map((a) => a.text));
  const answers = texts.length;
  const asked = await getAsked(), told = askedTotal(asked.flatMap((q) => q.weeks));
  const month = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", month: "numeric" }));
  const tags = (Object.keys(SPOTS) as (keyof typeof SPOTS)[]).map((id): LookTag => {
    const { answers, quote } = told.said.find((s) => s.topic === id)!;
    return {
      id, name: TOPICS_EN[id], at: SPOTS[id], count: LOOK_WORDS_EN.count(answers), tip: keepEn(id === "sun" ? LOOK_WORDS_EN.sun(WINDOW_FACING, month) : id === "size" ? LOOK_WORDS_EN.size : CHECK_TIPS_EN[id]!),
      quote: id === "sun" ? <p>{keepEn(LOOK_WORDS_EN.facing(told.answers, told.facing))}</p> : quote && <blockquote lang="ko">“{quote.text}” <span lang="en">{site.models.find((m) => m.id === quote.modelId)?.name ?? quote.modelId}, in Korean, week of {weekEn(quote.week)}</span></blockquote>,
    };
  });
  const unseen = told.said.filter((s) => s.spot === "질문"), times = (of: typeof unseen) => of.reduce((n, s) => n + s.answers, 0);
  const askedSource = <p className="source"><span className="clause">Weekly AI answers, {keepEn(periodEn(asked[0]!.weeks.at(-1)!.week, asked[0]!.weeks[0]!.week))}.</span> <a href="https://www.genrank.com/ko-kr">Source: GenRank.com</a></p>;
  const total = wolse(contractsFor(site.book, { scope: "seoul" })).length;
  const covers = keepEn(coversEn(site.book));

  return (
    <div lang="en" className="en">
      <section className="hero">
        <div className="in">
          <h1>{LOOK_WORDS_EN.title[0]}<br />{LOOK_WORDS_EN.title[1]}</h1>
          <LookRoom words={LOOK_WORDS_EN.look} tags={tags} />
          {/* /en/scan에만 붙는 헤더가 있어서 Link가 아니라 문서를 새로 받는다 */}
          <div className="first-act"><a className="pick main" href="/en/scan">{LOOK_WORDS_EN.open}</a></div>
          <div className="basis"><p>{LOOK_WORDS_EN.basis(told.answers)}</p>{askedSource}</div>
        </div>
      </section>
      <section className="plain unseen">
        <div className="in section">
          <h2>Ask about what a visit won’t show</h2>
          <div>
            <p>AIs said to check something {times(told.said)} times. In {times(unseen)} of those, you can’t see it in the room.</p>
            <table className="claims mentions asked-table">
              <thead><tr><th scope="col">What to ask</th><th scope="col">AI answers</th></tr></thead>
              <tbody>
                {unseen.map((s) => (
                  <tr key={s.topic}>
                    <th scope="row"><span>{TOPICS_EN[s.topic]}</span></th>
                    <td><div><span>{s.answers}</span><div className="fit-bar" aria-hidden="true"><i style={{ width: `${(s.answers / unseen[0]!.answers) * 100}%` }} /></div></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {askedSource}
          </div>
          <AskAgentEn />
        </div>
      </section>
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
        <details className="fold"><summary>What counts as the same money or the same size</summary><p>Two contracts count as the same money when the house type is the same and the rents are within {money(NEAR)} of each other after the deposits are evened out. The size and the year built are the middle values of those contracts. Contracts don’t say what shape a room is, so the drawing gives it the shape of the room under it. That’s your room once you scan it, and a sample room until then. Rooms over {site.book.areaMax}&nbsp;m² are not in the data, so the real gap between two places can differ. On the rent tape, the same size means the same house type and a size within {NEAR_AREA}&nbsp;m², and the rent shown is the middle one with a {money(START_MONEY.deposit)} deposit. Below that, the page starts with the newest rent an AI named for one neighborhood and a {money(1000)} deposit, and compares that neighborhood with the one AIs named most. A range is measured at its middle. After you change something, it compares with the neighborhood AIs named most. When you’re looking at that one, it compares with the one that has the largest rooms of the {shown.length} you can tap, looking first at places with {ENOUGH} or more such contracts. Those {shown.length} are the neighborhoods AIs named most often that have {ENOUGH} or more such contracts at four or more of the rents on the slider.</p></details>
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
