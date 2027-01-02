import type { Metadata } from "next";
import { GenRankSource } from "../../components/GenRankSource.tsx";
import { askedLine, askedTotal } from "../../lib/asked.ts";
import { getAsked, getSite } from "../../lib/load.ts";
import { genrankQuestion } from "../../lib/site-info.ts";
import { josa, keep, shorten } from "../../lib/words.ts";

export const revalidate = 3600;

const load = async () => {
  const asked = await getAsked();
  return { asked, total: askedTotal(asked.flatMap((q) => q.weeks)) };
};

export async function generateMetadata(): Promise<Metadata> {
  const { total } = await load();
  return { title: askedLine(total), description: `방을 구할 때 묻는 질문에 AI가 무엇을 살펴보라고 했는지 셌어요. ${total.said[0]!.name} ${total.said[0]!.answers}개, 방 크기 ${total.said.find((s) => s.topic === "size")!.answers}개예요. 휴대폰으로 방을 재는 방법도 적었어요.`, alternates: { canonical: "/ask" } };
}

export default async function Ask() {
  const { asked, total } = await load();
  const { models } = await getSite();
  const weeks = asked[0]!.weeks.map((w) => w.week);
  const source = <GenRankSource since={weeks.at(-1)} week={weeks[0]!} />;
  const most = total.said[0]!, least = total.said.at(-1)!;
  const sum = (list: typeof total.said) => list.reduce((n, s) => n + s.answers, 0), toAsk = total.said.filter((s) => s.spot === "질문");
  const all = sum(total.said), hidden = sum(toAsk), hiddenNames = toAsk.slice(0, 2).map((s) => s.name).join("와 ");
  const quotes = asked.flatMap((q) => q.weeks.flatMap((w) => w.size.map((s) => ({ ...s, week: w.week, slug: q.slug })))).sort((a, b) => b.week.localeCompare(a.week));
  const said = (q: { modelId: string }) => models.find((m) => m.id === q.modelId)?.name ?? q.modelId;
  return (
    <>
      <div className="in">
        <h1 className="page-title">{keep(askedLine(total))}</h1>
        <p className="read">{keep(`AI에게 방 구하는 질문 ${asked.length}가지를 ${weeks.length}주 동안 물은 답이에요. 방을 볼 때 무엇을 살펴보라고 했는지 셌어요. ${josa(most.name, "이", "가")} ${most.answers}개로 가장 많고 ${josa(least.name, "이", "가")} ${least.answers}개로 가장 적어요. 확인하라고 한 ${all}번 가운데 ${hidden}번은 ${hiddenNames}처럼 방에 가도 안 보이는 것이에요.`)}</p>
        <p style={{ marginTop: 14 }}><a className="pick main" href="/scan">휴대폰으로 내 방 크기 재기</a></p>
        <table className="claims mentions asked-table">
          <thead><tr><th scope="col">살펴보라고 한 것</th><th scope="col">AI 답</th></tr></thead>
          <tbody>
            {[...total.said, { topic: "how", name: "방 재는 방법", answers: total.how }].map((s) => (
              <tr key={s.topic} className={s.topic === "how" ? "zero" : undefined}>
                <th scope="row"><span>{s.name}</span></th>
                <td><div><span>{s.answers}개</span><div className="fit-bar" aria-hidden="true"><i style={{ width: `${(s.answers / most.answers) * 100}%` }} /></div></div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {source}
        <p style={{ marginTop: 14 }}><a href="/">방에 이름표로 붙여 보기</a></p>
      </div>

      <section className="in section">
        <h2>항목마다 AI가 한 말</h2>
        {total.said.slice(0, 3).map((s) => s.quote && <Told key={s.topic} name={s.name} quote={s.quote} model={said(s.quote)} />)}
        <details className="week">
          <summary>나머지 {total.said.length - 3}개 보기</summary>
          {total.said.slice(3).map((s) => s.quote && <Told key={s.topic} name={s.name} quote={s.quote} model={said(s.quote)} />)}
        </details>
      </section>

      <section className="in section">
        <h2>줄자가 없으면 휴대폰으로 재 보세요</h2>
        <ol className="steps">
          <li>{keep("방 가운데쯤 서서 휴대폰을 세워 들어요.")}</li>
          <li>{keep("제자리에서 천천히 한 바퀴 돌면 AI가 벽과 천장, 창과 문을 찾아요.")}</li>
          <li>{keep("평면도와 함께 몇 평인지 나와요. 같은 돈으로 계약된 다른 동네 방도 겹쳐 볼 수 있어요.")}</li>
        </ol>
        <p><a className="pick main" href="/scan">내 방 크기 재기</a></p>
        <p className="note read">{keep("천장 높이를 2.3m로 보고 휴대폰 기울기로 어림한 값이에요. 가구를 사기 전에는 줄자로 다시 재세요. 카메라 화면은 이 기기 밖으로 나가지 않아요.")}</p>
        <p><a href="/rent">AI가 추천한 동네는 내 돈이면 몇 평인지 보기</a></p>
      </section>

      <section className="in section">
        <h2>방 크기를 보라고 한 답 {quotes.length}개</h2>
        {quotes.slice(0, 3).map((q) => <Said key={q.week + q.modelId + q.slug} {...q} model={said(q)} />)}
        <details className="week">
          <summary>나머지 {quotes.length - 3}개 보기</summary>
          {quotes.slice(3).map((q) => <Said key={q.week + q.modelId + q.slug} {...q} model={said(q)} />)}
        </details>
      </section>

      <section className="in section">
        <h2>AI에게 물은 질문 {asked.length}가지</h2>
        <table className="claims questions">
          <thead><tr><th scope="col">질문</th><th scope="col">가장 많이 말한 것</th><th scope="col">방 크기</th></tr></thead>
          <tbody>
            {asked.map((q) => {
              const own = askedTotal(q.weeks), top = own.said[0]!;
              return (
                <tr key={q.slug}>
                  <td><a href={genrankQuestion(q.slug)}>{q.text.replace(/ 줘$/, "\u00a0줘")}</a></td>
                  <td data-label="가장 많이 말한 것">{keep(`${top.name} ${top.answers}개`)}</td>
                  <td data-label="방 크기">{keep(`${own.answers}개 중 ${own.said.find((s) => s.topic === "size")!.answers}개`)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {source}
      </section>

      <section className="in section">
        <h2>어떻게 셌나요</h2>
        <p className="read">{keep("한 문장 안에 “관리비”처럼 살펴볼 것과 “확인하세요”, “비교하세요”처럼 하라는 말이 같이 있는 답을 셌어요. 같은 답이 여러 번 말해도 1개예요. 앱의 기능을 소개하거나 앱에서 조건을 고르라는 문장, 방 크기에 따라 값이 달라진다고만 한 문장, 관리비에 난방비가 들어 있는지 보라는 문장, 전입신고 당일에 다른 것을 보라는 문장, 답 끝의 출처 목록은 뺐어요. 표에 이름만 적은 것도 세지 않았어요. 그래서 실제보다 적게 셌을 수 있어요.")}</p>
        <p className="read">{keep("항목마다 보여 주는 문장은 그 항목만 말한 짧은 문장 가운데 가장 새 주의 것이에요. 여럿이 같이 사는 집에만 맞는 말은 고르지 않았어요.")}</p>
        <p className="read">{keep("재는 방법은 줄자, 치수, 실측, 걸음으로 세기, 침대나 책상이 들어가는지처럼 방을 재는 말이 있는지 찾았어요.")}</p>
        <p className="read">{keep("GenRank.com이 매주 묻는 집에 관한 질문 가운데, 서울에서 혼자 살 방을 구하는 사람이 물을 만한 것을 골랐어요. 재는 방법을 물은 질문은 아니에요. AI 답만 보고 방을 보러 가면 무엇을 빠뜨리기 쉬운지 보려고 셌어요.")}</p>
        <p><a href="/how">다른 계산 방법과 한계 보기</a></p>
        <p><a href="/rent">내 돈으로 방 크기 재기</a></p>
      </section>
    </>
  );
}

function Told({ name, quote: { week, text }, model }: { name: string; quote: { week: string; text: string }; model: string }) {
  return (
    <div className="read">
      <h3>{name}</h3>
      <p className="quote">“{keep(text)}”</p>
      <GenRankSource week={week} model={model} />
    </div>
  );
}

function Said({ text, week, slug, model }: { text: string; week: string; slug: string; model: string }) {
  return (
    <div className="read">
      <p className="quote">“{keep(shorten(text))}”</p>
      <GenRankSource week={week} model={model} question={slug} />
    </div>
  );
}
