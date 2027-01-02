import { flagWide, layFlags } from "../lib/flags.ts";
import { ROOM_WORDS_EN as words } from "../lib/en.ts";
import { likeRoom } from "../lib/model-room.ts";
import { useGlide } from "./FirstRoom.tsx";
import { PlanModel } from "./PlanModel.tsx";
import type { RentTable } from "./RentTable.tsx";
import { Ticks } from "./Tape.tsx";

type Props = Omit<React.ComponentProps<typeof RentTable>, "words" | "notice">;
/** 이보다 좁은 방은 어느 동네에도 계약이 거의 없다(m²). */
const LEAST = 8;

/** 바탕 방을 같은 모양으로 키우거나 줄인 그림 */
function GrownRoom({ base, area, most }: Pick<Props, "base" | "area" | "most">) {
  const times = useGlide(area) / base.area, k = Math.sqrt(times);
  return <PlanModel corners={likeRoom(base.corners, times)} high={base.high} holes={base.holes.map((hole) => ({ ...hole, from: hole.from * k, to: hole.to * k }))} bed={base.bed} most={likeRoom(base.corners, Math.max(1, most / base.area))}
    other={null} name={base.name} written={words.size(area)} letters={words.letters} label={words.picture(base.name, base.corners.length, words.size(area), null)} />;
}

/** 크기를 정해 두고 동네마다 월세가 얼마인지 줄자에 단다. 한국어의 RentTable.tsx와 같고, /en에서는 첫 화면 아래에 있어서 제목만 h2다. */
export function RentTableEn({ base, area, most, top, rows, here, value, basis, note, onArea, onPlace, late, source, seen, children }: Props) {
  const flags = rows.flatMap(({ name, rent }) => (rent ? [{ name, rent: rent.mid, label: words.table.flag(name, Math.round(rent.mid)) }] : []));
  const spots = layFlags(flags.map(({ rent, label }) => ({ rent, wide: flagWide(label) })), top), few = rows.filter(({ rent }) => !rent);
  const step = (by: number) => onArea(Math.round(Math.min(most, Math.max(LEAST, area + by)) * 10) / 10);
  return (
    <section className="rents" id="rents">
      <div className="in">
        <h2 aria-live="polite">{words.table.title(here)}<br />{words.keep(value)}</h2>
        <GrownRoom base={base} area={area} most={most} />
        <div className="resize">
          <div role="group" aria-label={words.table.resize}>
            <button type="button" aria-label={words.table.smaller} disabled={area <= LEAST} onClick={() => step(-1)}>−</button>
            <output><b>{words.table.area(area)[0]}</b> ({words.table.area(area)[1]})</output>
            <button type="button" aria-label={words.table.larger} disabled={area >= most} onClick={() => step(1)}>+</button>
          </div>
          {note && <p>{words.keep(note)}</p>}
        </div>
        <div className={late ? "ruler late" : "ruler"}>
          <h3 id="flags">{words.keep(words.table.flags)}</h3>
          <div className="flags" role="group" aria-labelledby="flags" style={{ "--tiers": flags.length && Math.max(3, ...spots.map(({ tier }) => tier + 1)) } as React.CSSProperties}>
            {flags.map(({ name, label }, i) => (
              <button key={name} type="button" className={spots[i]!.side} aria-pressed={name === here} style={{ left: `${spots[i]!.at}%`, "--tier": spots[i]!.tier } as React.CSSProperties} onClick={() => onPlace(name)}><span>{label}</span></button>
            ))}
          </div>
          <div className="axis" aria-hidden="true">
            <Ticks from={0} to={top} />
            {Array.from({ length: 11 }, (_, i) => <span key={i} className={i % 2 ? "odd" : undefined} style={{ left: `${i * 10}%` }}>{i < 10 ? words.tick((i * top) / 10) : words.table.end(top)}</span>)}
          </div>
          {few.length > 0 && <p>{words.keep(words.table.few(few.map(({ name }) => name)))}</p>}
        </div>
        <div className="first-act">{children}</div>
        <div className="rents-basis">{basis}</div>
        <div className="basis">{source}</div>
        {seen}
      </div>
    </section>
  );
}
