import { type Check } from "../lib/scan/checks.ts";
import type { ScanWords } from "../lib/words.ts";

/** 찍은 방에서 확인할 것. 창이 보는 쪽을 알면 해 드는 시각을 먼저 말하고, 본 것은 눌러서 지워 간다. */
export function CheckList({ words: { checks: words, keep }, checks, checked, facing, isFelt, answers, onCheck, onFacing }: {
  words: ScanWords; checks: Check[]; checked: string[]; /** 창이 보는 쪽(도). 모르면 null */ facing: number | null; /** 나침반으로 찾은 쪽 그대로인지 */ isFelt: boolean; /** 센 AI 답의 수 */ answers: number;
  onCheck: (checked: string[]) => void; onFacing: (facing: number) => void;
}) {
  const month = new Date().getMonth() + 1, side = facing === null ? "" : Math.round(facing / 45) % 8;
  return (
    <div className="checks">
      <div className="sunny">
        <label htmlFor="scan-side">{words.facing}</label>
        <select id="scan-side" autoComplete="off" value={side} onChange={(e) => onFacing(Number(e.target.value) * 45)}>
          {facing === null && <option value="" disabled>{words.unknown}</option>}
          {words.sides.map((name, i) => <option key={name} value={i}>{name}</option>)}
        </select>
        <p role="status">{keep(facing === null ? words.pick : words.sun(facing, month))}</p>
        {facing !== null && <p className="small">{keep([...(isFelt ? [words.felt] : []), words.blind].join(" "))}</p>}
      </div>
      <p className="tally" role="status">{words.done(checked.length, checks.length)}<small>{words.order}</small></p>
      <ul>
        {checks.map(({ topic, name, count, tip }) => (
          <li key={topic}>
            <label>
              <input type="checkbox" autoComplete="off" checked={checked.includes(topic)} onChange={(e) => onCheck(e.target.checked ? [...checked, topic] : checked.filter((t) => t !== topic))} />
              <span><b>{name}</b> <small>{count}</small></span>
              <span>{keep(tip)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="small">{keep(words.basis(answers))}</p>
    </div>
  );
}
