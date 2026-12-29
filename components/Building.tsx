"use client";

import { RENTS, type SizeRow } from "../lib/size.ts";
import type { RoomWords } from "../lib/words.ts";

const INK = "#2a2320", RED = "#d9472b", GREEN = "#2f8f63", BLUE = "#3f7fbf", GOLD = "#e9b949", WOOD = "#b98a5a", PALE = "#cfcac0";
/** m 단위로 그린 물건. 바닥이 y=0이고 위쪽이 음수다. */
const Art = ({ wide, className, children }: { wide: number; className: string; children: React.ReactNode }) =>
  <svg className={className} viewBox={`0 -1.7 ${wide} 1.7`} style={{ width: `calc(var(--m) * ${wide})` }} aria-hidden="true">{children}</svg>;

const bed = (quilt: string) => <>
  <path d="M0 0v-.62h.07v.24h1.93v.38h-.07v-.12H.07V0z" fill={WOOD} /><path d="M.09 -.38h1.88v-.14q0-.04-.05-.04H.09z" fill="#fff" />
  <path d="M.62 -.38h1.36v-.17q0-.06-.07-.06H.62z" fill={quilt} /><rect x=".12" y="-.66" width=".42" height=".12" rx=".05" fill="#fff" stroke={PALE} strokeWidth=".015" />
</>;
const mat = <>
  <rect x=".02" y="-.16" width="1.9" height=".16" rx=".04" fill="#fff" stroke={PALE} strokeWidth=".02" /><path d="M.6 -.16h1.32v-.05q0-.05-.05-.05H.6z" fill={GREEN} />
  <rect x=".07" y="-.27" width=".42" height=".11" rx=".05" fill={GOLD} />
</>;
const BEDS = [bed(RED), mat, bed(BLUE), bed(GOLD)];
const THINGS: [wide: number, drawn: React.ReactNode][] = [
  [0.6, <><rect x="0" y="-1.55" width=".58" height="1.55" rx=".04" fill="#eef1f1" stroke="#c9cfcf" strokeWidth=".02" /><path d="M0 -.98h.58M.08 -1.2v.14M.08 -.9v.22" stroke="#9aa3a3" strokeWidth=".025" /></>],
  [0.95, <><path d="M.05 0v-1.5h.85V0M0 0h.14M.82 0h.14" fill="none" stroke={INK} strokeWidth=".035" /><path d="M.14 -1.48h.17v.72h-.17z" fill={BLUE} /><path d="M.35 -1.48h.17v.85h-.17z" fill={RED} /><path d="M.56 -1.48h.17v.62h-.17z" fill={GOLD} /></>],
  [0.8, <><rect x="0" y="-1.3" width=".78" height="1.3" fill={WOOD} /><path d="M.05 -1.25h.68v.36h-.68zM.05 -.84h.68v.36h-.68zM.05 -.43h.68v.36h-.68z" fill="#8d6339" /><path d="M.1 -.89v-.27h.09v.27zM.21 -.89v-.31h.08v.31zM.4 -.48v-.27h.1v.27z" fill={RED} /><path d="M.31 -.89v-.24h.1v.24zM.1 -.48v-.3h.08v.3zM.52 -.48v-.24h.09v.24z" fill="#fff" /><path d="M.12 -.07v-.24h.24v.24z" fill={GREEN} /></>],
  [1.05, <><path d="M0 -.76h1.02v.05H0zM.05 -.71h.04V0h-.04zM.93 -.71h.04V0h-.04z" fill={INK} /><rect x=".32" y="-1.2" width=".5" height=".33" rx=".02" fill={INK} /><path d="M.55 -.87h.04v.11h-.04z" fill={INK} /><path d="M.14 -.76v-.12h.1v.12z" fill={RED} /></>],
];
const person = (shirt: string) => <>
  <circle cx=".25" cy="-1.55" r=".14" fill="#e8b892" /><path d="M.11 -1.58a.14.14 0 0 1 .28 0l-.02 -.02q-.12-.06-.24 0z" fill={INK} />
  <path d="M.06 -.78v-.42q0-.17.19-.17t.19.17v.42z" fill={shirt} /><path d="M.09 -.78h.32l-.02.78h-.11l-.03-.6-.03.6h-.11z" fill={INK} />
</>;
const SHIRTS = [BLUE, RED, GREEN, GOLD];

