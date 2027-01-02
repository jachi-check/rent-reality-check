import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { gapAxis, gapHeadline, type GapRow } from "./gap.ts";
import { LOOK, spotOn } from "./look.ts";
import { areaOf, drawPlan, layPlan, likeRoom, smallFirst, type Shape } from "./model-room.ts";
import { baseRoom } from "./room.ts";
import { SITE_NAME, TAPE_MAX } from "./site-info.ts";
import type { Vec } from "./scan/pose.ts";
import type { Money, SizeRow } from "./size.ts";
import type { ContractBook } from "./types.ts";
import { contractsFor, histogram, wolse } from "./verdict.ts";
import type { Checked } from "./view.ts";
import { count, LOOK_WORDS, percent, ROOM_WORDS, SCAN_WORDS } from "./words.ts";

export const ogSize = { width: 1200, height: 630 };

const SIDE = 56;
const WIDTH = 1200 - SIDE * 2;
const INK = "#17150f", TAPE = "#ffd21f", RED = "#c91d0c";

/** next/og는 가변 글꼴과 woff2를 읽지 못해서 화면 글꼴의 굵기 800만 ttf로 따로 둔다. */
const options = async () => ({ ...ogSize, fonts: [{ name: "Jachi Sans", data: await readFile(join(process.cwd(), "app/fonts/JachiSans-ExtraBold.ttf")), weight: 800 as const, style: "normal" as const }] });
const sheet = { width: "100%", height: "100%", display: "flex", position: "relative", color: INK, fontFamily: "Jachi Sans", letterSpacing: "-0.04em" } as const;

/** 카카오톡에서 폭 300px로 줄어도 읽혀야 하는 숫자 */
type Big = { size: number; lines: string[] };

/** 제목이 오른쪽 위의 사이트 이름에 닿지 않는 글자 크기. 한글은 0.86em, 나머지는 0.55em으로 어림한다. */
const titleSize = (lines: string[]) => Math.min(52, 850 / Math.max(...lines.map((l) => [...l].reduce((w, c) => w + (c >= "가" ? 0.86 : 0.55), 0))));

/** 공유 그림: 큰 글자, 그림, 눈금이 from부터 to까지인 노란 줄자 */
async function frame({ lines, big, from, to, sign, children }: { lines: string[]; big?: Big; from: number; to: number; sign?: boolean; children?: React.ReactNode }) {
  const step = WIDTH / (to - from);
  return new ImageResponse(
    (
      <div style={{ ...sheet, flexDirection: "column", background: "#fff" }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: children ? "flex-start" : "center", padding: "44px 56px 0", fontSize: titleSize(lines), lineHeight: 1.25 }}>
          <div style={{ display: "flex", position: "absolute", top: 52, right: 56, fontSize: 38, lineHeight: 1 }}>{SITE_NAME}</div>
          {lines.map((l) => <div key={l} style={{ display: "flex" }}>{l}</div>)}
          {big?.lines.map((l) => <div key={l} style={{ display: "flex", fontSize: big.size, lineHeight: 1.12 }}>{l}</div>)}
        </div>
        {children}
        <div style={{ display: "flex", position: "relative", height: 120, width: 1200, background: TAPE }}>
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((v) => (
            <div key={v} style={{ position: "absolute", top: 0, left: SIDE + (v - from) * step, width: v % 5 ? 1 : 3, height: v % 10 === 0 ? 52 : v % 5 === 0 ? 36 : 20, background: INK }} />
          ))}
          {children && Array.from({ length: (to - from) / 10 + 1 }, (_, i) => from + i * 10).map((v) => (
            <div key={v} style={{ position: "absolute", left: SIDE + (v - from) * step - 50, width: 100, display: "flex", justifyContent: "center", bottom: 16, fontSize: 34 }}>{sign && v > 0 ? `+${v}` : !sign && v === to ? `${v}+` : String(v)}</div>
          ))}
        </div>
      </div>
    ),
    await options(),
  );
}

