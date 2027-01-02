"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { basisLineEn, contractCount, doubtEn, HOUSE_EN, keepEn, leadEn, leftOutEn, linkEn, linkName, money as wonEn, rankLineEn, rentLineEn, ROOM_WORDS_EN, roomSentence, SCAN_WORDS_EN, share, shortEn, sizeLineEn, weekEn, widerLineEn } from "../lib/en.ts";
import { RULER } from "../lib/flags.ts";
import { recall, remember } from "../lib/last.ts";
import { SMALL_COMPANY_CUT, YOUTH_LOAN_2027, YOUTH_LOAN_SOURCE, YOUTH_RATES } from "../lib/loan-facts.ts";
import { LONGEST } from "../lib/model-room.ts";
import { baseRoom, type BaseRoom, checkRoom, type RoomCheck } from "../lib/room.ts";
import { ENOUGH, flagDongs, isDong, rankOf, readShared, rentAt, type RentRow, RENTS, rivalOf, sizeOf, START_MONEY, type Mine, type Money, type Sized, type SizeRow } from "../lib/size.ts";
import { tradeoff, tradeoffLines } from "../lib/tradeoff.ts";
import type { House, Place } from "../lib/types.ts";
import { contractsFor, convertedRent, histogram, wolse } from "../lib/verdict.ts";
import type { Other } from "../lib/words.ts";
import { FirstRoom } from "./FirstRoom.tsx";
import { SeenRooms } from "./KeptRooms.tsx";
import { RentTableEn } from "./RentTableEn.tsx";
import { digitsOf, RoomSentenceEn, WonInput, type Paid } from "./RoomSizeEn.tsx";
import { ScanClip } from "./ScanClip.tsx";
import { Tape, type Mark } from "./Tape.tsx";
import { useBook } from "./useBook.ts";
import { useKept } from "./useKept.ts";

/** rent = 이 말로 방을 잴 때 쓸 월세(만 원). 동 하나를 말한 답이 아니면 null, counted = 비율을 낼 때 보증금을 맞췄는지 */
export type EnglishClaim = { id: string; place: string; rent: number | null; said: string; button: string; result: string; counted: string; detail: string; quote: string; model: string; week: string; hist: number[]; mark: Mark };
/** said = 이 동네를 말한 AI 답 수, claim = 이 동네 월세를 말한 가장 새 답 */
export type EnglishPlace = { name: string; place: Place; said: number; claim: EnglishClaim | null };
/** 계약 파일을 받기 전에 보여 줄 처음 화면. claim이 있으면 AI가 말한 월세로 잰 것이다. */
export type EnglishStart = { money: Money; claim: EnglishClaim | null; here: string; there: string | null; sizes: SizeRow[]; /** 처음 보여 주는 방 크기(m²)와, 그 크기로 잰 동네별 월세 */ area: number; rents: RentRow[]; hist: number[]; check: RoomCheck };

/** YOUTH_RATES와 같은 순서 */
const INCOMES = [20, 40, 60, 75].map((million) => `Up to ₩${million} million`);
/** 이보다 작으면 목록에 적힌 만 원 단위로 읽는다(원). 1000/50 → ₩10,000,000 / ₩500,000 */
const LEAST: Record<Paid, number> = { deposit: 100_000, rent: 10_000 };
const asListed = (which: Paid, won: number) => won > 0 && won < LEAST[which];
const textOf = (man: number) => String(Math.round(man * 10_000));
const textsOf = ({ deposit, rent }: Money): Record<Paid, string> => ({ deposit: textOf(deposit), rent: textOf(rent) });
const same = (a: Money, b: Money) => a.house === b.house && a.deposit === b.deposit && a.rent === b.rent;
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const LAST = "jachi-last-en";
const TAPE_NOTE = "70 on the tape is ₩700,000 a month, and the last bar holds everything from ₩1,200,000 up.";

