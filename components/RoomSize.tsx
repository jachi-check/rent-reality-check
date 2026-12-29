"use client";

import { useState } from "react";
import { drawCard, fonts } from "../lib/card.ts";
import { shareHash, type Money, type SizeRow } from "../lib/size.ts";
import { HOUSES, type House } from "../lib/types.ts";
import { count, HOUSE_NAMES, josa, pyeong, shortName, sizeLine } from "../lib/words.ts";

/** "1000에 50이면 봉천동은 18㎡" 문장이 곧 입력 칸이다. */
export function RoomSentence({ text, onText, money, onHouse, names, others, here, there, onHere, onThere, waiting }: {
  text: { deposit: string; rent: string }; onText: (next: { deposit?: string; rent?: string }, done?: boolean) => void;
  money: Money; onHouse: (house: House) => void;
  names: React.ReactNode; others: string[]; here: SizeRow; there: SizeRow; onHere: (name: string) => void; onThere: (name: string) => void; /** 아직 재지 못했으면 그 까닭 */ waiting: string | false;
}) {
  const wide = (value: string) => ({ width: `${Math.max(2, value.replace(".", "").length) * 0.65 + (value.includes(".") ? 0.36 : 0.1)}em` });
  const size = (row: SizeRow) => row.room ? <span className="size">{pyeong(row.room.area)}</span> : <span className="few">{waiting || `계약이 ${count(row.n)}이라 안 쟀어요`}</span>;
  // 고른 이름만큼만 넓게 한다
  const fit = (name: string) => ({ width: `calc(${([...shortName(name)].reduce((w, c) => w + (c === " " ? 0.25 : 0.84), 0)).toFixed(2)}em + 26px)` });
  return (
    <div className="say" role="group" aria-label="내 보증금과 월세, 견줄 동네">
      <p>
        <span className="num"><input id="room-deposit" type="number" inputMode="numeric" min={0} step={100} aria-label="보증금 (만 원)" style={wide(text.deposit)} value={text.deposit} onFocus={(e) => e.target.select()} onChange={(e) => onText({ deposit: e.target.value })} onBlur={() => onText({}, true)} /><small aria-hidden="true">보증금(만 원)</small></span>
        <span>에</span>{" "}
        <span className="num"><input id="room-rent" type="number" inputMode="decimal" min={1} step="any" aria-label="월세 (만 원)" style={wide(text.rent)} value={text.rent} onFocus={(e) => e.target.select()} onChange={(e) => onText({ rent: e.target.value })} onBlur={() => onText({}, true)} /><small aria-hidden="true">월세(만 원)</small></span>
        <span>이면</span>
        <select id="room-house" className="kind" aria-label="집 종류" value={money.house} onChange={(e) => onHouse(e.target.value as House)}>
          {HOUSES.map((h) => <option key={h} value={h}>{HOUSE_NAMES[h]}</option>)}
        </select>
      </p>
      <p className="mine"><select id="room-place" aria-label="보는 동네" style={fit(here.name)} value={here.name} onChange={(e) => onHere(e.target.value)}>{names}</select><span>{josa(here.name, "은", "는").slice(here.name.length)}</span> {size(here)}</p>
      <p><select id="room-there" aria-label="견줄 동네" style={fit(there.name)} value={there.name} onChange={(e) => onThere(e.target.value)}>{others.map((n) => <option key={n} value={n}>{n === there.name ? shortName(n) : n}</option>)}</select><span>{josa(there.name, "은", "는").slice(there.name.length)}</span> {size(there)}</p>
    </div>
  );
}

export type Sent = { src: string; text: string; copied: boolean };

/** 그림을 기기의 공유 창으로 보낸다. 공유 창이 없으면 글을 복사하고, 화면에 보여 줄 그림을 돌려준다. */
export async function sendPicture(blob: Blob, name: string, text: string): Promise<Sent | null> {
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return null;
    } catch (e) {
      // 공유 창을 그냥 닫은 것은 오류가 아니다
      if ((e as Error).name === "AbortError") return null;
    }
  }
  // http나 앱 안 브라우저에는 클립보드가 없다
  const copied = await (navigator.clipboard?.writeText(text).then(() => true, () => false) ?? false);
  return { src: URL.createObjectURL(blob), text, copied };
}
export const SentPicture = ({ sent, alt, height }: { sent: Sent; alt: string; height?: number }) => <>
  <p>{sent.copied ? "글과 주소를 복사했어요." : "아래 글을 길게 눌러 복사하세요."} 그림은 길게 누르거나 마우스 오른쪽 단추로 저장하세요. 주소에는 보증금과 월세가 들어 있어요.</p>
  {!sent.copied && <textarea className="message" readOnly aria-label="보낼 글" rows={4} value={sent.text} onFocus={(e) => e.target.select()} />}
  <img src={sent.src} alt={alt} width={240} height={height} />
</>;

/** 두 방 그림을 보낸다. 공유 창이 없으면 단추 아래에 그림을 보여 준다. */
export function SendRooms({ blocked, money, here, there, from }: { blocked: boolean; money: Money; here: SizeRow; there: SizeRow; from: string }) {
  const [card, setCard] = useState<Sent | null>(null);
  const [failed, setFailed] = useState(false);
  async function send() {
    const text = `${money.deposit}에 ${money.rent}이면 ${HOUSE_NAMES[money.house]} 방이 ${josa(here.name, "은", "는")} ${here.room!.area}㎡, ${josa(there.name, "은", "는")} ${there.room!.area}㎡래. 네 보증금이랑 월세도 넣어 봐.\n${location.origin}/${shareHash({ ...money, here: here.name, there: there.name })}`;
    setFailed(false);
    try {
      const sent = await sendPicture(await drawCard({ ...money, here, there, from, font: fonts() }), "같은 돈 다른 방.png", text);
      if (sent) setCard(sent);
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <button type="button" className="pick" disabled={blocked || !here.room || !there.room} onClick={send}>친구에게 그림 보내기</button>
      <div className="sent" role="status">
        {failed && <p>이 브라우저에서는 그림을 만들지 못했어요.</p>}
        {card && <SentPicture sent={card} alt={sizeLine(here, there)} height={300} />}
      </div>
    </>
  );
}
