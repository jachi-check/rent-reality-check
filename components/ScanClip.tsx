"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomWords } from "../lib/words.ts";

/** 방을 찍으면 무엇이 나오는지 보여 주는 짧은 영상. PC에서만 보이고, 휴대폰에서는 파일을 받지 않는다. */
export function ScanClip({ words: { src, still, drawn, play, stop } }: { words: RoomWords["clip"] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [isPlaying, setPlaying] = useState(false);
  // 브라우저가 막으면 멈춘 그림으로 둔다
  const start = () => void video.current!.play().catch(() => {});
  useEffect(() => { if (matchMedia("(min-width: 1000px) and (prefers-reduced-motion: no-preference)").matches) start(); }, []);
  return (
    <figure className="clip" style={{ "--still": `url(${still})` } as React.CSSProperties}>
      <video ref={video} src={src} preload="none" muted loop playsInline aria-hidden="true" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button type="button" aria-label={isPlaying ? stop : play} onClick={() => (isPlaying ? video.current!.pause() : start())}>
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d={isPlaying ? "M2 1h3v10H2zM7 1h3v10H7z" : "M2 1l9 5-9 5z"} /></svg>
      </button>
      <figcaption>{drawn}</figcaption>
    </figure>
  );
}