/** 영어 화면의 월세. 순서와 셈은 한국어 월세 화면(RoomCheck.tsx)과 같다. children은 월세 줄자와 보증금 셈 사이에 들어간다. */
export function RoomCheckEn({ places, shown, picks, week, weeks, answers, collected, covers, asked, areaMax, source, start, children }: {
  places: EnglishPlace[];
  /** 방에 겹칠 동네. 계약 파일을 받기 전에도 월세를 밀 수 있게 미리 재 둔 것이다. */
  shown: Sized[];
  picks: EnglishClaim[];
  /** AI 답의 가장 새 주 */
  week: string;
  /** 모은 주를 다 적은 말 */
  weeks: string;
  /** 모은 AI 답 수 */
  answers: number;
  /** 그 답을 언제 모았는지 */
  collected: string;
  covers: string;
  /** 방 재는 방법을 알려 준 답이 몇 개인지 */
  asked: string;
  /** 계약 자료에 담긴 가장 넓은 방(m²) */
  areaMax: number; source: string; start: EnglishStart; children: React.ReactNode;
}) {
  const byName = useMemo(() => new Map(places.map((p) => [p.name, p])), [places]);
  const dongs = useMemo(() => places.filter((p) => isDong(p.place)).map((p) => p.name), [places]);
  const [here, setHere] = useState(byName.get(start.here)!);
  /** 고르지 않았으면 rivalOf가 고른다 */
  const [picked, setPicked] = useState(start.there);
  /** 월세 줄자에 내 월세 대신 올린 AI의 말 */
  const [claim, setClaim] = useState(start.claim);
  /** 그 말의 월세로 방까지 쟀으면 그 말. 구 단위로 말한 월세는 줄자에만 올린다 */
  const measured = claim?.rent ? claim : null;
  /** money는 지금 재는 돈, own은 직접 넣은 돈. AI가 말한 월세로 재는 동안에만 다르다. */
  const [{ money, own }, setPaid] = useState<{ money: Money; own: Money | null }>({ money: start.money, own: null });
  const [text, setText] = useState<Record<Paid, string>>(textsOf(start.money));
  const [area, setArea] = useState("");
  /** /en/scan에서 잰 방. 칸의 숫자가 이 넓이면 본 방이 아니라 내 방이다. */
  const [myRoom, setMyRoom] = useState<Mine | null>(null);
  /** 월세 줄자에서 넓이를 바꾼 방. 바탕 방이 바뀌면 그 방의 넓이로 돌아간다. */
  const [grown, setGrown] = useState<{ of: BaseRoom; area: number } | null>(null);
  const { file, load } = useBook();
  const { rooms: scans } = useKept();
  /** 주소로 받은 방을 다 읽었는지, 읽은 주소의 # 뒤 */
  const [ready, setReady] = useState(false);
  const opened = useRef("");

  // 들어올 때 한 번만 본다
  useEffect(() => {
    // 열려 있는 탭에 받은 주소를 붙여 넣으면 화면을 새로 열지 않고 # 뒤만 바뀐다
    opened.current = location.hash;
    const follow = () => { if (location.hash !== opened.current && readShared(location.hash)) location.reload(); };
    addEventListener("hashchange", follow);
    const placeOf = (name?: string) => places.find((p) => linkName(p.name) === name);
    const sent = readShared(opened.current), last = recall(LAST), typed = restored();
    // 주소에 적힌 방, 이 화면에서 바꾼 값, 이 탭에서 재던 방의 차례로 본다
    const shared = placeOf(sent?.here) ? sent : typed.changed ? null : last, [asked, other] = [placeOf(shared?.here), placeOf(shared?.there)];
    if (shared && asked) {
      setHere(asked);
      pay({ house: shared.house, deposit: shared.deposit, rent: shared.rent });
      setText(textsOf(shared));
      setPicked(other && other !== asked && dongs.includes(other.name) ? other.name : null);
      // 월세는 첫 화면 아래에 있어서, 방이 적힌 주소로 왔으면 거기로 내려간다. 새로 고쳐서 되찾은 자리는 그대로 둔다
      if (shared === sent && scrollY === 0) document.getElementById("rents")!.scrollIntoView();
    } else restore(typed);
    const mine = (shared ?? last)?.mine;
    setMyRoom(mine ?? null);
    setArea((shared !== sent && typed.area) || String(mine?.area ?? ""));
    setReady(true);
    return () => removeEventListener("hashchange", follow);
  }, []);
  /** 화면이 준비되기 전에 바꾼 값과, 뒤로 가기로 브라우저가 되살린 값을 이어받는다. */
  function restored() {
    const typed = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement).value;
    const at = typed("room-place"), house = typed("room-house") as House, deposit = digitsOf(typed("room-deposit")), rent = digitsOf(typed("room-rent"));
    const paid = house !== start.money.house || deposit !== text.deposit || rent !== text.rent;
    return { at, there: typed("room-there"), house, deposit, rent, area: typed("room-area"), paid, changed: paid || at !== start.here };
  }
  function restore(typed: ReturnType<typeof restored>) {
    if (typed.at !== start.here) moveTo(byName.get(typed.at)!);
    if (typed.paid) {
      pay({ house: typed.house });
      write("deposit", typed.deposit);
      write("rent", typed.rent);
    }
    if (![there.name, typed.at].includes(typed.there)) compare(typed.there);
  }

  const atStart = same(money, start.money);
  const heard = Number(area) > 0 ? Number(area) : null;
  const scanned = heard !== null && heard === myRoom?.area ? myRoom : null;
  const mineName = scanned ? "Your room" : "The room you saw";
  /** 동네 방을 겹칠 방과 그 이름. 고르는 규칙은 한국어 월세 화면과 같다 */
  const base = useMemo(() => baseRoom(heard, scans), [heard, scans]), baseName = heard !== null ? mineName : base.as === "home" || typeof base.as === "number" ? SCAN_WORDS_EN.keptName(base.as) : SCAN_WORDS_EN.example.mine;
  const byScan = scanned !== null || (heard === null && base.as !== "sample"), size = grown?.of === base ? grown.area : base.area;
  const doubt = (heard === null ? base : scanned)?.doubt ? doubtEn(baseName) : "";
  // AI가 말한 월세로 재는 동안에도 직접 넣은 돈을 들고 간다. 견줄 동네를 고르지 않았으면 동네 이름 자리에 "-"를 적는다
  const paid = own ?? money, carried = linkEn({ ...paid, here: here.name, there: picked ?? "-", ...(scanned && { mine: scanned }) }, ""), toScan = `/en/scan${carried}`;
  useEffect(() => {
    if (!ready) return;
    remember(LAST, same(paid, start.money) && here.name === start.here && picked === start.there && !scanned ? "" : carried);
    // 주소에 방이 적혀 있으면 지금 재는 방으로 고쳐 둔다. 두면 새로 고칠 때 앞의 방으로 돌아간다
    if (!readShared(location.hash)) return;
    history.replaceState(null, "", carried);
    opened.current = location.hash;
  }, [ready, carried]);
  const needsBook = !atStart || here.name !== start.here || heard !== null || size !== start.area;
  useEffect(() => {
    if (needsBook) void load();
  }, [needsBook]);
  const contracts = useMemo(() => (file.state === "ready" ? new Map(places.map((p) => [p.name, wolse(contractsFor(file.book, p.place))])) : null), [file, places]);
  const sizes = useMemo((): SizeRow[] | null => {
    if (contracts) return places.map((p) => ({ name: p.name, ...sizeOf(contracts.get(p.name)!, money) }));
    if (atStart) return start.sizes;
    const at = money.house === START_MONEY.house && money.deposit === START_MONEY.deposit ? RENTS.indexOf(money.rent) : -1;
    return at < 0 ? null : shown.map(({ name, by }) => ({ name, ...by[at]! }));
  }, [contracts, places, shown, money, atStart, start]);
  const rowOf = (name: string) => sizes?.find((r) => r.name === name);
  // 그림에 없는 동네를 골랐으면 맨 앞에 세운다
  const castOf = (name: string) => (shown.some((s) => s.name === name) ? shown.map((s) => s.name) : [name, ...shown.map((s) => s.name).slice(0, -1)]), rowsOf = (names: string[]) => names.flatMap((name) => rowOf(name) ?? []);
  const cast = castOf(here.name), rows = rowsOf(cast);
  const found = picked ? rowOf(picked) : rivalOf(rows, here.name, start.here) ?? rows.find((r) => r.name !== here.name);
  const waiting = !rowOf(here.name) || !found;
  const spot = (name: string) => ({ n: 0, room: null, ...rowOf(name), name, said: byName.get(name)!.said });
  const mine = spot(here.name), there = spot(found?.name ?? picked ?? cast.find((name) => name !== here.name)!);

  // 재는 동안에는 앞서 잰 그림을 남긴다
  const now = { rows: rowsOf(castOf(there.name)), there, basis: basisLineEn(money, there) }, drawing = useRef(now);
  useEffect(() => { if (!waiting) drawing.current = now; });
  const drawn = waiting ? drawing.current : now;

  const flags = useMemo(() => flagDongs(start.rents, shown.map((s) => s.name)), [start, shown]), flagged = flags.includes(here.name) ? flags : [...flags, here.name];
  const rents = size === start.area && money.house === START_MONEY.house ? start.rents.filter((r) => flagged.includes(r.name)) : contracts && flagged.map((name): RentRow => ({ name, ...rentAt(contracts.get(name)!, money.house, size) }));
  const rent = rents?.find((r) => r.name === here.name), hung = useRef(rents);
  useEffect(() => { if (rents) hung.current = rents; });

  function moveTo(place: EnglishPlace) {
    setHere(place);
    setClaim(null);
    if (measured || picked === place.name) setPicked(null);
  }
  function compare(name: string) {
    // 보던 동네를 겹치면 두 동네가 자리를 바꾼다
    if (name === here.name) setHere(byName.get(there.name)!);
    setPicked(name);
    setClaim(null);
  }
  function pay(next: Partial<Money>) {
    setPaid(({ money }) => ({ money: { ...money, ...next }, own: { ...money, ...next } }));
    if (measured) setPicked(null);
    setClaim(null);
  }
  /** 보던 동네와 AI가 월세를 말한 동네를 그 월세로 다시 잰다. 한 번 더 누르면 직접 넣은 돈으로 돌아온다. 보증금은 말하지 않은 답이 많아 처음 화면의 보증금으로 둔다. */
  function measure(c: EnglishClaim) {
    const again = c.id === claim?.id;
    const next = again ? own ?? money : { ...money, deposit: START_MONEY.deposit, rent: c.rent! };
    if (!again) setPicked(c.place === here.name ? null : c.place);
    setPaid({ money: next, own });
    setText(textsOf(next));
    setClaim(again ? null : c);
  }
  /** 구나 서울 전체를 말한 월세는 방을 재지 않고 줄자에만 올린다. */
  function putOnTape(c: EnglishClaim) {
    const place = byName.get(c.place);
    if (place) moveTo(place);
    setClaim(c.id === claim?.id ? null : c);
  }
  /** 지우고 다시 쓰는 동안에는 마지막 금액으로 잰다. */
  function write(which: Paid, digits: string) {
    setText((now) => ({ ...now, [which]: digits }));
    const won = Number(digits);
    if (digits !== "" && !asListed(which, won) && (won > 0 || which === "deposit")) pay({ [which]: won / 10_000 });
  }
  /** 칸을 떠나면 목록처럼 짧게 적은 금액은 원으로 풀고, 비운 칸은 마지막 금액으로 되돌린다. */
  function leave(which: Paid) {
    const won = Number(text[which]);
    if (asListed(which, won)) write(which, textOf(won));
    else setText((now) => ({ ...now, [which]: textOf(money[which]) }));
  }
  const listed = (["deposit", "rent"] as const).map((which) => (asListed(which, Number(text[which])) ? Number(text[which]) : null)).find((v) => v !== null);
  const noRent = text.rent !== "" && Number(text.rent) === 0;

  const near = contracts?.get(here.name);
  const check = near ? checkRoom(near, { place: here.name, ...money, area: heard }) : atStart && here.name === start.here ? start.check : null;
  const converted = convertedRent(money);
  const onTape: { hist: number[]; mark: Mark; result: string; detail: string; caption: string } = claim
    ? { ...claim, caption: `Red bars are contracts ${"at" in claim.mark ? "at or below the amount" : "in the range"} the AI named. ${TAPE_NOTE}` }
    : {
      hist: near ? histogram(near.map(convertedRent)) : check ? start.hist : [],
      mark: { at: converted, below: true, label: `This rent ${wonEn(converted)}`, note: money.deposit === 1000 ? undefined : `${wonEn(money.rent)} moved to a ₩10M deposit` },
      result: check?.kind === "share" ? `That is ${check.below.toLocaleString("en-US")} of ${contractCount(check.n)} in ${here.name}.` : check ? roomSentence(here.name, check) : file.state === "error" ? "The contracts did not load, so nothing was compared yet." : `Loading the contracts in ${shortEn(here.name)}.`,
      detail: check?.kind === "share" ? `Every contract is moved to a ₩10,000,000 deposit before comparing. Moved the same way, this rent is ${wonEn(check.converted)} a month, and the middle rent here is ${wonEn(check.median)}.` : "",
      caption: `Black bars are contracts cheaper than this rent. Grey bars are the rest. ${TAPE_NOTE}`,
    };
  const told = claim ?? here.claim;
  const byDong = picks.filter((c) => c.rent !== null);
  const byArea = picks.filter((c) => c.rent === null);
  const [a, b] = [shortEn(here.name), shortEn(there.name)];
  const rank = waiting || !(contracts || atStart) ? null : rankOf(sizes!.filter((r) => dongs.includes(r.name)), here.name);
  // 두 동네가 왜 나왔는지. 직접 고른 동네는 말하지 않는다
  const why = waiting ? "" : [
    !rank && here.name === start.here && `${a} is the neighborhood AIs named most.`,
    picked === null && there.room && (there.name === start.here ? `${b} is the neighborhood AIs named most.`
      : `${b} has the largest rooms for this money of the ${cast.length} neighborhoods above${rows.some((r) => r.room && r.name !== here.name && r.room.area > there.room!.area) ? `, counting only the ones with ${ENOUGH} or more of these contracts` : ""}.`),
  ].filter(Boolean).join(" ");
  const heading = claim ? `An AI named ${claim.said} for ${shortEn(claim.place)}` : check?.kind === "share" ? `${share(check.share)} of contracts in ${a} are cheaper than this rent` : check ? `Too few contracts in ${a} to give a share` : "Is this rent high?";

  const wider = check?.kind === "share" ? check.size : null;
  const areaLine = heard === null ? null
    : heard > areaMax ? keepEn(`The contracts only cover rooms up to ${areaMax} m², so this one was not compared.${heard > LONGEST ** 2 ? ` The drawing also stops at ${LONGEST} m a side.` : ""}`)
    : wider ? keepEn(`${wider.wider === 0 ? "None" : wider.wider === wider.n ? "All" : wider.wider.toLocaleString("en-US")} of the ${wider.n.toLocaleString("en-US")} rooms rented in ${a} for the same money are larger than ${scanned ? "yours" : "the one you saw"}.`)
    : !contracts ? "The count appears once the contracts load."
    : keepEn(`${a} has too few reported contracts for this money, so this was not compared.`);

  const askedFor = <p className="source"><span className="clause">Weekly AI answers, {weeks}.</span> <a href={source}>Source: GenRank.com</a></p>;
  const late = waiting && (file.state === "error" ? "The reported contracts did not load." : "Looking up the reported contracts.");
  const slow = <div className="notice" role="status"><b>Loading the contracts</b><p>The connection is slow. The rents appear as soon as the file arrives.</p></div>;
  const failed = <div className="notice" role="alert"><b>The contracts did not load</b><p>Check your connection and try again. The room size is still here.</p><button type="button" className="pick" onClick={load}>Try again</button></div>;

  return (
    <>
      <RentTableEn base={{ ...base, name: baseName }} area={size} most={areaMax} top={RULER[money.house]} rows={rents ?? (file.state === "error" ? null : hung.current) ?? []} here={here.name} late={!rents && file.state === "slow"}
        value={!rent ? (file.state === "error" ? "didn’t load" : "is being measured") : rent.rent ? ROOM_WORDS_EN.table.rent(Math.round(rent.rent.mid)) : ROOM_WORDS_EN.table.none}
        basis={rent ? <p>{keepEn(rentLineEn(money.house, size, rent))}</p> : file.state === "error" ? failed : file.state === "slow" ? slow : <p>Looking for rooms of this size in the reported contracts.</p>}
        note={byScan ? `A scan leaves out the bathroom, and contracts count it. Add about that much.${doubt && ` ${doubt}`}` : undefined}
        onArea={(area) => setGrown({ of: base, area })} onPlace={(name) => { moveTo(byName.get(name)!); if (name !== there.name) setPicked(there.name); }}
        source={<><p>{keepEn(`These are the ${flags.length} neighborhoods that ${answers} AI answers named most, among those with plenty of contracts near ${start.area} m².`)}</p>{askedFor}</>}
        seen={<SeenRooms words={ROOM_WORDS_EN} kept={SCAN_WORDS_EN} rooms={scans} href={`/en/scan?kept${carried}`} />}>
        {/* /en/scan에만 붙는 헤더가 있어서 Link가 아니라 문서를 새로 받는다 */}
        <a className="pick main" href={toScan}>{scanned || scans.length > 0 ? "Scan again" : "Scan my room"}</a>
        <p>Turn around once and AI draws your floor plan.</p>
        <ScanClip words={ROOM_WORDS_EN.clip} />
      </RentTableEn>
      <FirstRoom words={ROOM_WORDS_EN} dongs={drawn.rows} here={drawn.there} base={{ ...base, name: baseName }} rent={money.rent} basis={`${drawn.basis}${byScan ? ` ${leftOutEn(baseName)}` : ""}`} line={late || widerLineEn(there, { label: baseName, area: base.area, mine: true })} doubt={(areaLine || doubt) && <>{areaLine} {doubt && <>{keepEn(doubt)} <a href={toScan}>Measure again</a></>}</>} most={Math.max(...shown.flatMap(({ by }) => by.map(({ room }) => room?.area ?? 0)))}
        onPlace={compare} onRent={(rent) => { write("rent", textOf(rent)); compare(there.name); }}
        source={<><p><a href="#mine">Change the deposit or house type</a></p><p>{`These ${shown.length}, picked from ${answers} AI answers, have enough contracts to measure.`}</p>{askedFor}</>} />

      <section className="in section tune" id="mine">
        <div className="tune-say" onFocus={() => void load()}>
          <h2>Try your own deposit and rent</h2>
          <p className="read">{keepEn(`Asked for good places to live alone, AIs named ${a} in ${mine.said} of ${answers} answers.`)}{!waiting && (there.room?.area ?? 0) > (mine.room?.area ?? Infinity) && ` ${keepEn(`${b} came up in ${there.said}, and its rooms are larger.`)}`} {noRent ? "Only rooms with a monthly rent are measured. Type a rent above ₩0." : measured ? "Put in your own deposit and rent." : "Change anything underlined."}</p>
          {askedFor}
          <RoomSentenceEn text={text} onText={write} onLeave={leave} house={money.house} onHouse={(house) => pay({ house })} here={mine} there={there} waiting={waiting && file.state !== "error"}
            names={places.map((p) => p.name)} others={dongs.filter((n) => n !== here.name)} onHere={(name) => moveTo(byName.get(name)!)} onThere={compare} />
          <div className="field heard">
            <label htmlFor="room-area">Size of a room you saw (m²)</label>
            <input id="room-area" type="number" placeholder="e.g. 20" inputMode="decimal" min={1} max={areaMax} step="any" value={area} onChange={(e) => setArea(e.target.value)} />
            <p role="status">{areaLine ?? "Type a size and the rooms above change to match it."}{scanned && doubt && ` ${doubt}`}</p>
          </div>
        </div>
        <div className="tune-result">
          {needsBook && file.state === "slow" && <div className="notice" role="status"><b>Loading the contracts</b><p>The connection is slow. The rooms are measured as soon as the file arrives.</p></div>}
          {needsBook && file.state === "error" && (
            <div className="notice" role="alert">
              <b>The contracts did not load</b>
              <p>Check your connection and try again. The numbers you typed are still here.</p>
              <button type="button" className="pick" onClick={load}>Try again</button>
            </div>
          )}
          <p className="result" aria-live="polite">
            {noRent ? `Only rooms with a monthly rent are measured here. The sizes are still for ${wonEn(money.rent)} a month.`
              : listed ? `Korean listings write amounts in units of ₩10,000, so ${listed} is read as ${wonEn(listed)}.`
              : waiting ? (file.state === "error" ? "The sizes appear once the contracts load." : "Looking for rooms rented for the same money.")
              : keepEn(sizeLineEn({ ...mine, name: a }, { ...there, name: b }))}
          </p>
          {!waiting && check?.kind === "share" && check.same && <p className="read"><b>{keepEn(`${share(check.same.share)} of all ${check.same.n.toLocaleString("en-US")} ${HOUSE_EN[check.same.house].toLowerCase()} contracts in ${a} are cheaper than this rent.`)}</b></p>}
          {rank && <p className="read">{keepEn(rankLineEn(a, rank, here.name === start.here))}</p>}
          <p className="note" role="status">
            {measured && own && !same(own, money) ? `Press the same button again to go back to ${wonEn(own.deposit)} and ${wonEn(own.rent)} a month.`
              : <>You can also <a href="#assistant">ask the assistant</a>.</>}
          </p>
        </div>
        <div className="tune-told">
          {byDong.length > 0 && (
            // 못 받은 뒤에는 단추 위에 있는 마우스가 다시 받기를 되풀이하지 않게 한다
            <div role="group" aria-labelledby="told-title" onPointerEnter={() => { if (file.state === "none") void load(); }}>
              <h3 id="told-title">Measure a rent an AI named{byDong[0]!.week !== week && ` in the week of ${weekEn(byDong[0]!.week)}`}</h3>
              <ul className="picks told">
                {byDong.map((c) => (
                  <li key={c.id}><button type="button" className="pick" aria-pressed={c.id === claim?.id} onClick={() => measure(c)}>{keepEn(shortEn(c.place))} <span>{c.button}</span></button></li>
                ))}
              </ul>
            </div>
          )}
          {measured && <p className="read">{keepEn(leadEn(measured.place, measured.rent!, "from" in measured.mark ? measured.button : null))}</p>}
          {byDong.length > 0 && <p className="source">{measured?.model ?? "AI answers"}, week of <time>{(measured ?? byDong[0]!).week}</time>. <a href={source}>Source: GenRank.com</a></p>}
          {measured ? <p className="read"><b>{keepEn(measured.result)}</b> {measured.counted}</p> : why && <p className="read">{keepEn(why)}</p>}
        </div>
        <div className="tune-from">
          <p className="read">{asked} <a className="clause" href="/ask">What they said to check (in Korean)</a></p>
          <details className="fold">
            <summary>Which contracts and answers are used</summary>
            <p className="note">{covers} What you type here stays in this browser. <a className="clause" href="#counts">How it counts</a></p>
            <p className="note">{collected} <span className="clause">Source: <a href={source}>GenRank.com</a></span></p>
          </details>
        </div>
      </section>

      <section className="price">
        <div className="in section">
          <h2>{keepEn(heading)}</h2>
        </div>
        <Tape key={claim?.id ?? here.name} hist={onTape.hist} mark={onTape.mark} summary={`${heading}. ${onTape.result}`} caption={onTape.caption} />
        <div className="in">
          <p className="price-result">{keepEn(onTape.result)}</p>
          {onTape.detail && <p className="read">{keepEn(onTape.detail)}</p>}
          <div className="asked">
            {told ? (
              <>
                <p className="read">{told.model} named {told.said} for {keepEn(told.place)}. Its words, in Korean:</p>
                <blockquote className="quote read" lang="ko">“{told.quote}”</blockquote>
                <p className="source">Answer from the week of <time>{told.week}</time>. <a href={source}>Source: GenRank.com</a></p>
              </>
            ) : <><p className="read">None of the {answers} AI answers named a rent for {keepEn(a)}.</p>{askedFor}</>}
          </div>
          {byArea.length > 0 && <>
            <h3>Put a rent an AI named for a wider area on the tape</h3>
            <ul className="picks">
              {byArea.map((c) => (
                <li key={c.id}>
                  <button type="button" className="pick" aria-pressed={c.id === claim?.id} onClick={() => putOnTape(c)}>{keepEn(shortEn(c.place))} {c.button}</button>
                </li>
              ))}
            </ul>
            <p className="source">AI answers, week of <time>{byArea[0]!.week}</time>. <a href={source}>Source: GenRank.com</a></p>
          </>}
        </div>
      </section>
      {children}
      <Raise money={money} />
    </>
  );
}

