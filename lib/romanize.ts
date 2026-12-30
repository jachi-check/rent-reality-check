import { AREAS, DONGS, OUTSIDE } from "../data/places.ts";
import { resolvePlace } from "./places.ts";
import { GU_NAMES, type DongKey, type Place } from "./types.ts";

const FIRST = "g kk n d tt r m b pp s ss  j jj ch k t p h".split(" ");
const VOWEL = "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split(" ");
const LAST = " k k k n n n t l k m l l l p l m p p t t ng t t k t p t".split(" ");
const NASAL: Record<string, string> = { k: "ng", t: "n", p: "m" };

function join(last: string, first: string, syllable: string): string {
  if (first === "") return ({ k: "g", t: "d", p: "b", l: "r" } as Record<string, string>)[last] ?? last;
  // 신림은 Sillim이지만 길 이름 신문로는 Sinmunno다
  if (first === "r" && last) return last === "l" || (last === "n" && syllable !== "로") ? "ll" : `${NASAL[last] ?? last}n`;
  if (first === "n" && last === "l") return "ll";
  if (first === "n" || first === "m") return (NASAL[last] ?? last) + first;
  return last + first;
}

/** 국어의 로마자 표기법. 이름 안에서 이어지는 소리까지 적는다. 왕십리 → wangsimni */
export function romanize(word: string): string {
  let out = "";
  let last = "";
  for (const syllable of word) {
    const code = syllable.charCodeAt(0) - 0xac00;
    if (code < 0 || code >= 11172) {
      out += last + syllable;
      last = "";
      continue;
    }
    out += join(last, FIRST[Math.floor(code / 588)]!, syllable) + VOWEL[Math.floor((code % 588) / 28)]!;
    last = LAST[code % 28]!;
  }
  return out + last;
}
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** 소리대로 적으면 영어권에서 못 알아보는 이름 */
const KNOWN: Record<string, string> = {
  홍대: "Hongdae", 홍대입구: "Hongik Univ. Station", 건대: "Konkuk Univ.", 건대입구: "Konkuk Univ. Station",
  서울대입구: "Seoul Nat'l Univ. Station", 서울대벤처타운: "Seoul Nat'l Univ. Venture Town", 숭실대입구: "Soongsil Univ. Station",
  구로디지털단지: "Guro Digital Complex", 가산디지털단지: "Gasan Digital Complex", 문래예술창작촌: "Mullae Art Village",
  영등포구청: "Yeongdeungpo-gu Office", 샤로수길: "Sharosu-gil", 서울: "Seoul",
};

/** 관악구 → Gwanak-gu, 성수동1가 → Seongsu-dong 1-ga, 상도1동 → Sangdo 1-dong */
export function englishWord(word: string): string {
  if (KNOWN[word]) return KNOWN[word];
  const [, stem = word, before, unit, ga] = word.match(/^(.+?)(\d*)(동|구)?(?:(\d+)가)?$/) ?? [];
  const name = capital(romanize(stem));
  if (!unit) return ga ?? before ? `${name} ${ga ?? before}${ga ? "-ga" : ""}` : name;
  return `${name}${before ? ` ${before}` : ""}-${unit === "동" ? "dong" : "gu"}${ga ? ` ${ga}-ga` : ""}`;
}
export const englishDong = (key: DongKey) => englishWord(key.split(" ")[1]!);

/** 화면 이름을 영어로. 여러 동을 늘어놓은 이름은 null */
export function englishPlace(name: string, place: Place): string | null {
  if (place.scope === "seoul") return "Seoul";
  if (place.scope === "gu") return englishWord(place.gu);
  if (place.scope !== "dongs") return null;
  const word = place.dongs.length === 1 ? place.dongs[0]!.split(" ")[1]! : name.replace(/\(.*\)$/, "").replace(/^\S+구 /, "");
  return /^[가-힣\d]+$/.test(word) ? `${englishWord(word)}, ${englishWord(place.gu)}` : null;
}

/** 붙임표, 빈칸, 대소문자, Sh와 S의 차이를 지운다. */
const fold = (s: string) => s.toLowerCase().replace(/[^a-z\d]/g, "").replace(/sh/g, "s");

const korean = new Map<string, string>();
const learn = (english: string, word: string) => {
  const key = fold(english);
  if (!korean.has(key)) korean.set(key, word);
};
// 앞에서 배운 뜻이 이긴다: 구, 부르는 이름, 동 순서
for (const gu of GU_NAMES) for (const word of [gu, gu.slice(0, -1)]) if (word.length > 1) learn(englishWord(word), gu);
for (const [names] of AREAS) for (const word of names.split(" ")) learn(englishWord(word), word);
for (const [english, word] of [["hongik university", "홍대입구"], ["konkuk university", "건대입구"], ["seoul national university", "서울대입구"], ["snu", "서울대입구"], ["soongsil university", "숭실대입구"], ["seoul", "서울"]] as const) learn(english, word);
for (const dong of Object.values(DONGS).flatMap((d) => d.split(" "))) {
  const whole = dong.replace(/\d+가$/, "");
  for (const word of [dong, whole]) learn(englishWord(word), word);
  if (whole.endsWith("동")) learn(romanize(whole.replace(/\d*동$/, "")), whole);
}
for (const word of OUTSIDE) learn(englishWord(word), word);

/** "Sinsa-dong, Gangnam-gu" → "강남구 신사동". 모르는 낱말이 하나라도 있으면 null. 한글은 그대로 둔다. */
export function koreanName(text: string): string | null {
  if (/[가-힣]/.test(text)) return text;
  const words = text.toLowerCase().replace(/univ\b\.?/g, "university").replace(/nat'l/g, "national").split(/[\s,()/]+/)
    .filter((w) => w && !/^(korea|south|station|stn|area|neighbou?rhood|district|city|near|in|the)\.?$/.test(w));
  const found: string[] = [];
  for (let i = 0; i < words.length; ) {
    let size = Math.min(4, words.length - i);
    while (size > 0 && !korean.has(fold(words.slice(i, i + size).join("")))) size--;
    if (size === 0) return null;
    found.push(korean.get(fold(words.slice(i, i + size).join("")))!);
    i += size;
  }
  // 구를 앞에 두고, "강남구 서울"의 서울은 resolvePlace가 걸러 낸다
  return found.length ? found.sort((a, b) => Number(b.endsWith("구")) - Number(a.endsWith("구"))).join(" ") : null;
}

/** 이 이름의 동이 여러 구에 있으면 그 구들 */
export const gusOf = (word: string) => GU_NAMES.filter((gu) => DONGS[gu].split(" ").some((d) => d === word || d.replace(/\d+가$/, "") === word));

export const placeFrom = (text: string): Place => {
  const name = koreanName(text);
  return name === null ? { scope: "unknown" } : resolvePlace(name);
};
