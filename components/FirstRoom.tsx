"use client";

import { useEffect, useRef, useState } from "react";
import { areaOf, likeRoom, smallFirst } from "../lib/model-room.ts";
import type { BaseRoom } from "../lib/room.ts";
import { RENTS, type SizeRow } from "../lib/size.ts";
import type { RoomWords } from "../lib/words.ts";
import { PlanModel } from "./PlanModel.tsx";

type Base = BaseRoom & { name: string };

/** 겹친 방의 선이 새 자리까지 미끄러지게 넓이(㎡)를 조금씩 옮긴다. */
function useGlide(area: number) {
  const [now, setNow] = useState(area), at = useRef(area);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, last = performance.now();
    const step = (time: number) => {
      const more = (area - at.current) * (1 - Math.exp(-Math.min(50, time - last) / 140));
      last = time;
      at.current = still || Math.abs(area - at.current) < 0.02 ? area : at.current + more;
      setNow(at.current);
      if (at.current !== area) frame = requestAnimationFrame(step);
    };
    if (at.current !== area) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [area]);
  return now;
}

/** 바탕 방 위에 고른 동네의 방을 같은 모양으로 겹친 그림. 계약이 적어 재지 못한 동네는 겹치지 않는다. */
function LaidRooms({ words, base, here, most }: { words: RoomWords; base: Base; here: SizeRow; most: number }) {
  const mine = areaOf(base.corners), area = useGlide(here.room?.area ?? mine);
  const me = { name: base.name, area: mine, size: words.size(base.area) }, dong = here.room && { name: words.name(here.name), area, size: words.size(here.room.area) };
  const [floor, tag] = smallFirst(dong ? [me, dong] : [me]);
  return <PlanModel corners={base.corners} high={base.high} holes={base.holes} bed={base.bed} most={likeRoom(base.corners, most / mine)} name={floor!.name} written={floor!.size} letters={words.letters} label={words.picture(me.name, base.corners.length, me.size, dong)}
    other={tag ? { corners: likeRoom(base.corners, area / mine), small: tag === me, label: `${tag.name}${words.pause(tag.name)}${tag.size}` } : null} />;
}

/** 첫 화면. 동네를 누르거나 월세를 밀면 바탕 방에 겹친 선이 그 넓이까지 움직인다. */
export function FirstRoom({ words, dongs, here, base, rent, most, line, doubt, basis, onPlace, onRent, notice, source, children }: {
  words: RoomWords;
  /** 고를 수 있는 동네. 아직 못 쟀으면 room이 null이다. */
  dongs: SizeRow[]; here: SizeRow; /** 동네 방을 겹칠 방 */ base: Base; rent: number; /** 가장 넓은 동네 방(㎡) */ most: number;
  /** 두 방을 견준 한 줄이나, 계약을 아직 못 받았다는 말 */
  line: string;
  /** 넓이를 적었거나 찍은 방이 틀릴 수 있을 때 그 아래에 작게 두는 말 */
  doubt?: React.ReactNode;
  /** 그려진 크기의 조건 */
  basis: string;
  onPlace: (name: string) => void; onRent: (rent: number) => void;
  /** 적어 둔 방이 있을 때 맨 위에 두는 알림 */
  notice?: React.ReactNode;
  /** 동네를 어디서 골랐는지와 AI 답의 출처 */
  source: React.ReactNode;
  /** 방 찍기 단추 */
  children: React.ReactNode;
}) {
  const names = useRef<HTMLDivElement>(null);
  // 휴대폰에서는 이름이 옆으로 밀린다. 다른 곳에서 고른 동네도 보이게 당겨 둔다
  useEffect(() => {
    const box = names.current!, picked = box.querySelector<HTMLElement>("[aria-pressed=true]");
    if (picked && (picked.offsetLeft < box.scrollLeft || picked.offsetLeft + picked.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollTo({ left: picked.offsetLeft - 20 });
  }, [here.name]);
  return (
    <section className="first" id="room">
      <div className="in">
        {notice}
        <div className="first-say">
          <h1>{words.title[0]}<br />{words.title[1]}</h1>
          <p>{words.keep(words.lead)}</p>
        </div>
        <div className="first-act">{children}</div>
        <LaidRooms words={words} base={base} here={here} most={most} />
        <p className="line" role="status">{words.keep(line)}</p>
        {doubt && <p className="doubt">{doubt}</p>}
        <div className="suggested">
          <h2 id="suggested">{words.suggested}</h2>
          <div className="dongs" role="group" aria-labelledby="suggested" ref={names}>
            {dongs.map((d) => <button key={d.name} type="button" className={d.room ? undefined : "few"} aria-pressed={d.name === here.name} onClick={() => onPlace(d.name)}>{words.name(d.name)}</button>)}
          </div>
        </div>
        <div className="pay">
          <label htmlFor="first-rent">{`${words.rent} `}<output htmlFor="first-rent">{words.won(rent).replace(" ", "\u00a0")}</output></label>
          <input id="first-rent" type="range" autoComplete="off" min={RENTS[0]} max={RENTS.at(-1)} step={5} value={rent} aria-valuetext={words.won(rent)} onChange={(e) => onRent(Number(e.target.value))} />
          <div className="ticks" aria-hidden="true">{RENTS.filter((r) => r % 10 === 0).map((r, i, all) => <i key={r}>{words.tick(r)}{i === all.length - 1 && words.tickUnit}</i>)}</div>
        </div>
        <div className="basis">
          <p>{words.keep(`${basis} ${words.shape(base.name, base.as === null)}`)}</p>
          {source}
        </div>
      </div>
    </section>
  );
}