/** 맨 위에 넣은 돈에서 보증금을 올려 볼 때 */
function Raise({ money }: { money: Money }) {
  const [target, setTarget] = useState("50000000");
  const [income, setIncome] = useState(1);
  const [smallCompany, setSmallCompany] = useState(false);
  const [result, detail] = tradeoffLines(tradeoff({ ...money, cash: money.deposit, newDeposit: Number(target) / 10_000, income, smallCompany }));
  return (
    <section className="in section" id="deposit">
      <h2>What if you raise the deposit?</h2>
      <p className="read">In Seoul a bigger deposit usually means a lower rent. The youth Beotimmok loan (버팀목) lends money for that deposit from a public housing fund, mainly to renters aged 19 to 34. This adds the loan interest to the new rent, so you can see the whole month.</p>
      <p className="read">The government <a href={YOUTH_LOAN_2027.source}>said on December 22, 2026</a> that the age limit will rise to {YOUTH_LOAN_2027.age} in 2027. We haven’t found a start date yet.</p>
      <p className="read">Starting from the money you set above: {wonEn(money.deposit)} deposit, {wonEn(money.rent)} a month, {HOUSE_EN[money.house].toLowerCase()}.</p>
      <fieldset className="fields" aria-label="Deposit and loan">
        <div className="field">
          <label htmlFor="new-deposit">New deposit</label>
          <WonInput id="new-deposit" value={target} onChange={setTarget} />
        </div>
        <div className="field">
          <label htmlFor="income">Yearly income, with your spouse’s</label>
          <select id="income" value={income} onChange={(e) => setIncome(Number(e.target.value))}>
            {YOUTH_RATES.map((r, i) => <option key={r.income} value={i}>{INCOMES[i]}, {r.ratePercent}% a year</option>)}
          </select>
        </div>
        <label className="check">
          <input type="checkbox" checked={smallCompany} onChange={(e) => setSmallCompany(e.target.checked)} />
          <span>I work at a small or medium-sized company ({SMALL_COMPANY_CUT} points less)</span>
        </label>
      </fieldset>
      <p className="result" aria-live="polite">{result}</p>
      <p className="read">{detail}</p>
      <p className="read note">An estimate from the average Seoul conversion rate and the <a href={YOUTH_LOAN_SOURCE}>published loan rates</a>. The landlord decides the real rent, and this does not check whether you can get the loan.</p>
    </section>
  );
}
