import { useMemo, useRef, useState } from "react";
import { drawPlan, layPlan, type PlanHole, type Shape } from "../lib/model-room.ts";

const Shapes = ({ of }: { of: Shape[] }) => of.map((s, i) => <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.line} strokeWidth={s.width} />);

/** 평면도대로 세운 방. 첫 화면의 방 모형과 같은 그림이고, 옆으로 밀면 한 바퀴 돌아간다. */
export function PlanModel({ corners, high, holes, area, other, label, written, metres, children }: {
  corners: (readonly [x: number, y: number])[]; high: number; holes: PlanHole[];
  /** ㎡ */
  area: number;
  /** 겹쳐 볼 방. 모양은 모르므로 내 방과 같은 모양으로 넓이만 맞춘다. */
  other: { label: string; area: number } | null;
  /** 그림을 못 보는 사람에게 읽어 줄 말 */
  label: string;
  /** 바닥에 크게 눕힐 글자. 폭을 맞추는 데 쓴다. */
  written: string;
  /** 벽의 길이(m)를 적는 말 */
  metres: (long: number) => string;
  /** 바닥에 눕힐 것. 단위는 cm다. */
  children: React.ReactNode;
}) {
  const plan = useMemo(() => layPlan(corners, high, holes), [corners, high, holes]);
  const [spin, setSpin] = useState(0);
  const grip = useRef<{ x: number; spin: number } | null>(null);
  const { frame, behind, slab, planks, ground, walls, inside, text, corner, above, lengths } = drawPlan(plan, plan.turn + spin, other && other.area / area, written);
  const [left, top] = corner ?? [0, 0];
  // 이름표는 모서리에서 왼쪽으로 72px까지 걸치고 높이가 29px다. 그 사이의 벽과 테두리보다 11px 위에 둔다
  const badge = `max(-34px, min(${[`${(top * 100).toFixed(2)}% - 4.8em`, ...above.map(({ top, lean }) => `${(top * 100).toFixed(2)}% - ${(lean * 72 + 40).toFixed(1)}px`)].join(", ")}))`;
  return (
    <div className="stage">
      <div className="model" style={{ "--wide": frame.w / frame.h } as React.CSSProperties}
        onPointerDown={(e) => { grip.current = { x: e.clientX, spin }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (grip.current) setSpin(grip.current.spin - (e.clientX - grip.current.x) * 0.45); }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}>
        <svg viewBox={[frame.x, frame.y, frame.w, frame.h].map((n) => n.toFixed(1)).join(" ")} role="img" aria-label={label}>
          <clipPath id="plan-ground"><path d={ground} /></clipPath>
          {behind && <g strokeLinecap="round"><path className="plate" d={behind.plate} /><Shapes of={behind.lines} /></g>}
          <Shapes of={slab} />
          <g clipPath="url(#plan-ground)"><Shapes of={planks} />{inside && <path className="spare" fillRule="evenodd" d={inside.spare} />}</g>
          <g className="written" transform={text}>{children}</g>
          <Shapes of={walls} />
          {inside && <g strokeLinecap="round"><Shapes of={inside.lines} /></g>}
        </svg>
        {/* 견주는 동안에는 숫자가 견줄 방의 선을 끊으므로 적지 않는다. 가로와 세로는 그림 위의 글에 있다 */}
        {!other && lengths.map(({ long, left, top, away: [x, y] }, i) => {
          // 이름표(44×20px)가 벽의 테두리에 닿지 않게 벽이 기운 만큼 더 민다
          const far = Math.abs(x) * 22 + Math.abs(y) * 10 + 11;
          return <span key={i} className="long" aria-hidden="true" style={{ left: `${(left * 100).toFixed(2)}%`, top: `${(top * 100).toFixed(2)}%`, translate: `calc(-50% + ${(x * far).toFixed(1)}px) calc(-50% + ${(y * far).toFixed(1)}px)` }}>{metres(long)}</span>;
        })}
        {/* 이름표는 벽을 가리지 않게 그림 바로 위까지만 올라가고, 대도 이름표 위로 나오지 않게 줄인다 */}
        {other && <i className="stem" aria-hidden="true" style={{ left: `${(left * 100).toFixed(2)}%`, top: `calc(${badge} + 24px)`, bottom: `${((1 - top) * 100).toFixed(2)}%`, height: "auto", marginTop: 0 }} />}
        {other && <span className="badge" aria-hidden="true" style={{ right: `max((100% - 100cqw) / 2 + 8px, ${((1 - left) * 100).toFixed(2)}% - 2.6em)`, top: badge }}>{other.label}</span>}
      </div>
    </div>
  );
}