/** 신고된 계약을 막대로 세운다. hist가 비어 있으면 글자와 숫자 없는 줄자만 남는다. */
export function ogImage({ lines, big, key, hist, hit }: { lines: string[]; big?: Big; key?: string; hist: number[]; hit: (rent: number) => boolean }) {
  const peak = Math.max(1, ...hist);
  const step = WIDTH / TAPE_MAX;
  return frame({
    lines, big, from: 0, to: TAPE_MAX,
    children: hist.length > 0 && (
      <div style={{ display: "flex", position: "relative", height: 240, width: 1200 }}>
        {hist.map((n, v) => n > 0 ? (
          <div key={v} style={{ position: "absolute", bottom: 0, left: SIDE + (v - 0.5) * step + 1, width: step - 2, height: Math.max(3, (184 * n) / peak), background: hit(v) ? RED : INK }} />
        ) : null)}
        {key && <div style={{ position: "absolute", top: -12, left: SIDE + 4, fontSize: 44, lineHeight: 1 }}>{key}</div>}
      </div>
    ),
  });
}

const shapes = (list: Shape[]) => list.map((s) => `<path d="${s.d}" fill="${s.fill ?? "none"}"${s.line ? ` stroke="${s.line}" stroke-width="${s.width}"` : ""}/>`).join("");

