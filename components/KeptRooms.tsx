import { useEffect, useMemo, useRef, useState } from "react";
import { smallFirst } from "../lib/model-room.ts";
import { dropRoom, type KeptRoom, keepRoom, layOver, seenRooms } from "../lib/scan/kept.ts";
import type { RoomWords, ScanWords } from "../lib/words.ts";
import { PlanModel } from "./PlanModel.tsx";
import { useKept } from "./useKept.ts";

/** 찍어서 나온 방. 남길 때 이름과 날짜와 돈이 붙는다. */
export type Scanned = Pick<KeptRoom, "corners" | "holes" | "high" | "area" | "doubt" | "facing" | "checked">;

/** 찍은 방을 이 기기에 남기는 줄. 남긴 뒤에는 그 자리에서 보증금과 월세를 적거나 지운다. */
export function KeepRoom({ words: { kept: words, keep }, scanned, id, onKeep }: { words: ScanWords; scanned: Scanned; /** 남긴 방의 id */ id: string | null; onKeep: (id: string) => void }) {
  const { rooms, change, isSaved } = useKept(), saved = rooms.find((r) => r.id === id);
  /** 바꿔 넣느라 빠진 지금 사는 방 */
  const [swapped, setSwapped] = useState<KeptRoom | null>(null), box = useRef<HTMLDivElement>(null);
  /** 만 원에 칸의 숫자가 몇인지 */
  const scale = 10_000 / words.won;
  const edit = (more: Partial<KeptRoom>) => change((now) => now.map((r) => (r.id === id ? { ...r, ...more } : r)));
  // 천장 높이나 모양을 고치거나 확인한 것을 누르면 남긴 방도 따라 고친다
  useEffect(() => { if (saved) edit(scanned); }, [scanned]);

  function put(as?: "home") {
    const old = as ? rooms.find((r) => r.as === as) ?? null : null, made = Date.now().toString(36);
    // 날짜는 스웨덴에서 YYYY-MM-DD로 적는다. 같은 집을 다시 찍었으면 적어 둔 돈은 이어받는다
    change((now) => keepRoom(now, { ...scanned, id: made, day: new Date().toLocaleDateString("sv-SE"), deposit: old?.deposit ?? null, rent: old?.rent ?? null }, as));
    setSwapped(old);
    onKeep(made);
    stay();
  }
  /** 누른 단추가 없어지므로 이 줄로 옮겨 준다 */
  const stay = () => box.current!.focus({ preventScroll: true });
  if (!saved) return (
    <div className="keeping" ref={box} tabIndex={-1}>
      <button type="button" className="pick" onClick={() => put("home")}>{words.keep.home}</button>
      <button type="button" className="pick" onClick={() => put()}>{words.keep.seen}</button>
      <p>{words.only}</p>
    </div>
  );
  return (
    <div className="keeping" ref={box} tabIndex={-1}>
      <b role="status">{words.done(saved.as)}</b>
      <button type="button" className="text-button" onClick={() => { change((now) => (swapped ? keepRoom(now, swapped, "home") : dropRoom(now, saved.id))); stay(); }}>{words.remove}</button>
      {(["deposit", "rent"] as const).map((key) => (
        <div key={key} className="field">
          <label htmlFor={`kept-${key}`}>{words[key]}</label>
          <input id={`kept-${key}`} type="number" inputMode="decimal" autoComplete="off" min={0} step="any" value={saved[key] === null ? "" : +(saved[key] * scale).toFixed(4)} onChange={(e) => edit({ [key]: e.target.value === "" ? null : Math.max(0, Number(e.target.value)) / scale })} />
        </div>
      ))}
      <p>{keep([words.blank, isSaved ? words.only : words.unsaved, ...(swapped ? [words.swapped] : [])].join(" "))}</p>
    </div>
  );
}

