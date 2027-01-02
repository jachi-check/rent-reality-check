import type { Topic } from "./asked.ts";
import { sideOf, SIDES, sunlightIn } from "./sun.ts";
import type { PlaceNews, RoomCheck } from "./room.ts";
import type { KeptRoom } from "./scan/kept.ts";
import type { Choice, Opening } from "./scan/outline.ts";
import { ENOUGH, type Money, NEAR_AREA, type Rank, type RentRow, shareHash, type Shared, type SizeRow } from "./size.ts";
import type { Claim, House, Said, Verdict } from "./types.ts";
import { MIN_CONTRACTS } from "./verdict.ts";

/** 만 원 단위 숫자를 읽는 말로. 15000 → "1억 5,000만 원" */
export function won(v: number): string {
  if (v < 0) return `−${won(-v)}`;
  const rounded = Math.round(v * 10) / 10;
  const eok = Math.floor(rounded / 10000);
  const man = rounded - eok * 10000;
  if (eok === 0) return `${man.toLocaleString("ko-KR")}만 원`;
  return man === 0 ? `${eok}억 원` : `${eok}억 ${man.toLocaleString("ko-KR")}만 원`;
}
/** "89.5만 / 원", "61만 / 8천 원", "가운데 / 값", "6개 중 / 4개"로 줄이 갈라지지 않게 묶는다. */
export const keep = (line: string) => line
  .replace(/([만천]) 원/g, "$1\u00a0원").replace(/([억만]) (?=\d)/g, "$1\u00a0").replace(/%(?=[가-힣])/g, "%\u2060").replace(/(?<=\d)㎡/g, "\u2060㎡").replace(/㎡(?=[가-힣])/g, "㎡\u2060").replace(/(?<=단독|연립)·(?=다)/g, "\u2060·\u2060")
  .replace(/(?<![가-힣])(월|약|연|답|월세|보증금|순자산) (?=\d)/g, "$1\u00a0")
  .replace(/(?<![가-힣])(가운데|새|한|넣어|몇|혼자|보여) (?=값|월세|달|%|사는|줘요)/g, "$1\u00a0")
  .replace(/더 (?=넓|좁|오래|새)/g, "더\u00a0").replace(/(\d평) (?=넓)/g, "$1\u00a0").replace(/(\d[건개]) 중 (?=\d)/g, "$1\u00a0중\u00a0").replace(/원\(연 (?=\d)/g, "원\u2060(연\u00a0").replace(/구 (?=\d+개)/g, "구\u00a0").replace(/못 (?=미)/g, "못\u00a0").replace(/AI (?=답은)/g, "AI\u00a0").replace(/일 (?=주[에)])/g, "일\u00a0");

/** 모두가 아니면 100.0%로, 하나라도 있으면 0.0%로 쓰지 않는다. */
export const percent = (share: number) => `${(share === 0 || share === 1 ? share * 100 : Math.min(99.9, Math.max(0.1, share * 100))).toFixed(1)}%`;
export const count = (n: number) => `${n.toLocaleString("ko-KR")}건`;

/** "2025년 10월 1일부터 12월 31일까지" */
export function period(from: string, to: string): string {
  const [a, b] = [from, to].map((d) => d.split("-").map(Number)) as [number[], number[]];
  return `${a[0]}년 ${a[1]}월 ${a[2]}일부터 ${a[0] === b[0] ? "" : `${b[0]}년 `}${b[1]}월 ${b[2]}일까지`;
}
/** "2025년 10월부터 12월까지" */
export const monthSpan = (from: string, to: string) => period(from, to).replace(/ \d+일/g, "");
/** "2026-12-22" → "2026년 12월 22일" */
export const fullDate = (iso: string) => iso.split("-").map(Number).map((n, i) => `${n}${"년월일"[i]}`).join(" ");
/** "2026-12-22" → "12월 22일" */
export const dayName = (iso: string) => fullDate(iso).replace(/^\d+년 /, "");
export const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
/** 계약 자료가 AI의 답보다 두 달 넘게 앞서면 그 사실을 밝힌다. */
export function ageNote(contractsTo: string, week: string): string {
  const months = Math.round((Date.parse(week) - Date.parse(contractsTo)) / (30.44 * 86_400_000));
  return months < 2 ? "" : keep(`AI가 답한 때보다 약 ${months === 12 ? "1년" : `${months}개월`} 앞선 계약이에요.`);
}

