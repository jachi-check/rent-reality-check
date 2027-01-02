"use client";

import { useEffect, useRef, useState } from "react";
import { facing, FOCAL, LOOK, nearest, PEEK, spotOn, yawTo } from "../lib/look.ts";
import { rotation, type Vec } from "../lib/scan/pose.ts";
import { useGlide } from "./FirstRoom.tsx";

/** 방의 한 자리에 붙는 이름표. tip은 그 자리에서 할 일, quote는 AI가 한 말과 그 출처다. */
export type LookTag = { id: string; name: string; at: Vec; count: string; tip: string; quote: React.ReactNode };
export type LookWords = { view: string; drag: string; turn: string; spots: string };

const FACES = { n: "", e: "rotateY(-90deg)", s: "rotateY(180deg)", w: "rotateY(90deg)", u: "rotateX(-90deg)", d: "rotateX(90deg)" };

/** 방 가운데에 서서 둘러보는 그림. 옆으로 밀거나 휴대폰을 돌리면 돌아가고, 확인할 것이 제자리에 붙어 있다. */
export function LookRoom({ words, tags }: { words: LookWords; tags: LookTag[] }) {
  const [picked, setPicked] = useState(tags[0]!.id), [aim, setAim] = useState(LOOK), [isTurning, setTurning] = useState(false), [isNew, setNew] = useState(true);
  const yaw = useGlide(aim.yaw), pitch = useGlide(aim.pitch), box = useRef<HTMLDivElement>(null), grip = useRef<{ x: number; y: number } | null>(null), names = useRef<HTMLDivElement>(null);
  /** 방을 돌리는 중이면 화면 가운데에 온 이름표가 골라진다 */
  const [isLed, setLed] = useState(false), seen = isLed ? facing(yaw, pitch, tags) : undefined;
  if (seen && seen.id !== picked) setPicked(seen.id);
  const tag = tags.find(({ id }) => id === picked)!;
  /** 비추는 쪽의 이름표를 고른다 */
  const turn = (by: number, up = 0) => { setNew(false); setLed(true); setAim((a) => ({ yaw: a.yaw + by, pitch: Math.max(-28, Math.min(24, a.pitch + up)) })); };
  const show = ({ id, at }: LookTag) => { setNew(false); setLed(false); setPicked(id); setAim((a) => ({ yaw: nearest(a.yaw, yawTo(at)), pitch: LOOK.pitch })); };

  // 처음에 한 번 옆을 돌아봤다 온다. 그 사이에 밀거나 눌렀으면 그대로 둔다
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const go = setTimeout(() => setAim((a) => (a === LOOK ? PEEK : a)), 1200), back = setTimeout(() => setAim((a) => (a === PEEK ? LOOK : a)), 2600);
    return () => { clearTimeout(go); clearTimeout(back); };
  }, []);
  // 허락을 묻지 않는 휴대폰에서는 몸을 돌린 만큼 방도 돈다
  useEffect(() => {
    let last: number | null = null;
    const feel = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (alpha === null || beta === null || gamma === null) return;
      const [x, y] = rotation(alpha, beta, gamma).ahead;
      // 바닥에 눕혀 둔 휴대폰은 향한 쪽이 없다
      if (Math.hypot(x, y) < 0.35) { last = null; return; }
      const now = (Math.atan2(x, y) * 180) / Math.PI, by = last === null ? 0 : nearest(last, now) - last;
      if (last !== null && Math.abs(by) < 0.2) return;
      last = now;
      if (by === 0 || box.current!.getBoundingClientRect().bottom < 0) return;
      setTurning(true);
      turn(by);
    };
    addEventListener("deviceorientation", feel);
    return () => removeEventListener("deviceorientation", feel);
  }, []);
  useEffect(() => {
    const row = names.current!, on = row.querySelector<HTMLElement>("[aria-pressed=true]")!;
    row.scrollTo({ left: on.offsetLeft - 18 });
  }, [picked]);

  return (
    <>
      <div className="look" ref={box} role="group" aria-label={words.view}
        onPointerDown={(e) => { grip.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          if (!grip.current) return;
          // 가운데의 그림이 손가락을 따라오는 만큼
          const k = 5730 / (FOCAL * e.currentTarget.clientHeight);
          turn((grip.current.x - e.clientX) * k, e.pointerType === "mouse" ? (e.clientY - grip.current.y) * k : 0);
          grip.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}>
        <div className="cube" style={{ transform: `translateZ(${FOCAL}cqh) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)` }}>
          {Object.entries(FACES).map(([name, face]) => <img key={name} src={`/look/${name}.webp`} width={1010} height={1010} alt="" draggable={false} style={{ transform: `${face} translateZ(-500px)` }} />)}
        </div>
        {tags.map((t) => {
          // 가운데에서 벗어난 이름표는 화면 끝에서 잘리므로 골랐다는 표시를 뺀다
          const on = spotOn(yaw, pitch, t.at), isOn = isLed ? seen?.id === t.id : t.id === picked;
          return on && (
            <button key={t.id} type="button" className={`look-tag${isOn ? " on" : ""}${t.at[2] > 0.8 ? " hang" : ""}`} tabIndex={-1} style={{ left: `calc(50% + ${on[0].toFixed(2)}cqh)`, top: `calc(50% + ${on[1].toFixed(2)}cqh)` }}
              onPointerDown={(e) => e.stopPropagation()} onClick={() => { setNew(false); setLed(false); setPicked(t.id); }}>
              <span>{t.name}<small>{t.count}</small></span>
            </button>
          );
        })}
        {(isNew || isTurning) && <p className="look-hint" aria-hidden="true">{isTurning ? words.turn : words.drag}</p>}
      </div>
      <div className="dongs look-names" role="group" aria-label={words.spots} ref={names}>
        {tags.map((t) => <button key={t.id} type="button" aria-pressed={t.id === picked} onClick={() => show(t)}>{t.name}</button>)}
      </div>
      <div className="look-say" role="status"><p>{tag.tip}</p>{tag.quote}</div>
    </>
  );
}