/** 월세 화면의 맨 아래에 남겨 둔 방을 나란히 적는 표. 하나도 없을 때도 자리를 보여 준다. */
export function SeenRooms({ words: { table: { seen }, size, keep }, kept, rooms, href }: { words: RoomWords; kept: Pick<ScanWords, "keptName" | "kept">; rooms: KeptRoom[]; /** 남겨 둔 방을 겹쳐 보는 주소 */ href: string }) {
  const n = seenRooms(rooms).length;
  return (
    <div className="after seen">
      <div>
        <h2>{seen.title(n)}</h2>
        {rooms.length > 0 && <a href={href}>{kept.kept.link(rooms.length)}</a>}
        {n === 0 && <p>{keep(seen.empty(rooms.length > 0))}</p>}
      </div>
      {rooms.length > 0 && (
        <table>
          <thead><tr>{seen.columns.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
          <tbody>{rooms.map(({ id, as, area, rent, deposit }) => <tr key={id}><th scope="row">{kept.keptName(as)}</th><td>{size(area)}</td><td>{seen.paid(rent)}</td><td>{seen.paid(deposit)}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

/** 남겨 둔 방들. 두 개를 누르면 겹쳐 본다. 없으면 아무것도 그리지 않는다. */
export function KeptRooms({ words }: { words: ScanWords }) {
  const { rooms, change, isSaved } = useKept(), [removed, setRemoved] = useState<KeptRoom | null>(null);
  /** 누른 방. 아직 안 눌렀으면 맨 앞의 방과 가장 나중에 본 방을 겹쳐 둔다 */
  const [pressed, setPressed] = useState<string[] | null>(null);
  const box = useRef<HTMLElement>(null), shown = rooms.length > 0;
  // 월세 화면의 링크로 왔으면 여기까지 내려온다. 남겨 둔 방은 화면이 열린 뒤에 읽으므로 주소의 #로는 못 온다
  useEffect(() => { if (shown && new URLSearchParams(location.search).has("kept")) box.current!.scrollIntoView(); }, [shown]);

  const picked = rooms.filter(({ id }) => pressed?.includes(id)), pair = picked.length ? picked : [...rooms.slice(0, 1), ...rooms.slice(1).slice(-1)];
  // 작은 방을 벽으로 세우고 큰 방을 겹친다
  const [base, over] = smallFirst(pair);
  const other = useMemo(() => base && over && { label: `${words.keptName(over.as)}${words.pause(words.keptName(over.as))}${words.size(over.area)}`, corners: layOver(base.corners, over.corners), small: false }, [base, over, words]);
  if (!shown && !removed) return null;

  const named = (room: KeptRoom) => ({ ...room, name: words.keptName(room.as), size: words.size(room.area) }), on = pair.map(({ id }) => id);
  // 방 둘의 가로세로를 견줄 수 있게 가장 긴 방에 맞춘 한 축척으로 그린다
  const span = (k: 0 | 1, { corners }: KeptRoom) => { const list = corners.map((p) => p[k]); return [Math.min(...list), Math.max(...list)] as const; };
  const most = Math.max(...rooms.flatMap((r) => ([0, 1] as const).map((k) => { const [low, top] = span(k, r); return top - low; }))) + 0.4;
  return (
    <section className="first scan kept" ref={box} tabIndex={-1} aria-label={words.kept.title}>
      <div className="in">
        <div className="first-say"><h2>{words.kept.title}</h2></div>
        {base && <>
          <PlanModel key={base.id} corners={base.corners} high={base.high} holes={base.holes} other={other ?? null} name={words.keptName(base.as)} written={words.size(base.area)} letters={words.letters} metres={words.metres} label={words.laidPicture(named(base).name, base.corners.length, words.size(base.area), over ? named(over) : null)} />
          <p className="line" role="status">{(over ? words.laid(named(base), named(over)) : [rooms.length > 1 ? words.kept.more : words.kept.alone]).map((said) => <span key={said}>{words.keep(said)}</span>)}</p>
        </>}
        <ul aria-label={words.kept.list}>
          {rooms.map((room) => {
            const { id, as, day, corners, area, doubt } = room, [[left, right], [low, top]] = [span(0, room), span(1, room)];
            return (
              <li key={id}>
                <button type="button" aria-pressed={on.includes(id)} onClick={() => { const next = on.includes(id) ? on.filter((v) => v !== id) : [...on.slice(0, 1), id]; if (next.length) setPressed(next); }}>
                  <svg viewBox={[(left + right - most) / 2, (-low - top - most) / 2, most, most].join(" ")} aria-hidden="true"><path d={`M${corners.map(([x, y]) => `${x} ${-y}`).join("L")}Z`} /></svg>
                  <span><b>{words.keptName(as)}</b>{words.pause(words.keptName(as))}{words.size(area)}<small>{words.keep([words.kept.day(day), words.kept.paid(room), ...words.kept.looked(room), ...(doubt ? [words.kept.doubt] : [])].filter(Boolean).join(", "))}</small></span>
                </button>
                <button type="button" className="text-button" aria-label={`${words.keptName(as)} ${words.kept.remove}`} onClick={() => { setRemoved(room); change((now) => dropRoom(now, id)); }}>{words.kept.remove}</button>
              </li>
            );
          })}
        </ul>
        <div className="basis">
          {removed && <p key={removed.id} className="undo" role="status">{words.kept.removed(words.keptName(removed.as))} <button type="button" className="text-button" autoFocus onClick={() => { change((now) => keepRoom(now, removed, removed.as)); setRemoved(null); box.current!.focus({ preventScroll: true }); }}>{words.kept.undo}</button></p>}
          <p>{words.keep([...(over ? [words.laidRough()] : []), isSaved ? words.kept.only : words.kept.unsaved].join(" "))}</p>
        </div>
      </div>
    </section>
  );
}