/** 방 모형 그림에 나오는 말과 글자 크기. 영어 그림은 같은 꼴의 말을 건넨다. */
const ROOMS = {
  site: SITE_NAME, title: ROOM_WORDS.title, sample: SCAN_WORDS.example.mine, name: ROOM_WORDS.name, size: ROOM_WORDS.size,
  paid: ({ deposit, rent }: Money) => [`보증금 ${deposit}에 월세 ${rent}인 방`],
  letters: { title: 82, badge: 40, name: 40, size: 95, gap: 8 },
};
/** 월세 화면처럼 예시 방 위에 같은 돈으로 계약된 동네 방을 겹친 그림 */
export async function roomsImage(money: Money, here: SizeRow, words: typeof ROOMS = ROOMS) {
  const base = baseRoom(null, []), mine = areaOf(base.corners), area = here.room!.area, plan = layPlan(base.corners, base.high, base.holes);
  const [floor, tag] = smallFirst([{ name: words.sample, area: mine, size: words.size(base.area) }, { name: words.name(here.name), area, size: words.size(area) }]);
  const { frame, behind, slab, planks, ground, walls, inside, onWalls, text, name, corner } = drawPlan(plan, plan.turn, { corners: likeRoom(base.corners, area / mine), small: area < mine }, floor!.size, { name: floor!.name, cm: words.letters.name }, { bed: base.bed });
  // 그림의 꼭대기가 이름표(아래 끝 90px)에, 왼쪽 모서리가 제목에 닿지 않는 크기다
  const high = 500, k = high / frame.h, wide = frame.w * k, left = 1200 - wide - 28, top = 108, stem = [left + corner![0] * wide, top + corner![1] * high] as const;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="${frame.x} ${frame.y} ${frame.w} ${frame.h}" stroke-linejoin="round" stroke-linecap="round"><clipPath id="g"><path d="${ground}"/></clipPath><path d="${behind!.plate}" fill="${INK}" opacity="0.1"/>${shapes(behind!.lines)}${shapes(slab)}<g clip-path="url(#g)">${shapes([...planks, ...inside])}</g>${shapes([...walls, ...onWalls])}</svg>`;
  // 바닥에 눕힌 글자: 그림 틀은 matrix()를 받지 않아서 돌리기, 늘리기, 기울이기로 나눈다
  const [a, b, c, d, x, y] = text.match(/-?[\d.]+/g)!.map(Number) as [number, number, number, number, number, number];
  const sx = Math.hypot(a, b), lay = `rotate(${Math.atan2(b, a)}rad) scale(${sx * k}, ${((a * d - b * c) / sx) * k}) skewX(${Math.atan((a * c + b * d) / sx / sx)}rad)`;
  return new ImageResponse(
    (
      <div style={{ ...sheet, background: TAPE }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img width={wide} height={high} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} style={{ position: "absolute", left, top }} />
        <div style={{ position: "absolute", left: left + (x - frame.x) * k - 200, top: top + (y - frame.y) * k - 80, width: 400, height: 160, display: "flex", justifyContent: "center", transform: lay }}>
          <div style={{ position: "absolute", top: 46 - name, fontSize: name, lineHeight: 1 }}>{floor!.name}</div>
          <div style={{ position: "absolute", top: 46, fontSize: words.letters.size, lineHeight: 1 }}>{floor!.size}</div>
        </div>
        <div style={{ position: "absolute", left: stem[0] - 2, top: 60, width: 4, height: stem[1] - 60, background: INK }} />
        <div style={{ position: "absolute", right: 28, top: 30, padding: "10px 18px", borderRadius: 12, background: INK, color: TAPE, fontSize: words.letters.badge, lineHeight: 1 }}>{`${tag!.name} ${tag!.size}`}</div>
        <div style={{ position: "absolute", left: SIDE, top: 48, display: "flex", flexDirection: "column", fontSize: words.letters.title, lineHeight: 1.12 }}>
          {words.title.map((line) => <div key={line}>{line}</div>)}
        </div>
        <div style={{ position: "absolute", left: SIDE, bottom: 44, display: "flex", flexDirection: "column", fontSize: 38, lineHeight: 1.2 }}>
          {words.paid(money).map((line) => <div key={line}>{line}</div>)}
          <div style={{ fontSize: 50, marginTop: words.letters.gap }}>{words.site}</div>
        </div>
      </div>
    ),
    await options(),
  );
}

/** 첫 화면의 예시 방과 이름표. 그림(app/look-room.jpg)은 첫 화면을 660×630으로 연 것이라 이름표가 같은 자리에 붙는다. */
export async function lookImage(tags: { name: string; count: string; at: Vec }[], words: { title: string[]; open: string; site: string } = { ...LOOK_WORDS, site: SITE_NAME }) {
  const wide = 660, high = ogSize.height, room = await readFile(join(process.cwd(), "app/look-room.jpg"), "base64");
  return new ImageResponse(
    (
      <div style={{ ...sheet, background: TAPE }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img width={wide} height={high} src={`data:image/jpeg;base64,${room}`} style={{ position: "absolute", right: 0, top: 0 }} />
        {tags.flatMap(({ name, count, at }) => {
          // 천장에 붙은 것은 점 아래로 매달린다
          const [right, down] = spotOn(LOOK.yaw, LOOK.pitch, at)!, x = 1200 - wide / 2 + (right * high) / 100, y = high / 2 + (down * high) / 100, hang = at[2] > 0.8;
          return [
            <div key={`${name} 대`} style={{ position: "absolute", left: x - 2, top: hang ? y : y - 32, width: 4, height: 32, background: INK }} />,
            <div key={`${name} 점`} style={{ position: "absolute", left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 11, border: `4px solid ${INK}`, background: TAPE }} />,
            <div key={name} style={{ position: "absolute", left: x - 160, width: 320, ...(hang ? { top: y + 30 } : { bottom: high - y + 30 }), display: "flex", justifyContent: "center" }}>
              <div style={{ display: "flex", flexDirection: "column", padding: "10px 18px 12px", borderRadius: 12, background: INK, color: "#fff", fontSize: 34, lineHeight: 1.2 }}>{name}<div style={{ color: TAPE, fontSize: 25 }}>{count}</div></div>
            </div>,
          ];
        })}
        <div style={{ position: "absolute", left: SIDE, top: 60, display: "flex", flexDirection: "column", fontSize: 62, lineHeight: 1.18 }}>{words.title.map((line) => <div key={line}>{line}</div>)}</div>
        <div style={{ position: "absolute", left: SIDE, bottom: 52, fontSize: 50, lineHeight: 1 }}>{words.site}</div>
      </div>
    ),
    await options(),
  );
}

/** AI가 말한 금액마다 몇 번 말했는지. 구간은 그 안의 1만 원 칸마다 한 번씩 센다. */
export function saidImage(claims: Checked[], line: string) {
  const hist = Array.from({ length: TAPE_MAX }, () => 0);
  for (const { mark } of claims) {
    if (!mark) continue;
    const [from, to] = "at" in mark ? [mark.at, mark.at + 1] : [mark.from, mark.to];
    for (let v = Math.floor(from); v < Math.min(to, TAPE_MAX); v++) hist[v]! += 1;
  }
  return ogImage({ lines: [line], big: { size: 128, lines: [`${claims.length}개`] }, key: "막대는 AI가 말한 금액 (만 원)", hist, hit: () => true });
}

/** 서울 전체 계약을 세운 그림. 화면마다 글과 큰 숫자가 다르다. 마지막 칸은 120만 원 이상을 모은 것이라 뺀다. */
export const seoulImage = (book: ContractBook, line: string, number: string) =>
  ogImage({ lines: [line], big: { size: 128, lines: [number] }, key: "막대는 신고된 계약의 월세 (만 원)", hist: histogram(wolse(contractsFor(book, { scope: "seoul" })).map((c) => c.rent)).slice(0, -1), hit: () => false });
export const seoulAlt = "서울에서 신고된 새 월세 계약 가운데 120만 원 미만의 분포";

/** /gap의 그림을 이름 없이 옮긴 것. 검은 선이 가운데 값, 빨간 띠가 AI가 말한 구간이다. */
export function gapImage(rows: GapRow[]) {
  const { from, to } = gapAxis(rows);
  const at = (v: number) => SIDE + ((v - from) * WIDTH) / (to - from);
  // 맨 아래 60은 띠가 지나가지 않는 글자 자리다
  const height = 300;
  const line = (height - 60) / rows.length;
  return frame({
    lines: gapHeadline(rows), from, to, sign: true,
    children: (
      <div style={{ display: "flex", position: "relative", height, width: 1200 }}>
        {rows.map((r, i) => <div key={i} style={{ position: "absolute", top: i * line, left: at(r.from - 0.5), width: at(r.to) - at(r.from), height: line * 0.68, background: RED }} />)}
        <div style={{ position: "absolute", top: -14, left: at(0) - 2, width: 5, height: height + 14, background: INK }} />
        <div style={{ position: "absolute", top: -14, left: at(0) + 18, fontSize: 38, lineHeight: 1 }}>실제 가운데 값</div>
        <div style={{ position: "absolute", top: 32, left: at(0) + 18, fontSize: 38, lineHeight: 1, color: RED }}>AI가 말한 구간</div>
        <div style={{ position: "absolute", bottom: 18, left: SIDE, fontSize: 36, lineHeight: 1 }}>가운데 값보다 낮음</div>
        <div style={{ position: "absolute", bottom: 18, right: SIDE, fontSize: 36, lineHeight: 1 }}>높음 (만 원)</div>
      </div>
    ),
  });
}

/** 구간을 말한 주장이 있으면 그 검산 결과를, 없으면 fallback을 그린다. */
export function claimImage(claims: Checked[], fallback: Parameters<typeof ogImage>[0]) {
  for (const { verdict, range, placeName, said, hist } of claims) {
    if (verdict.kind !== "band" || !range) continue;
    return ogImage({
      lines: [`AI가 말한 ${placeName} 월세 ${said},`, `신고된 계약 ${count(verdict.n)} 중 ${percent(verdict.share)}`],
      key: "빨간 막대는 AI가 말한 구간 (만 원)",
      hist,
      hit: (v) => v >= range.from && v < range.to,
    });
  }
  return ogImage(fallback);
}