/** 답 원문의 마크다운 표시와 각주 번호를 걷어 낸다. 글자는 바꾸지 않는다. */
export const plain = (text: string) => text.replace(/\\?\[강조 표시[^\]]*\]/g, "").replace(/\s*\[\d+(?:,\s*\d+)*\]/g, "").replace(/\*\*|\\(?=[~()\-.])/g, "").replace(/^[\s*#>|-]+|[\s*|]+$/g, "");

export const LONG_ASIDE = /\([^()]{30,}\)/g;
/** 인용문 속 긴 괄호는 (…)로 줄인다. */
export const shorten = (quote: string) => quote.replace(LONG_ASIDE, "(…)");

/** 견준 값이 보증금을 맞춘 것인지. 방 그림의 보증금 1,000만 원과 섞여 읽히지 않게 적는다. */
export const countedBy = (v: Verdict) =>
  v.kind === "average" || (v.kind === "band" && v.converted) ? "보증금은 1,000만 원으로 맞춰 셌어요." : v.kind === "band" || v.kind === "median" ? "보증금은 가리지 않고 셌어요." : "";

/** 받침이 있으면 앞의 조사, 없으면 뒤의 조사를 붙인다. */
export function josa(word: string, withFinal: string, without: string) {
  // 숫자는 읽는 소리의 받침을 본다
  const last = word.at(-1) ?? "", code = (/\d/.test(last) ? "영일이삼사오육칠팔구"[Number(last)]! : last).charCodeAt(0) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? withFinal : without);
}

/** "마곡동·내발산동·…"은 "마곡동 등"으로 줄인다. 그림처럼 좁은 곳에 쓴다. */
export const shortName = (name: string) => name.replace(/·.*/, " 등");
export const pyeong = (area: number) => `${Math.round((area / 3.305785) * 10) / 10}평`;

/** a보다 b가 몇 평 넓은지. 화면에 적힌 두 평수의 차이와 어긋나지 않게, 반올림한 평수끼리 뺀다 */
const widerBy = (a: number, b: number) => Math.round((parseFloat(pyeong(b)) - parseFloat(pyeong(a))) * 10) / 10;

/** 겹쳐 볼 방. mine이면 동네 방이 아니라 내 방이나 본 방이다. */
export type Other = { label: string; area: number; mine: boolean };
/** 월세 화면 그림 아래의 한 줄. 늘 넓은 쪽을 말한다. */
export function widerLine(here: SizeRow, other: Other | null): string {
  if (!here.room || !other) return `${josa(shortName(here.name), "은", "는")} 이 월세로 신고된 계약이 적어요`;
  const name = `${shortName(here.name)} 방`, label = other.mine ? other.label : `${other.label} 방`, wider = widerBy(here.room.area, other.area), start = other.mine ? "" : "같은 돈이면 ", who = other.mine ? `${josa(name, "이", "가")} ` : "";
  if (wider === 0) return `${josa(name, "과", "와")} ${josa(label, "은", "는")} 크기가 같아요`;
  return wider > 0 ? `${start}${josa(label, "이", "가")} ${other.mine ? `${name}보다 ` : ""}${wider}평 넓어요` : `${start}${who}${label}보다 ${-wider}평 넓어요`;
}
/** 찍은 방끼리는 이만큼(평) 안쪽으로 차이 나면 비슷하다고 본다. */
const ALIKE = 0.3;
/** 찍은 방과, 부르는 이름 */
export type Laid = Pick<KeptRoom, "area" | "deposit" | "rent"> & { name: string };
/** 찍은 두 방을 견준 말을 한 줄에 하나씩. 늘 넓은 쪽과 월세가 비싼 쪽을 말하고, 한쪽이라도 안 적은 돈은 말하지 않는다. */
export function laidLines(mine: Laid, other: Laid): string[] {
  const wider = widerBy(mine.area, other.area), more = (by: number, says: string) => `${josa((by > 0 ? other : mine).name, "이", "가")} ${says}`;
  const [rent, deposit] = (["rent", "deposit"] as const).map((key) => (mine[key] === null || other[key] === null ? null : other[key] - mine[key])) as [number | null, number | null];
  const lines = [Math.abs(wider) <= ALIKE ? "두 방은 크기가 비슷해요" : more(wider, `${Math.abs(wider)}평 더 넓어요`)];
  if (rent !== null) lines.push(rent === 0 ? "월세는 같아요" : `월세는 ${more(rent, `${won(Math.abs(rent))} 비싸요`)}`);
  if (deposit === 0) lines.push("보증금은 같아요");
  // 월세 줄에서 부른 방의 이야기를 이어 간다. 이름을 또 부르면 휴대폰에서 줄이 갈린다
  else if (deposit !== null) lines.push(rent ? `보증금은 ${won(Math.abs(deposit))} ${rent * deposit > 0 ? "많아요" : "적어요"}` : `보증금은 ${more(deposit, `${won(Math.abs(deposit))} 많아요`)}`);
  return lines;
}
/** 평수 옆에 두는 조건. 무엇을 몇 건 세었고 어디까지 들어간 넓이인지 */
export function basisLine({ house, deposit, rent }: Money, { name, n, room }: SizeRow): string {
  const contracts = `보증금 ${won(deposit)}에 월세 ${won(rent)}쯤으로 신고된 ${shortName(name)} ${HOUSE_NAMES[house].replace("·", ",\u00a0")} 계약`;
  return room ? `${contracts} ${count(n)}의 가운데 크기예요. 부엌과 화장실도 들어간 넓이예요.` : `${contracts}이 ${count(n)}이에요. ${MIN_CONTRACTS}건보다 적으면 크기를 말하지 않아요.`;
}
/** 월세 화면 월세의 근거. 어떤 계약을 몇 건 세었고 절반이 얼마에 드는지 */
export function rentLine(house: House, area: number, { name, n, rent }: RentRow): string {
  const [from, to] = [-NEAR_AREA, NEAR_AREA].map((by) => Math.round((area + by) * 10) / 10);
  const contracts = `넓이가 ${from}\u2060~\u2060${to}㎡인 ${shortName(name)} ${HOUSE_NAMES[house].replace("·", ",\u00a0")} 계약`;
  return rent ? `${contracts} ${count(n)}의 가운데 값이에요. 절반은 ${Math.round(rent.from)}만\u2060~\u2060${Math.round(rent.to)}만 원이에요.${rent.built === null ? "" : ` ${rent.built}년쯤 지은 집이 가운데예요.`}` : `${contracts}이 ${count(n)}이에요. ${MIN_CONTRACTS}건보다 적으면 월세를 말하지 않아요.`;
}

/** 같은 돈으로 계약된 두 동네의 방을 견준 한 문장. 넓은 방은 오래된 집일 때가 많아 지은 해를 꼭 붙인다. 그림에 내 방이 끼면(than) 무엇과 견줬는지도 적는다. */
export function sizeLine(here: SizeRow, there: SizeRow, than = false): string {
  if (!here.room && !there.room) return "두 동네 모두 이 돈으로 신고된 계약이 적어요. 월세나 집 종류를 바꿔 보세요.";
  const [few, other] = !here.room ? [here, there] : [there, here];
  if (!here.room || !there.room) return `${josa(few.name, "은", "는")} 이 돈으로 신고된 계약이 ${count(few.n)}이라 재지 않았어요. ${josa(other.name, "은", "는")} ${count(other.n)}이에요.`;
  const wider = widerBy(here.room.area, there.room.area);
  const newer = there.room.built !== null && here.room.built !== null ? there.room.built - here.room.built : null;
  const start = `같은 돈인데 ${shortName(there.name)} 방이${than ? ` ${shortName(here.name)} 방${wider === 0 ? "과" : "보다"}` : ""}`;
  const size = wider === 0 ? "크기가 같" : `${Math.abs(wider)}평 더 ${wider > 0 ? "넓" : "좁"}`;
  if (newer === null) return `${start} ${size}${wider === 0 ? "아요" : wider > 0 ? "어요" : "아요"}.`;
  return `${start} ${size}고 ${newer === 0 ? `지은 해${wider === 0 ? "도" : "는"} 같아요` : `${Math.abs(newer)}년 더 ${newer < 0 ? "오래됐어요" : "새 건물이에요"}`}.`;
}

export const metres = (v: number) => `${v.toFixed(1)}m`;

/** AI가 "가장 높다"고 했으면 높은 순서로, "가장 낮다"고 했으면 낮은 순서로 센다. */
export function rankLabel(said: Said, { rank, of }: { rank: number; of: number }): string {
  const high = said.kind === "extreme" && said.end === "highest";
  const nth = high ? of - rank + 1 : rank;
  return `${nth === 1 ? "가장" : `${nth}번째로`} ${high ? "높" : "낮"}`;
}

/** 큰 글씨로 보여 줄 검산 결과. 맞다, 틀리다로 쓰지 않는다. */
export function resultLine({ placeName, said, label }: Pick<Claim, "placeName" | "said" | "label">, v: Verdict): string {
  switch (v.kind) {
    case "band":
      return `${v.converted ? "보증금을 1,000만 원으로 맞추면, " : ""}${placeName}에서 신고된 새 월세 계약 ${count(v.n)} 가운데 ${josa(label, "은", "는")} ${count(v.hits)}, ${percent(v.share)}예요.`;
    case "average":
      return `${placeName}에서 신고된 새 월세 계약의 평균은 ${won(v.mean)}이에요.${v.villaMean === null ? "" : ` 연립·다세대만 세면 ${won(v.villaMean)}이에요.`}`;
    case "median":
      return `${placeName}에서 신고된 새 월세 계약의 가운데 값은 보증금 ${won(v.depositMedian)}에 월 ${won(v.rentMedian)}이에요.`;
    case "rank":
      return `${josa(placeName, "은", "는")} 신고된 계약으로 줄 세우면 서울 ${v.of}개 구 가운데 월세가 ${rankLabel(said, v)}아요. 가운데 값은 ${won(v.median)}이에요.`;
    case "tooFew":
      return `${placeName}에서 신고된 새 월세 계약이 ${count(v.n)}뿐이라 비율을 내지 않았어요.`;
    case "notCompared":
      return `${josa(placeName, "은", "는")} 서울 계약과 맞춰 볼 수 없어 검산하지 않았어요.`;
  }
}

export function detailLine(v: Verdict): string {
  if (v.kind === "band") {
    const middle = v.converted ? `${count(v.n)} 전체의 가운데 값은 월 ${won(v.rentMedian)}이에요.` : `${count(v.n)} 전체의 가운데 값은 보증금 ${won(v.depositMedian)}에 월 ${won(v.rentMedian)}이에요.`;
    if (!v.profile) return middle;
    const p = v.profile;
    return `이 ${count(v.hits)}의 가운데 값은 보증금 ${won(p.depositMedian)}, 면적 ${p.areaMedian}㎡${p.builtMedian ? `, 지은 해 ${Math.floor(p.builtMedian)}년이에요` : "예요"}. ${middle}`;
  }
  if (v.kind === "average") return `계약 ${count(v.n)}을 모두 보증금 1,000만 원으로 맞춘 월세로 바꿔서 견줬어요. ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. 언론에 자주 나오는 원룸 평균은 연립·다세대만 센 값이라 따로 적었어요.`;
  if (v.kind === "median") return `계약 ${count(v.n)} 가운데 ${percent(v.atOrBelow)}가 AI가 말한 금액 이하예요. AI가 보증금을 말하지 않아서 월세를 신고된 그대로 견줬어요.`;
  if (v.kind === "rank") return "보증금을 1,000만 원으로 맞춘 월세의 가운데 값으로 줄 세웠어요.";
  return "";
}

export const HOUSE_NAMES: Record<House, string> = { 단독다가구: "단독·다가구", 연립다세대: "빌라(연립·다세대)", 오피스텔: "오피스텔" };

export function roomLines(place: string, check: RoomCheck): { result: string; detail: string } {
  if (check.kind === "tooFew") return { result: `${place}에서 신고된 새 월세 계약이 ${count(check.n)}이라 비율을 내지 않았어요.`, detail: `${MIN_CONTRACTS}건이 안 되면 몇 %인지 세지 않아요. 그 동네가 있는 구를 골라서 다시 대 보세요.` };
  return {
    result: `${place}에서 신고된 새 월세 계약 ${count(check.n)} 중 ${percent(check.share)}가 이보다 싸요.${check.same ? ` ${HOUSE_NAMES[check.same.house]}만 세면 ${count(check.same.n)} 중 ${percent(check.same.share)}예요.` : ""}${check.size ? ` 같은 돈으로 계약된 방 ${count(check.size.n)} 중 ${josa(count(check.size.wider), "은", "는")} 이보다 넓어요.` : ""}`,
    detail: `이 방을 보증금 1,000만 원으로 맞추면 월 ${won(check.converted)}이에요. 계약도 모두 그렇게 맞춰서 견줬고, ${place} 계약 전체의 가운데 값은 월 ${won(check.median)}이에요.`,
  };
}

/** 이 동네 방이 같은 돈으로 좁은 편인지 넓은 편인지 */
export function rankLine(name: string, { narrow, wide, of }: Rank, mostSaid: boolean): string {
  const [at, size] = narrow <= wide ? [narrow, "좁아요"] : [wide, "넓어요"];
  return `${mostSaid ? "AI가 가장 많이 말한 " : ""}${josa(name, "은", "는")} 같은 돈이면 AI 답에 나온 동\u00a0${of}곳 중 ${at === 1 ? "방이 가장" : `${at}번째로 방이`} ${size}. 계약이 ${ENOUGH}건 이상인 곳만 셌어요.`;
}

export const placeLine = (place: string, { n, deposit, rent }: { n: number; deposit: number; rent: number }) =>
  `${place}에서 신고된 새 월세 계약 ${count(n)}의 가운데 값은 보증금 ${won(deposit)}에 월 ${won(rent)}이에요.`;

export function newsLine({ place, before, now }: PlaceNews): string {
  const change = before === null ? `${now}개예요` : before === now ? `그대로 ${now}개예요` : `${before}개에서 ${now}개로 ${now < before ? "줄었어요" : "늘었어요"}`;
  return `${josa(place, "을", "를")} 말한 답은 ${change}.`;
}

/** "마곡동·내발산동·등촌동"처럼 긴 이름이 가운뎃점 뒤에서 줄을 바꾸게 한다. */
export const breakable = (name: string) => name.replaceAll("·", "·\u200b");

/** 방 이름과 평수 사이. "본 방 9 9.1평"이 한 숫자로 읽히지 않게 번호 뒤에는 쉼표를 넣는다. */
const pause = (name: string) => (/\d$/.test(name) ? ", " : " ");
/** 찍은 방의 그림을 못 보는 사람에게 읽어 줄 말 */
const planLine = (name: string, walls: number, size: string, other: { name: string; size: string } | null) => `위에서 비스듬히 내려다본 ${name}. 벽 ${walls}개, 약 ${size}${other ? `, 겹쳐 그은 ${other.name}${pause(other.name)}${other.size}` : ""}`;

/** 월세 화면(RentTable.tsx), 겹쳐 보기(FirstRoom.tsx)에 나오는 말. 영어 화면은 같은 꼴의 말을 건넨다. */
export const ROOM_WORDS = {
  keep, won, name: shortName, size: pyeong, pause,
  /** 바닥에 눕힌 글자의 크기(cm) */
  letters: { mine: 29, size: 95 },
  title: ["내 방 위에", "동네 방 겹치기"],
  lead: "같은 돈으로 계약된 동네 방이 내 방보다 얼마나 넓은지 겹쳐 봐요. 방을 찍기 전에는 예시 방에 겹쳐요.",
  /** other는 겹친 동네다 */
  picture: (name: string, walls: number, size: string, other: { name: string; size: string } | null) => planLine(name, walls, size, other && { ...other, name: `${other.name} 방` }),
  /** 동네 이름들 위의 작은 제목 */
  suggested: "AI가 추천한 동네", places: "동네", rent: "월세",
  tick: (rent: number) => String(rent), tickUnit: "만 원",
  /** 동네 방을 바탕 방(name)의 모양대로 그린 까닭. 바탕 방도 넓이만 알면 isSquare다. */
  shape: (name: string, isSquare: boolean) => (isSquare ? "모양은 몰라서 두 방을 다 네모로 그렸어요." : `동네 방의 모양은 계약에 없어서 ${josa(name, "과", "와")} 같은 모양으로 그렸어요.`),
  /** 찍기 단추 옆의 짧은 영상 */
  clip: { src: "/sample-scan.mp4", still: "/sample-scan.jpg", drawn: "왼쪽 영상은 컴퓨터로 그린\u00a0방이에요.", play: "영상 틀기", stop: "영상 멈추기" },
  table: {
    title: (name: string) => `이 방이 ${josa(shortName(name), "이면", "면")}`, rent: (mid: number) => `월세 ${won(mid)}`, none: "계약이 적어요",
    area: (area: number) => [`${area}㎡`, pyeong(area)],
    resize: "방 넓이 바꾸기", smaller: "1㎡ 줄이기", larger: "1㎡ 늘리기",
    /** 줄자의 이름, 줄자에 단 깃발, 줄자 끝의 숫자(만 원) */
    flags: "보증금 1,000만 원일 때 이 크기의 월세", flag: (name: string, mid: number) => `${shortName(name)} ${mid}만`, end: (top: number) => `${top}만`,
    few: (names: string[]) => `${josa(names.map(shortName).join(", "), "은", "는")} 이 크기의 계약이 적어요.`,
    /** 맨 아래에 찍어 남긴 방을 나란히 적는 표 */
    seen: {
      title: (n: number) => `본 방 ${n}곳`, empty: (home: boolean) => `방을 보러 갈 때마다 찍어서 남기면 평수와 월세, 보증금이 ${home ? "지금 사는 방 아래에" : "여기에"} 나란히 적혀요.`,
      columns: ["방", "크기", "월세", "보증금"], paid: (money: number | null) => (money === null ? "안\u00a0적음" : won(money).replace(/ 원$/, "")),
    },
  },
};
export type RoomWords = typeof ROOM_WORDS;

/** 방 찍기(ScanRoom.tsx)에 나오는 말과 돌아갈 주소. 영어 화면은 같은 꼴의 말을 건넨다. */
export const SCAN_WORDS = {
  keep, name: shortName, size: pyeong, metres, basis: basisLine,
  /** 고른 동네와 찍은 방(㎡)을 견준 한 줄 */
  wider: (at: SizeRow, area: number | null) => widerLine(at, area === null ? null : { label: "이\u00a0방", area, mine: true }),
  /** 월세 화면의 주소. link는 거기에 동네와 돈을 실은 것이고, linkName은 그 주소에 적히는 동네 이름이다. */
  start: "/", home: "/rent", rents: "/rent", linkName: (name: string) => name, link: (shared: Shared) => `/rent${shareHash(shared)}`,

  title: ["한 바퀴 돌면서", "비춰 주세요"],
  lead: "방 가운데 서서 휴대폰을 세워 들고 천천히 도세요. AI가 창과 문, 벽과 천장을 찾아 확인할 것을 붙이고 평면도를 그려요.",
  sample: "한쪽이 꺾인 방 가운데에서 오른쪽으로 한 바퀴 도는 그림",
  open: "방 찍기", opening: "카메라를 켜고 있어요", again: "다시 찍기", quit: "재지 않고 돌아가기", typeIn: "방 넓이를 알면 직접 넣기",
  privacy: "카메라 화면은 휴대폰 안에서만 읽고 밖으로 보내지 않아요. 처음 한 번 AI 모델 35MB를 받으니 와이파이에서 해 주세요.",
  see: "예시 방으로 보기",
  seeing: "컴퓨터로 그린 방을 AI가 보고 평면도를 그려요. 처음 한 번 AI\u00a0모델\u00a035MB를 받아요.",
  qr: { src: "/qr.svg", alt: "이 화면을 휴대폰으로 여는 QR 코드", say: "내 방은 휴대폰으로 찍어요. 카메라로 비추면 이 화면이 휴대폰에서 열려요." },

  lost: ["벽을 충분히 찾지 못했어요", "천장과 벽이 만나는 선이 화면 위쪽에 보이게 휴대폰을 세워 들고, 불을 켠 채 한 바퀴 다시 돌아 주세요."],
  notYet: "아직 찍을 수 없어요", never: "이 기기에서는 찍을 수 없어요",
  /** 찍지 못한 까닭 */
  troubles: {
    denied: "카메라를 허용하지 않아서 찍을 수 없어요. 브라우저 설정에서 허용해 주세요.",
    noCamera: "카메라를 켜지 못했어요. 컴퓨터라면 휴대폰으로, 카카오톡 안이라면 크롬이나 삼성 인터넷으로 열어 주세요.",
    tiltDenied: "움직임 센서를 허용해야 도는 방향을 알 수 있어요. 브라우저를 완전히 닫았다가 열어서 허용해 주세요.",
    download: "AI 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 찍어 주세요.",
    sample: "예시 방 영상을 틀지 못했어요. 인터넷 연결을 확인하고, 절전 모드면 끄고 다시 눌러 주세요.",
    noTilt: "이 기기는 움직임 센서를 알려 주지 않아서 찍을 수 없어요. 휴대폰으로 열어 주세요.",
    run: "이 브라우저에서는 AI 모델을 돌리지 못해요. 크롬이나 사파리 새 버전으로 열어 주세요.",
  },

  live: "방 찍는 중", stop: "그만 찍기", drawn: "컴퓨터로 그린 예시 방이에요. 따라 돌지 않아도 돼요.",
  loading: "AI 받는 중", early: "먼저 돌아도 괜찮아요", drawing: "평면도 그리는 중", seen: "둘러본 곳", walls: (n: number) => `찾은 벽 ${n}개`, looking: "벽 찾는 중",
  /** 카메라 화면 위에 그리는 이름표 */
  wall: (long: number) => `벽 ${metres(long)}`, hole: (name: Opening["name"]): string => name,
  /** 도는 동안의 안내. 언제 무엇을 말할지는 scan/guide.ts가 고른다. */
  guide: {
    start: "제자리에서 천천히 도세요", keep: "그대로 천천히 도세요", slower: "조금만 천천히 도세요",
    lift: "조금 위로 들어 주세요", good: "좋아요, 그대로 도세요", lower: "조금 아래로 숙여 주세요", upright: "조금 세워 주세요",
    right: "오른쪽을 더 비춰 주세요", left: "왼쪽을 더 비춰 주세요", door: "문을 천장부터 바닥까지 비춰 주세요", over: "다 봤어요, 멈춰도 돼요",
  },

  /** 결과 아래에서 고르는 두 가지 */
  tabs: { label: "찍은 방으로 할 일", check: "확인할 것", compare: "동네 방과 견주기" },
  /** 찍은 방에서 확인할 것(CheckList.tsx) */
  checks: {
    sides: SIDES as readonly string[], facing: "창이 보는 쪽", unknown: "골라 주세요", pick: "고르면 해 드는 시각을 알려 줘요",
    sun: (facing: number, month: number) => `${month}월엔 ${sunHours(facing, month)}`,
    felt: "휴대폰 나침반으로 찾았어요. 다르면 바꿔 주세요.", blind: "앞 건물과 날씨는 몰라서 빼고 계산했어요.",
    done: (n: number, all: number) => `확인할 것 ${all}개 중 ${n}개 봤어요`, order: "창부터 방을 한 바퀴 도는 차례예요",
    basis: (answers: number) => `횟수는 방 구할 때 묻는 질문에 AI가 한 답 ${answers}개에서 셌어요. 보는 방법은 이 사이트가 적었어요.`,
  },

  /** mine은 방금 찍은 방의 이름이다. 보러 간 방일 수도 있어서 내 방이라고 하지 않는다. */
  about: (size: string) => `약 ${size}`, mine: "이\u00a0방",
  /** 바닥에 눕힌 글자의 크기(cm) */
  letters: { mine: 29, size: 95 },
  /** 큰 글씨의 크기를 다른 단위로 적은 것 */
  exact: (area: number) => `${area.toFixed(1)}㎡`,
  slanted: "비스듬한 벽이 있는 방", bent: "한쪽이 꺾인 방", nook: "통로나 움푹한 곳이 있는 방", holes: (name: Opening["name"], n: number) => `${name}\u00a0${n}개`,
  unseen: "벽이 잘 안 보인 곳이 많아서 크게\u00a0틀릴\u00a0수\u00a0있어요.", askew: "사진끼리 잘 이어지지 않아서 크게\u00a0틀릴\u00a0수\u00a0있어요.", noDoor: "문을 위아래로 다 못 봐서 크게\u00a0틀릴\u00a0수\u00a0있어요.",
  picture: (walls: number, size: string, other: { name: string; size: string } | null) => planLine("이\u00a0방", walls, size, other && { ...other, name: `${other.name} 방` }),
  pick: "동네를 누르면 그 동네 방과 견줘 줘요", failed: "신고된 계약을 받지 못했어요", reload: "다시 받기", waiting: "신고된 계약을 찾고 있어요", slow: "연결이 느려서 신고된 계약을 받는 데 조금 걸려요",
  places: "겹쳐 볼 방", ceiling: "천장 높이", high: (metres: string) => `${metres}m`,
  shapes: { 네모: "모양이 달라요? 네모난 방으로 보기", 꺾임: "모양이 달라요? 꺾인 방으로 보기" } satisfies Record<Choice, string>,
  /** high는 어림에 쓴 천장 높이(m) */
  rough: (_high: string) => "화장실처럼 따로 막힌 곳은 빼고 어림한 크기라, 같은 방도 다시 재면 한두 평 달라져요. 천장이 이 높이라고 봤으니, 다르면 밀어서 맞춰 주세요.",
  compare: "이 크기면 동네마다 월세 얼마",

  /** 찍은 방을 남기고 겹쳐 볼 때. keptExample은 예시 방에 겹쳐 볼 방의 이름이다. */
  keptExample: "예시로 남겨 둔 방", keptName: (as: KeptRoom["as"]) => (as === "home" ? "지금 사는 방" : `본\u00a0방\u00a0${as}`),
  laid: laidLines, laidPicture: planLine, pause,
  /** doubtful은 크게 틀릴 수 있는 방의 이름 */
  laidRough: (doubtful?: string) => `두 방 다 어림한 크기라 차이도 어림이에요.${doubtful ? ` ${josa(doubtful, "은", "는")} 크게\u00a0틀릴\u00a0수\u00a0있어요.` : ""}`,
  kept: {
    keep: { home: "지금 사는 방으로 남기기", seen: "본 방으로 남기기" },
    done: (as: KeptRoom["as"]) => (as === "home" ? "지금 사는 방으로 남겼어요" : `본\u00a0방\u00a0${as}${"036".includes(String(as % 10)) ? "으로" : "로"} 남겼어요`),
    /** 돈을 적는 칸의 1이 몇 원인지. 만 원으로 적는다 */
    won: 10_000,
    deposit: "보증금 (만\u00a0원)", rent: "월세 (만\u00a0원)", remove: "지우기", undo: "되돌리기", removed: (name: string) => `${josa(name, "을", "를")} 지웠어요.`,
    only: "이\u00a0기기에만 남아요.", blank: "돈은 비워 둬도 돼요.", swapped: "앞서 남긴 지금 사는 방과 바꿨어요. 지우면 되돌아와요.",
    unsaved: "이 브라우저가 저장을 막고 있어서 이 화면을 떠나면 사라져요.",
    title: "남겨 둔 방", list: "겹쳐 볼 방 두 개", more: "하나 더 누르면 겹쳐 봐요", alone: "하나 더 찍어 남기면 겹쳐 봐요",
    paid: ({ deposit, rent }: Pick<KeptRoom, "deposit" | "rent">) => [deposit === null ? "" : `보증금 ${won(deposit)}`, rent === null ? "" : `월세 ${won(rent)}`].filter(Boolean).join(", "),
    /** 창이 보는 쪽과 확인한 것의 수 */
    looked: ({ facing, checked }: Pick<KeptRoom, "facing" | "checked">) => [...(facing === null ? [] : [`${sideOf(facing)} 창`]), ...(checked.length ? [`${checked.length}개 확인함`] : [])],
    day: (iso: string) => `${dayName(iso)}에 찍음`, doubt: "크게\u00a0틀릴\u00a0수\u00a0있어요",
    /** 월세 화면에서 남겨 둔 방으로 가는 링크 */
    link: (n: number) => (n > 1 ? `찍어 둔 방 ${n}개 겹쳐 보기` : "찍어 둔 방 보기"),
  },

  /** 예시 방을 찍을 때 위의 말 대신 쓰는 말 */
  example: {
    opening: "예시 방을 여는 중이에요", early: "다 받으면 영상이 시작돼요", again: "다시 보기", notYet: "예시 방을 열지 못했어요", never: "여기서는 볼 수 없어요",
    lost: ["벽을 충분히 찾지 못했어요", "다시 보기를 누르면 AI가 예시 방을 처음부터 다시 찾아요."],
    about: (size: string) => `예시 방은 약\u00a0${size}`, mine: "예시\u00a0방", letters: { mine: 29, size: 95 },
    wider: (at: SizeRow, area: number | null) => widerLine(at, area === null ? null : { label: "예시\u00a0방", area, mine: true }),
    picture: (walls: number, size: string, other: { name: string; size: string } | null) => planLine("예시 방", walls, size, other && { ...other, name: `${other.name} 방` }),
    rough: (_high: string) => "컴퓨터로 12.8㎡가 되게 그린 방이에요. AI는 그 숫자를 모르고 영상만 보고 쟀어요. 천장이 이 높이라고 보고 어림한 넓이예요.",
  },
};
export type ScanWords = typeof SCAN_WORDS;

/** 그 쪽을 보는 창에 그 달에 해가 바로 드는 시각. 앞 건물과 날씨는 모르므로 시간 단위로만 말한다. */
export function sunHours(facing: number, month: number): string {
  const spans = sunlightIn(facing, month).map(({ from, to }) => [Math.ceil(from / 60), Math.floor(to / 60)] as const).filter(([from, to]) => to > from);
  return spans.length ? `${spans.map(([from, to]) => `${from}\u2060~\u2060${to}시`).join(", ")}에 해가 들어요` : "해가 바로 안 들어요";
}
/** 첫 화면에서 방을 둘러볼 때 */
export const LOOK_WORDS = {
  title: ["자취방을 비추면", "확인할 것이 붙어요"], open: "내 방 비추기",
  look: { view: "컴퓨터로 그린 예시 방", drag: "옆으로 밀어서 둘러보세요", turn: "휴대폰을 돌려서 둘러보세요", spots: "방에서 확인할 것" },
  count: (answers: number) => `AI가 ${answers}번 말했어요`,
  basis: (answers: number) => `방 구할 때 묻는 질문에 AI가 한 답 ${answers}개에서 확인하라고 한 것을 셌어요.`,
  sun: (facing: number, month: number) => `${sideOf(facing)} 창이라 ${month}월엔 ${sunHours(facing, month)}`,
  facing: (answers: number, facing: number) => `AI 답 ${answers}개 중 창이 어느 쪽인지 보라고 한 답은 ${facing}개예요. 방을 비추면 나침반으로 찾아요.`,
  size: "한 바퀴 비추면 나와요. 이 방은 약 3.9평이에요",
};
/** 방에서 볼 수 있는 것을 어떻게 볼지. AI가 한 말이 아니라 이 사이트가 적은 것이다. */
export const CHECK_TIPS: Partial<Record<Topic, string>> = {
  sun: "커튼을 걷고 불을 끈 채로 얼마나 밝은지 보세요",
  air: "창을 열어 보고 화장실에도 창이나 환풍기가 있는지 보세요",
  mold: "천장 구석의 벽지가 들뜨거나 얼룩졌는지 보세요",
  noise: "옆집 쪽 벽에 붙어서 1분만 조용히 들어 보세요",
  lock: "문을 직접 잠가 보고 공동현관도 확인하세요",
  night: "집에서 역까지 밤에 한 번 걸어 보세요",
  water: "세면대와 샤워기를 같이 틀고 물이 잘 빠지나 보세요",
  option: "에어컨과 세탁기를 켜 보고 누구 것인지 물어보세요",
  heat: "보일러를 켜고 더운물이 나올 때까지 기다려 보세요",
};

/** 주소에 적힌 동네 이름. 깨진 주소면 null */
export function nameIn(param: string): string | null {
  try {
    return decodeURIComponent(param);
  } catch {
    return null;
  }
}
