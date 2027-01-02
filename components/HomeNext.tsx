"use client";

import { useEffect } from "react";
import { NEXT_WORDS } from "../lib/questions.ts";
import { ROOM_WORDS, SCAN_WORDS } from "../lib/words.ts";
import { CopyMessage } from "./CopyMessage.tsx";
import { SeenRooms } from "./KeptRooms.tsx";
import { useKept } from "./useKept.ts";

/** 찍어서 남겨 둔 방이 있으면 첫 화면에서 바로 이어 본다 */
export function HomeRooms() {
  const { rooms } = useKept();
  // 월세 화면이 첫 화면이던 때에 보낸 주소는 월세 화면으로 잇는다
  useEffect(() => { if (location.hash || new URLSearchParams(location.search).has("n")) location.replace(`/rent${location.search}${location.hash}`); }, []);
  return rooms.length > 0 && <section className="in home-rooms"><SeenRooms words={ROOM_WORDS} kept={SCAN_WORDS} rooms={rooms} href="/scan?kept" /></section>;
}

/** 방에서 안 보이는 것을 중개사에게 묻는 글 */
export function AskBroker() {
  const message = NEXT_WORDS.message(null);
  return (
    <div className="letter">
      <p>{message}</p>
      <CopyMessage words={NEXT_WORDS} message={message} />
    </div>
  );
}
