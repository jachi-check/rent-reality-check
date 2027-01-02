"use client";

import { flagWide, layFlags } from "../lib/flags.ts";
import { likeRoom } from "../lib/model-room.ts";
import type { BaseRoom } from "../lib/room.ts";
import type { RentRow } from "../lib/size.ts";
import type { RoomWords } from "../lib/words.ts";
import { useGlide } from "./FirstRoom.tsx";
import { PlanModel } from "./PlanModel.tsx";
import { Ticks } from "./Tape.tsx";

type Base = BaseRoom & { name: string };

/** 이보다 좁은 방은 어느 동네에도 계약이 거의 없다(㎡). */
const LEAST = 8;

/** 바탕 방을 같은 모양으로 키우거나 줄인 그림. 커지는 것이 보이게 그림 틀은 가장 넓은 방(most)에 맞춰 둔다. */
function GrownRoom({ words, base, area, most }: { words: RoomWords; base: Base; area: number; most: number }) {
  const times = useGlide(area) / base.area, k = Math.sqrt(times);
  return <PlanModel corners={likeRoom(base.corners, times)} high={base.high} holes={base.holes.map((hole) => ({ ...hole, from: hole.from * k, to: hole.to * k }))} bed={base.bed} most={likeRoom(base.corners, Math.max(1, most / base.area))}
    other={null} name={base.name} written={words.size(area)} letters={words.letters} label={words.picture(base.name, base.corners.length, words.size(area), null)} />;
}

/** 월세 화면. 방 크기를 정해 두고 동네마다 월세가 얼마인지 줄자에 단다. */
export function RentTable({ words, base, area, most, top, rows, here, value, basis, note, onArea, onPlace, late, notice, source, seen, children }: {
  words: RoomWords; base: Base;
  /** 지금 재는 넓이와, 계약 자료에 담긴 가장 넓은 방(㎡) */
  area: number; most: number;
  /** 월세 줄자의 끝(만 원) */
  top: number;
  /** 줄자에 달 동네. 계약이 적은 곳도 들어 있다. */
  rows: RentRow[]; here: string;
  /** 제목의 둘째 줄. 월세나, 말하지 못하는 까닭 */
  value: string;
  /** 몇 건을 세었는지. 계약을 못 받았으면 그 알림 */
  basis: React.ReactNode;
  /** 찍은 방일 때 넓이 단추 아래에 두는 말 */
  note?: string;
  onArea: (area: number) => void; onPlace: (name: string) => void;
  /** 적어 둔 방이 있을 때 맨 위에 두는 알림 */
  notice?: React.ReactNode;
  /** 동네를 어디서 골랐는지와 AI 답의 출처 */
  source: React.ReactNode;
  /** rows가 앞서 잰 크기의 것이라 숨긴다. 자리는 그대로 둔다. */
  late: boolean;
  /** 찍어서 남겨 둔 방의 표 */
  seen: React.ReactNode;
  /** 방 찍기 단추 */
  children: React.ReactNode;
}) {
  const flags = rows.flatMap(({ name, rent }) => (rent ? [{ name, rent: rent.mid, label: words.table.flag(name, Math.round(rent.mid)) }] : []));
  const spots = layFlags(flags.map(({ rent, label }) => ({ rent, wide: flagWide(label) })), top), few = rows.filter(({ rent }) => !rent);
  const step = (by: number) => onArea(Math.round(Math.min(most, Math.max(LEAST, area + by)) * 10) / 10);
  return (
    <section className="rents">
      <div className="in">
        {notice}
        <h1 aria-live="polite">{words.table.title(here)}<br />{words.keep(value)}</h1>
        <GrownRoom words={words} base={base} area={area} most={most} />
        <div className="resize">
          <div role="group" aria-label={words.table.resize}>
            <button type="button" aria-label={words.table.smaller} disabled={area <= LEAST} onClick={() => step(-1)}>−</button>
            <output><b>{words.table.area(area)[0]}</b> ({words.table.area(area)[1]})</output>
            <button type="button" aria-label={words.table.larger} disabled={area >= most} onClick={() => step(1)}>+</button>
          </div>
          {note && <p>{words.keep(note)}</p>}
        </div>
        <div className={late ? "ruler late" : "ruler"}>
          <h2 id="flags">{words.keep(words.table.flags)}</h2>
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
