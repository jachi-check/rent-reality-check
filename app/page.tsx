import type { Metadata } from "next";
import { WRITER } from "../components/CheckMemo.tsx";
import { GenRankSource } from "../components/GenRankSource.tsx";
import { AskBroker, HomeRooms } from "../components/HomeNext.tsx";
import { LookRoom, type LookTag } from "../components/LookRoom.tsx";
import { askedTotal } from "../lib/asked.ts";
import { getAsked, getSite } from "../lib/load.ts";
import { SPOTS, WINDOW_FACING } from "../lib/look.ts";
import { SAMPLE } from "../lib/room.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import { flagDongs, rentAt, shownDongs, START_MONEY } from "../lib/size.ts";
import { contractsFor } from "../lib/verdict.ts";
import { CHECK_TIPS, dayName, HOUSE_NAMES, keep, LOOK_WORDS, period, pyeong } from "../lib/words.ts";

export const revalidate = 3600;
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const [site, asked] = await Promise.all([getSite(), getAsked()]);
  const total = askedTotal(asked.flatMap((q) => q.weeks)), weeks = asked[0]!.weeks.map((w) => w.week);
  const month = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", month: "numeric" }));
  const modelName = (id: string) => site.models.find((m) => m.id === id)?.name ?? id;
  const tags = (Object.keys(SPOTS) as (keyof typeof SPOTS)[]).map((id): LookTag => {
    const { name, answers, quote } = total.said.find((s) => s.topic === id)!;
    return {
      id, name, at: SPOTS[id], count: LOOK_WORDS.count(answers), tip: keep(id === "sun" ? LOOK_WORDS.sun(WINDOW_FACING, month) : id === "size" ? LOOK_WORDS.size : CHECK_TIPS[id]!),
      quote: id === "sun" ? <p>{keep(LOOK_WORDS.facing(total.answers, total.facing))}</p> : quote && <blockquote>{keep(`“${quote.text}” ${modelName(quote.modelId)}, ${dayName(quote.week)} 주`)}</blockquote>,
    };
  });
  const unseen = total.said.filter((s) => s.spot === "질문"), sum = (of: typeof unseen) => of.reduce((n, s) => n + s.answers, 0);
  const rents = site.places.map((p) => ({ name: p.name, ...rentAt(contractsFor(site.book, p.place), START_MONEY.house, SAMPLE.area) }));
  const flagged = flagDongs(rents, shownDongs(site).map((s) => s.name)).map((name) => rents.find((r) => r.name === name)!).sort((a, b) => a.rent!.mid - b.rent!.mid);
  const source = <GenRankSource since={weeks.at(-1)} week={weeks[0]!} />;

  return (
    <>
      <section className="hero">
        <div className="in">
          <h1>{LOOK_WORDS.title[0]}<br />{LOOK_WORDS.title[1]}</h1>
          <LookRoom words={LOOK_WORDS.look} tags={tags} />
          <div className="first-act"><a className="pick main" href="/scan">{LOOK_WORDS.open}</a></div>
          <div className="basis"><p>{keep(LOOK_WORDS.basis(total.answers))}</p>{source}</div>
        </div>
      </section>
      <HomeRooms />

      <section className="plain unseen">
        <div className="in section">
          <h2>방에 가도 안 보이는 것은 물어보세요</h2>
          <div>
            <p>{keep(`AI가 확인하라고 한 것 ${sum(total.said)}번 중 ${sum(unseen)}번은 방을 아무리 봐도 안 보여요.`)}</p>
            <table className="claims mentions asked-table">
              <thead><tr><th scope="col">물어볼 것</th><th scope="col">AI 답</th></tr></thead>
              <tbody>
                {unseen.map((s) => (
                  <tr key={s.topic}>
                    <th scope="row"><span>{s.name}</span></th>
                    <td><div><span>{s.answers}개</span><div className="fit-bar" aria-hidden="true"><i style={{ width: `${(s.answers / unseen[0]!.answers) * 100}%` }} /></div></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {source}
          </div>
          <AskBroker />
        </div>
      </section>

      <section className="in section same-size">
        <h2>같은 크기여도 동네마다 월세가 달라요</h2>
        <p>{keep(`${HOUSE_NAMES[START_MONEY.house].replace("·", ", ")} ${pyeong(SAMPLE.area)}(${SAMPLE.area}㎡) 방을 보증금 1,000만 원으로 맞췄을 때예요.`)}</p>
        <ul>{flagged.map(({ name, rent }) => <li key={name}><a href={`/rent?n=${encodeURIComponent(name)}`}><span>{name}</span><b>{Math.round(rent!.mid)}만 원</b></a></li>)}</ul>
        <p className="note">{keep(`${period(site.book.from, site.book.to)} 맺고 신고한 새 월세 계약의 가운데 값이에요.`)}</p>
        <p><a className="pick main" href="/rent">내 방 크기로 바꿔 보기</a></p>
      </section>

      <section className="in section more">
        <h2>더 보기</h2>
        <ul>
          <li><a href="/ask">AI가 방 볼 때 확인하라고 한 것</a></li>
          <li><a href={`/q/${Q_JACHI}`}>AI가 한 월세 이야기 {site.claims.length}개</a></li>
          <li><a href="/n">AI가 말한 동네 {site.places.length}곳</a></li>
        </ul>
        <p className="read maker"><b>만든 사람.</b> {WRITER}</p>
      </section>
    </>
  );
}