/** 넓은 순서로 센 자리. 휴대폰의 두 칸이나 데스크톱의 세 칸 어느 쪽으로 끊어도 한 층의 폭이 비슷하고, 순위처럼 읽히지 않게 섞는다. */
const SEATS = [0, 7, 8, 9, 1, 6, 5, 10, 2, 3, 4, 11];
/** 층마다 방이 n칸일 때 한 층에 들어갈 넓이(㎡). 방이 커져서 모자라면 건물 전체를 같은 비율로 줄인다. */
const fits = (areas: number[], n: number, least: number, gap: number) =>
  Math.max(least, ...areas.map((_, i) => (i % n ? 0 : areas.slice(i, i + n).reduce((a, b) => a + b, gap))));

/** 다가구를 반으로 자른 그림. wide는 방을 세울 순서를 정하는 넓이로, 월세를 바꿔도 방이 자리를 옮기지 않게 따로 받는다. */
export function Building({ words, dongs, wide, here, line, basis, rent, onPlace, onRent, source }: {
  words: RoomWords; dongs: SizeRow[]; wide: Map<string, number>; here: SizeRow; line: string; basis: string; rent: number; onPlace: (name: string) => void; onRent: (rent: number) => void; source: React.ReactNode;
}) {
  const byWidth = dongs.toSorted((a, b) => (wide.get(b.name) ?? 0) - (wide.get(a.name) ?? 0));
  const rooms = SEATS.flatMap((i) => byWidth[i] ?? []), areas = rooms.map((r) => r.room?.area ?? 18);
  const less = RENTS.findLast((r) => r < rent), more = RENTS.find((r) => r > rent);
  return (
    <section className="block">
      <div className="in">
        <div className="block-say">
          <h2>{words.building.title[0]}<br />{words.building.title[1]}</h2>
          <p>{words.keep(words.building.lead(rooms.length))}</p>
        </div>
        <div className="house">
          <div className="roof">
            <div className="sign" role="group" aria-label={words.building.change}>
              <button type="button" aria-label={words.building.lower} disabled={!less} onClick={() => onRent(less!)}>−</button>
              <p>{`${words.building.rent} `}<b>{words.won(rent).replace(" ", "\u00a0")}</b></p>
              <button type="button" aria-label={words.building.raise} disabled={!more} onClick={() => onRent(more!)}>+</button>
            </div>
            <svg className="roof-things" viewBox="0 0 150 60" aria-hidden="true">
              <path d="M4 60V24M58 60V24M4 27q27 8 54 0" fill="none" stroke={INK} strokeWidth="1.6" /><path d="M11 29l13 2v20l-13-1z" fill="#fff" /><path d="M28 31h11v13H28z" fill={GOLD} /><path d="M43 31l9-1v22l-9 1z" fill={RED} />
              <path d="M82 60V40h44v20" fill="none" stroke={INK} strokeWidth="2.4" /><rect x="80" y="8" width="48" height="33" rx="5" fill="#2f7fc4" /><path d="M80 18h48M80 30h48" stroke="#256aa5" strokeWidth="2" /><rect x="96" y="3" width="16" height="6" rx="2" fill="#256aa5" />
              <path d="M142 60V14M134 18h16M136 25h12" stroke={INK} strokeWidth="1.8" />
            </svg>
          </div>
          <div className="floors" role="group" aria-label={words.places} style={{ "--two": fits(areas, 2, 55, 5), "--three": fits(areas, 3, 68, 6) } as React.CSSProperties}>
            {rooms.map(({ name, room }, i) => {
              const [w, thing] = THINGS[i % 4]!;
              return [
                <button key={name} type="button" className={room ? "unit" : "unit shut"} aria-pressed={name === here.name} style={{ "--a": areas[i] } as React.CSSProperties} onClick={() => onPlace(name)}>
                  <span className="pane" />
                  <span className="t"><i>{words.name(name)}</i> <b>{room ? words.size(room.area) : words.building.few}</b></span>
                  <Art wide={2} className="l">{BEDS[(i * 3 + (i >> 2)) % 4]}</Art>
                  <Art wide={w} className="r">{thing}</Art>
                  <Art wide={0.5} className="who">{person(SHIRTS[i % 4]!)}</Art>
                  <span className="shutter" />
                </button>,
                // 두 칸과 세 칸에서 층이 끝나는 자리가 달라서, 계단과 줄바꿈을 다 두고 폭에 맞는 것만 보인다
                <span key={`${name} 옆`} className={`core${i % 2 ? " end-two" : ""}${i % 3 === 2 ? " end-three" : ""}`} aria-hidden="true" />,
              ];
            })}
          </div>
        </div>
      </div>
      <div className="street">
        <div className="in">
          <p className="line">{words.keep(line)}</p>
          <div className="basis"><p>{basis.split(/(?<=\.) /).map((said) => <span key={said} className="clause">{words.keep(said)} </span>)}</p>{source}</div>
        </div>
      </div>
    </section>
  );
}
