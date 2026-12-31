import { useId, useMemo, useRef, useState } from "react";
import { badgeTops, badgeWide, drawPlan, layPlan, type Over, type PlanHole, type Points, type Shape } from "../lib/model-room.ts";

const Shapes = ({ of }: { of: Shape[] }) => of.map((s, i) => <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.line} strokeWidth={s.width} />);

/** 평면도대로 세운 방. 옆으로 밀면 한 바퀴 돌아간다. */
export function PlanModel({ corners, high, holes, bed, most, other, label, name, written, letters, metres, children }: {
  corners: Points; high: number; holes: PlanHole[];
  /** 침대의 머리를 댈 벽의 번호. 그 벽이 시작하는 구석에 놓는다. */
  bed?: number;
  /** 겹칠 수 있는 가장 큰 방. 견줄 방을 바꿔도 이 방의 크기가 달라 보이지 않게 그림 틀을 여기에 맞춘다. */
  most?: Points;
  /** 겹쳐 볼 방과, 큰 방에 다는 이름표. 모서리는 corners와 같은 자리에서 잰 것이다. */
  other: (Over & { label: string }) | null;
  /** 그림을 못 보는 사람에게 읽어 줄 말 */
  label: string;
  /** 바닥에 눕힐 방의 이름과 넓이, 그 글자의 크기(cm). 이름이 없으면 children을 눕힌다. */
  name?: string; written: string; letters?: { mine: number; size: number };
  /** 벽의 길이(m)를 적는 말. 없으면 적지 않는다. */
  metres?: (long: number) => string;
  /** 글자 대신 바닥에 눕힐 것. 단위는 cm다. */
  children?: React.ReactNode;
}) {
  const plan = useMemo(() => layPlan(corners, high, holes), [corners, high, holes]);
  const [spin, setSpin] = useState(0), clip = useId();
  const grip = useRef<{ x: number; spin: number } | null>(null);
  const drawn = drawPlan(plan, plan.turn + spin, other, written, name && letters ? { name, cm: letters.mine } : null, { bed, most }), { frame, behind, slab, planks, ground, apart, walls, inside, onWalls, text, corner, lengths } = drawn;
  const [left, top] = corner ?? [0, 0];
  const badge = `max(-34px, min(${badgeTops(drawn, other?.label ?? "").map((spots) => `max(${spots.map(({ share, px }) => `${(share * 100).toFixed(2)}% - ${px.toFixed(1)}px`).join(", ")})`).join(", ")}))`;
  return (
    <div className="stage">
      <div className="model" style={{ "--wide": frame.w / frame.h } as React.CSSProperties}
        onPointerDown={(e) => { grip.current = { x: e.clientX, spin }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (grip.current) setSpin(grip.current.spin - (e.clientX - grip.current.x) * 0.45); }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}>
        <svg viewBox={[frame.x, frame.y, frame.w, frame.h].map((n) => n.toFixed(1)).join(" ")} role="img" aria-label={label}>
          <clipPath id={clip}><path d={ground} /></clipPath>
          {behind && <g strokeLinecap="round"><path className="plate" d={behind.plate} /><Shapes of={behind.lines} /></g>}
          <Shapes of={slab} />
          <g clipPath={`url(#${clip})`} strokeLinecap="round"><Shapes of={planks} />{apart && <path className="plate" d={apart} fillRule="evenodd" />}<Shapes of={inside} /></g>
          <g className="written" transform={text}>
            {name && letters ? <><text y={-36} fontSize={drawn.name} fontWeight={700} letterSpacing="-0.05em">{name}</text><text y={49} fontSize={letters.size} fontWeight={800} letterSpacing={-4.4}>{written}</text></> : children}
          </g>
          <g strokeLinecap="round"><Shapes of={walls} /><Shapes of={onWalls} /></g>
        </svg>
        {/* 견주는 동안에는 숫자가 견줄 방의 선을 끊으므로 적지 않는다. 가로와 세로는 그림 위의 글에 있다 */}
        {!other && metres && lengths.map(({ long, left, top, away: [x, y] }, i) => {
          // 이름표(44×20px)가 벽의 테두리에 닿지 않게 벽이 기운 만큼 더 민다
          const far = Math.abs(x) * 22 + Math.abs(y) * 10 + 11;
          return <span key={i} className="long" aria-hidden="true" style={{ left: `${(left * 100).toFixed(2)}%`, top: `${(top * 100).toFixed(2)}%`, translate: `calc(-50% + ${(x * far).toFixed(1)}px) calc(-50% + ${(y * far).toFixed(1)}px)` }}>{metres(long)}</span>;
        })}
        {/* 이름표는 벽을 가리지 않게 그림 바로 위까지만 올라가고, 대도 이름표 위로 나오지 않게 줄인다 */}
        {other && <i className="stem" aria-hidden="true" style={{ left: `${(left * 100).toFixed(2)}%`, top: `calc(${badge} + 24px)`, bottom: `${((1 - top) * 100).toFixed(2)}%` }} />}
        {other && <span className="badge" aria-hidden="true" style={{ right: `max((100% - 100cqw) / 2 + var(--edge), min((100% + 100cqw) / 2 - var(--edge) - ${badgeWide(other.label).toFixed(1)}px, ${((1 - left) * 100).toFixed(2)}% - 2.6em))`, top: badge }}>{other.label}</span>}
      </div>
    </div>
  );
}
