import { gapAxis, gapHeadline, side, type GapRow } from "../lib/gap.ts";
import { keep, won } from "../lib/words.ts";
import { Ticks } from "./Tape.tsx";

const SIDE_TEXT = { below: "구간 전체가 가운데 값보다 낮아요", across: "가운데 값이 구간 안에 있어요", above: "구간 전체가 가운데 값보다 높아요" };

/** 그림의 결론. 두 덩어리로 묶어 "18가지, / 실제 …"에서 줄이 바뀌게 한다. */
export const GapTitle = ({ rows }: { rows: GapRow[] }) => {
  const [first, rest] = gapHeadline(rows);
  return <><span className="clause">{first}</span> <span className="clause">{keep(rest)}</span></>;
};

/** 띠는 줄자의 구간 상자처럼 반 칸 왼쪽에서 시작한다. 그래야 "50만~"의 띠가 가운데 값 50만 원을 품는다.
 * 동네마다 다른 가운데 값을 검은 선 하나에 맞춰 놓고, AI가 말한 구간을 빨간 띠로 얹은 줄자. */
export function GapTape({ rows }: { rows: GapRow[] }) {
  const axis = gapAxis(rows);
  const at = (v: number) => (v - axis.from) / (axis.to - axis.from);
  const marks = Array.from({ length: (axis.to - axis.from) / 10 + 1 }, (_, i) => axis.from + i * 10);
  return (
    <div className="tape" style={{ "--zero": at(0) } as React.CSSProperties}>
      <div className="in">
        <p className="gap-legend">빨간 띠는 AI가 말한 구간이고, 검은 선은 {keep("그 동네에서 신고된 계약의 가운데 값이에요.")}</p>
        <div className="gap-row gap-head" aria-hidden="true">
          <span>AI가 말한 월세</span>
          <div><b>그 동네 가운데 값</b><span>낮은 쪽</span><span>높은 쪽</span>{marks.map((v) => v !== 0 && <small key={v} className={v % 20 ? "odd" : undefined} style={{ left: `${at(v) * 100}%` }}>{v > 0 ? "+" : "−"}{Math.abs(v)}만</small>)}</div>
          <span>가운데 값</span>
        </div>
        <ul className="gaps">
          {rows.map((r) => {
            const name = <><b>{r.placeName}</b> <span>{r.said}</span></>;
            return (
              <li key={r.claims[0]!.id} className="gap-row">
                {r.href ? <a href={r.href} className="gap-name">{name}</a> : <span className="gap-name">{name}</span>}
                <div className="gap-cell"><i style={{ left: `${at(r.from - 0.5) * 100}%`, width: `${(at(r.to) - at(r.from)) * 100}%` }} /><span className="sr">{SIDE_TEXT[side(r)]}.</span></div>
                <span className="gap-mid"><span className="sr">가운데 값 </span>{won(r.median).replace(" 원", "")}<span className="wide"> 원</span></span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="band">
        <div className="in" style={{ height: "100%" }}>
          <div className="axis gap-axis" aria-hidden="true">
            <span className="gap-unit">차이 (만{"\u00a0"}원)</span>
            <Ticks from={axis.from} to={axis.to} />
            {marks.map((v) => <span key={v} className={v % 20 ? "axis-num odd" : "axis-num"} style={{ left: `${at(v) * 100}%` }}>{v > 0 ? `+${v}` : v}</span>)}
          </div>
        </div>
      </div>
    </div>
  );
}
