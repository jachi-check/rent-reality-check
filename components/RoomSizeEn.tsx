import { shortEn } from "../lib/en.ts";
import type { SizeRow } from "../lib/size.ts";
import { HOUSES, type House } from "../lib/types.ts";

export type Paid = "deposit" | "rent";
const IN_A: Record<House, string> = { 단독다가구: "a multi-family house", 연립다세대: "a villa (low-rise)", 오피스텔: "an officetel (studio)" };

export const digitsOf = (text: string) => text.replace(/\D/g, "").slice(0, 10);

/** 원 단위를 모든 자리로 적는 칸. 쉼표를 다시 찍어도 커서는 고치던 숫자 옆에 둔다. */
export function WonInput({ value, onChange, ...rest }: { id: string; value: string; onChange: (digits: string) => void; onBlur?: () => void; "aria-label"?: string }) {
  function type({ target }: React.ChangeEvent<HTMLInputElement>) {
    let after = digitsOf(target.value.slice(target.selectionStart ?? 0)).length;
    const next = digitsOf(target.value);
    target.value = wonText(next);
    let at = target.value.length;
    for (; after > 0 && at > 0; at--) if (/\d/.test(target.value[at - 1]!)) after--;
    // 쉼표 뒤에 서면 지우기를 눌러도 쉼표만 지워졌다 다시 생긴다
    if (target.value[at - 1] === ",") at--;
    target.setSelectionRange(at, at);
    onChange(next);
  }
  return <input {...rest} type="text" inputMode="numeric" autoComplete="off" size={wonText(value).length} value={wonText(value)} onFocus={(e) => e.target.select()} onChange={type} />;
}
/** 첫 숫자를 지우고 다시 쓰는 동안 뒤의 0이 사라지지 않게 글자에 쉼표만 찍는다. */
const wonText = (digits: string) => `₩${digits.replace(/\B(?=(\d{3})+$)/g, ",")}`;

/** "Sillim-dong, Gwanak-gu"를 구별로 묶는다. */
const Districts = ({ names }: { names: string[] }) =>
  [...Map.groupBy(names, (n) => n.split(", ").at(-1)!)].sort(([a], [b]) => a.localeCompare(b, "en")).map(([district, inside]) => (
    <optgroup key={district} label={district}>{inside.map((n) => <option key={n} value={n}>{shortEn(n)}</option>)}</optgroup>
  ));

/** "₩10,000,000 and ₩350,000 a month for a room in a multi-family house: 19 m² in Bongcheon-dong" 문장이 곧 입력 칸이다. */
export function RoomSentenceEn({ text, onText, onLeave, house, onHouse, here, there, names, others, onHere, onThere, waiting }: {
  text: Record<Paid, string>; onText: (which: Paid, digits: string) => void; onLeave: (which: Paid) => void;
  house: House; onHouse: (house: House) => void;
  here: SizeRow; there: SizeRow; names: string[]; others: string[]; onHere: (name: string) => void; onThere: (name: string) => void; waiting: boolean;
}) {
  const size = ({ room }: SizeRow) => <span className={room ? "size" : "few"}>{room ? `${room.area}\u00a0m²` : waiting ? "Measuring" : "Too few"}</span>;
  return (
    <div className="say" role="group" aria-label="Your deposit and rent, and two neighborhoods to compare">
      <p>
        <span className="num"><WonInput id="room-deposit" aria-label="Deposit in won, paid back when you move out" value={text.deposit} onChange={(v) => onText("deposit", v)} onBlur={() => onLeave("deposit")} /><small aria-hidden="true">deposit you get back</small></span>{" "}
        <span className="join">and</span>{" "}
        <span className="num"><WonInput id="room-rent" aria-label="Monthly rent in won" value={text.rent} onChange={(v) => onText("rent", v)} onBlur={() => onLeave("rent")} /><small aria-hidden="true">monthly rent</small></span>
      </p>
      <p><span className="join">for a room in</span>{" "}
        <select id="room-house" className="kind" aria-label="House type" value={house} onChange={(e) => onHouse(e.target.value as House)}>
          {HOUSES.map((h) => <option key={h} value={h}>{IN_A[h]}</option>)}
        </select>
      </p>
      <p className="mine">{size(here)} <span className="join">in</span> <select id="room-place" aria-label="Neighborhood" value={here.name} onChange={(e) => onHere(e.target.value)}><Districts names={names} /></select></p>
      <p>{size(there)} <span className="join">in</span> <select id="room-there" aria-label="Neighborhood to compare" value={there.name} onChange={(e) => onThere(e.target.value)}><Districts names={others} /></select></p>
    </div>
  );
}
