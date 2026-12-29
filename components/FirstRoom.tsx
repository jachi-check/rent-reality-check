"use client";

import { useEffect, useRef, useState } from "react";
import { cornerOf, drawRoom, eyeFrom, floorText, frameOf, sideOf, START_TURN, type Shape } from "../lib/model-room.ts";
import { RENTS, type SizeRow } from "../lib/size.ts";
import type { Other, RoomWords } from "../lib/words.ts";

const Shapes = ({ of }: { of: Shape[] }) => of.map((s, i) => <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.line} strokeWidth={s.width} />);

/** 벽이 새 자리까지 미끄러지게 두 방의 한 변(m)을 조금씩 옮긴다. */
function useGlide(side: number, other: number) {
  const [now, setNow] = useState([side, other] as const);
  const at = useRef(now);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, last = performance.now();
    const step = (time: number) => {
      const k = still ? 1 : 1 - Math.exp(-Math.min(50, time - last) / 140);
      last = time;
      const [a, b] = ([[at.current[0], side], [at.current[1], other]] as const).map(([from, to]) => (still || Math.abs(to - from) < 0.002 ? to : from + (to - from) * k)) as [number, number];
      at.current = [a, b];
      setNow(at.current);
      if (a !== side || b !== other) frame = requestAnimationFrame(step);
    };
    if (at.current[0] !== side || at.current[1] !== other) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [side, other]);
  return now;
}

/** 신고된 계약의 넓이만큼 벽이 움직이는 방. most는 화면에 늘 들어와야 하는 가장 넓은 방(㎡)이다. */
function RoomModel({ here, other, most, words }: { here: SizeRow; other: Other | null; most: number; words: RoomWords }) {
  // 재지 못한 동네는 견줄 방 크기의 빈 방으로 그리고 모른다고 적는다
  const area = here.room?.area ?? other?.area ?? most;
  const [side, ghost] = useGlide(sideOf(area), sideOf(other?.area ?? area));
  const [turn, setTurn] = useState(START_TURN);
  const grip = useRef<{ x: number; turn: number } | null>(null);
  const longest = Math.max(sideOf(most), side, ghost), eye = eyeFrom(turn, longest), frame = frameOf(eyeFrom(START_TURN, longest), longest);
  const drawn = drawRoom(eye, side, other && ghost), [left, top] = cornerOf(eye, ghost, frame);
  const name = words.name(here.name), size = here.room ? words.size(here.room.area) : words.unknown;
  return (
    <div className="stage">
      <div className="model" style={{ "--wide": frame.w / frame.h } as React.CSSProperties}
        onPointerDown={(e) => { grip.current = { x: e.clientX, turn }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (grip.current) setTurn(Math.max(12, Math.min(66, grip.current.turn - (e.clientX - grip.current.x) * 0.16))); }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}>
        <svg viewBox={[frame.x, frame.y, frame.w, frame.h].map((n) => n.toFixed(1)).join(" ")} role="img" aria-label={words.picture(name, size, other && `${other.label} ${words.size(other.area)}`)}>
          <clipPath id="room-ground"><path d={drawn.ground} /></clipPath>
          <clipPath id="room-back"><path d={drawn.back} /></clipPath>
          {drawn.behind && <><path className="plate" d={drawn.behind.plate} /><Shapes of={drawn.behind.lines} /></>}
          <g opacity={here.room ? undefined : 0.45}><Shapes of={drawn.walls} /></g>
          <Shapes of={drawn.planks} />
          <g className="shade" clipPath="url(#room-ground)"><Shapes of={drawn.shade.floor} /></g>
          <g className="shade" clipPath="url(#room-back)"><Shapes of={drawn.shade.wall} /></g>
          <Shapes of={drawn.window} />
          <Shapes of={drawn.inside} />
          <Shapes of={drawn.rim} />
          <g className="written" transform={floorText(eye, side, other && ghost)}>
            <text y={-36} fontSize={words.letters.name(name)} fontWeight={700} letterSpacing={-1.5}>{name}</text>
            {here.room ? <text y={49} fontSize={words.letters.size} fontWeight={800} letterSpacing={-4.4}>{size}</text> : <text y={12} fontSize={37} fontWeight={700} letterSpacing={-1.5}>{size}</text>}
          </g>
          <Shapes of={drawn.furniture} />
        </svg>
        {other && <i className="stem" aria-hidden="true" style={{ left: `${(left * 100).toFixed(2)}%`, top: `${(top * 100).toFixed(2)}%` }} />}
        {other && <span className="badge" aria-hidden="true" style={{ right: `max((100% - 100cqw) / 2 + 8px, ${((1 - left) * 100).toFixed(2)}% - 2.6em)`, top: `max(-10px, ${(top * 100).toFixed(2)}% - 4.8em)` }}>{other.label} {words.size(other.area)}</span>}
      </div>
    </div>
  );
}

/** 첫 화면. 동네를 누르거나 월세를 밀면 방의 벽이 그 넓이까지 움직인다. */
export function FirstRoom({ words, dongs, here, other, rent, most, line, basis, onPlace, onRent, notice, source, children }: {
  words: RoomWords;
  /** 고를 수 있는 동네. 아직 못 쟀으면 room이 null이다. */
  dongs: SizeRow[]; here: SizeRow; other: Other | null; rent: number; most: number;
  /** 두 방을 견준 한 줄이나, 계약을 아직 못 받았다는 말 */
  line: string;
  /** 그려진 크기의 조건 */
  basis: string;
  onPlace: (name: string) => void; onRent: (rent: number) => void;
  /** 적어 둔 방이 있을 때 맨 위에 두는 알림 */
  notice?: React.ReactNode;
  /** 동네를 어디서 골랐는지와 AI 답의 출처 */
  source: React.ReactNode;
  /** 방 재기 단추 */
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
        <RoomModel here={here} other={other} most={most} words={words} />
        <p className="line" role="status">{words.keep(line)}</p>
        <div className="dongs" role="group" aria-label={words.places} ref={names}>
          {dongs.map((d) => <button key={d.name} type="button" className={d.room ? undefined : "few"} aria-pressed={d.name === here.name} onClick={() => onPlace(d.name)}>{words.name(d.name)}</button>)}
        </div>
        <div className="pay">
          <label htmlFor="first-rent">{`${words.rent} `}<output htmlFor="first-rent">{words.won(rent).replace(" ", "\u00a0")}</output></label>
          <input id="first-rent" type="range" autoComplete="off" min={RENTS[0]} max={RENTS.at(-1)} step={5} value={rent} aria-valuetext={words.won(rent)} onChange={(e) => onRent(Number(e.target.value))} />
          <div className="ticks" aria-hidden="true">{RENTS.filter((r) => r % 10 === 0).map((r, i, all) => <i key={r}>{words.tick(r)}{i === all.length - 1 && words.tickUnit}</i>)}</div>
        </div>
        <div className="basis">
          <p>{words.keep(`${basis} ${words.shape}`)}</p>
          {source}
        </div>
        <div className="first-act">{children}</div>
      </div>
    </section>
  );
}
