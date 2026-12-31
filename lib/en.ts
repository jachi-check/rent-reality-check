import { areaLines } from "./gap.ts";
import type { RoomCheck } from "./room.ts";
import { englishPlace } from "./romanize.ts";
import { ENOUGH, type Money, opening, type Opening, type Rank, shareHash, type Shared, type SizeRow } from "./size.ts";
import type { House, Verdict } from "./types.ts";
import { MIN_CONTRACTS } from "./verdict.ts";
import type { Checked, PlacePage, Site } from "./view.ts";
import type { Other, RoomWords, ScanWords } from "./words.ts";

/** 영어 화면과 에이전트 답에 쓰는 말. 안에서 쓰는 단위는 만 원이고, 밖으로는 원으로 적는다. */
export const wonOf = (man: number) => Math.round(man * 10) * 1000;
export const money = (man: number) => `₩${wonOf(man).toLocaleString("en-US")}`;
/** 줄자 위 이름표처럼 좁은 자리에. ₩618K */
export const short = (man: number) => `₩${(wonOf(man) / 1000).toLocaleString("en-US")}K`;
export const share = (part: number) => `${(part * 100).toFixed(1)}%`;
export const contractCount = (n: number) => `${n.toLocaleString("en-US")} reported ${n === 1 ? "contract" : "contracts"}`;

export const HOUSE_EN: Record<House, string> = { 단독다가구: "Multi-family house", 연립다세대: "Villa", 오피스텔: "Officetel" };

const day = (iso: string, year: boolean) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", ...(year && { year: "numeric" }) });
export const dayEn = (iso: string) => day(iso, true);
/** "December 20" */
export const weekEn = (iso: string) => day(iso, false);
/** "October 1 to December 31, 2025" */
export const periodEn = (from: string, to: string) => `${day(from, from.slice(0, 4) !== to.slice(0, 4))} to ${day(to, true)}`;
export const coversEn = ({ from, to, areaMax }: { from: string; to: string; areaMax: number }) =>
  `New monthly-rent contracts signed ${periodEn(from, to)} and reported to the city, homes of ${areaMax} m² or less, apartments not included`;

/** 계약 자료가 AI의 답보다 두 달 넘게 앞서면 그 사실을 밝힌다. */
export function ageEn(contractsTo: string, week: string): string {
  const months = Math.round((Date.parse(week) - Date.parse(contractsTo)) / (30.44 * 86_400_000));
  return months < 2 ? "" : `The contracts were signed about ${months === 12 ? "a year" : `${months} months`} before that AI answer.`;
}

const tooFew = (place: string, n: number) =>
  `There ${n === 1 ? "is" : "are"} only ${contractCount(n)} in ${place}. No share is given when there are fewer than ${MIN_CONTRACTS}. Try the wider district.`;

export const roomSentence = (place: string, check: RoomCheck) =>
  check.kind === "tooFew"
    ? tooFew(place, check.n)
    : `${share(check.share)} of ${contractCount(check.n)} in ${place} are cheaper than this room.`;

/** "Sillim-dong, Gwanak-gu" → "Sillim-dong" */
export const shortEn = (name: string) => name.split(",")[0]!;
export const sqft = (area: number) => Math.round(area * 10.7639);
export const sizeEn = (area: number) => `${area} m² (${sqft(area)} sq ft)`;

/** 같은 돈으로 계약된 두 동네의 방을 견준 한 문장. 지은 해까지 붙이는 것도, 적으면 재지 않는 것도 words.ts의 sizeLine과 같다. */
export function sizeLineEn(here: SizeRow, there: SizeRow): string {
  if (!here.room && !there.room) return "Both places have too few reported contracts for this money. Try another rent or house type.";
  if (!here.room || !there.room) {
    const [few, other] = here.room ? [there, here] : [here, there];
    return `For this money, ${few.name} has ${contractCount(few.n)}, so it was not measured. ${other.name} has ${other.n}.`;
  }
  const wider = Math.round((there.room.area - here.room.area) * 10) / 10;
  // 화면에 적힌 두 크기의 차와 같게
  const feet = Math.abs(sqft(there.room.area) - sqft(here.room.area));
  const newer = there.room.built !== null && here.room.built !== null ? there.room.built - here.room.built : null;
  const years = Math.abs(newer ?? 0);
  return `For the same money, the ${there.name} room is ${wider === 0 ? "the same size" : `${Math.abs(wider)} m² (${feet} sq ft) ${wider > 0 ? "larger" : "smaller"}`}${
    newer === null ? "" : newer === 0 ? " and the same age" : ` and ${years} ${years === 1 ? "year" : "years"} ${newer < 0 ? "older" : "newer"}`}.`;
}

/** 첫 화면 그림 아래의 한 줄. 늘 넓은 쪽을 말하고, 피트는 화면에 적힌 두 크기의 차와 같다. words.ts의 widerLine과 같다. */
export function widerLineEn(here: SizeRow, other: Other | null): string {
  const name = shortEn(here.name);
  if (!here.room || !other) return `Too few contracts were reported in ${name} at this rent.`;
  const wider = Math.round((other.area - here.room.area) * 10) / 10;
  const more = `${Math.abs(wider)} m² (${Math.abs(sqft(other.area) - sqft(here.room.area))} sq ft)`;
  if (other.mine) {
    const seen = `${other.label[0]!.toLowerCase()}${other.label.slice(1)}`;
    return wider === 0 ? `${other.label} is the same size as a typical ${name} room.` : wider > 0 ? `${other.label} is ${more} larger than a typical ${name} room.` : `A typical ${name} room is ${more} larger than ${seen}.`;
  }
  if (wider === 0) return `For the same money, rooms in ${name} and ${other.label} are the same size.`;
  return `For the same money, you’d get ${more} more in ${wider > 0 ? other.label : `${name} than in ${other.label}`}.`;
}
/** 방 크기 옆에 두는 조건. words.ts의 basisLine과 같다. */
export function basisLineEn({ house, deposit, rent }: Money, { name, n, room }: SizeRow): string {
  const at = `in ${shortEn(name)} at about ${money(rent)} a month with a ${money(deposit)} deposit (${HOUSE_EN[house].toLowerCase()}s only)`;
  if (!room) return `${n === 0 ? "No contracts were" : n === 1 ? "Only 1 contract was" : `Only ${n} contracts were`} reported ${at}. A size needs at least ${MIN_CONTRACTS}.`;
  return `This is the middle size of ${contractCount(n)} ${at}. It includes the kitchen and bathroom.`;
}

/** 첫 화면의 방 모형과 건물 그림에 나오는 말. 한국어는 words.ts의 ROOM_WORDS다. */
export const ROOM_WORDS_EN: RoomWords = {
  keep: (line) => keepEn(line), won: money, name: shortEn, size: (area) => `${area} m²`,
  // 로마자 이름은 한글 이름의 세 배쯤 길다. 가장 좁은 방의 바닥에도 들어가는 크기다
  letters: { name: (name) => Math.min(29, 400 / name.length), size: 64 },
  title: ["AI picked the spot.", "Here’s the room."],
  lead: "Tap a neighborhood or slide the rent. The walls move to match contracts reported in Seoul.",
  picture: (name, size, other, inside) => `A room in ${name}, ${size}${other ? `, with ${inside ? `${other} painted inside it` : `an outline of ${other}`}` : ""}`,
  unknown: "Size unknown", places: "Neighborhood", rent: "Monthly rent",
  tick: short, tickUnit: "",
  shape: "Contracts don’t say what shape a room is, so it’s drawn as a square.",
  building: {
    title: ["Same rent,", "different room"],
    lead: (n) => `Here are ${n} Seoul neighborhoods AI recommends, measured from reported contracts. The longer the room, the bigger it is.`,
    rent: "Rent", change: "Change the rent", lower: "Lower the rent", raise: "Raise the rent", few: "Too few",
  },
};

const ordinal = new Intl.PluralRules("en", { type: "ordinal" });
const nth = (n: number) => n + (({ one: "st", two: "nd", few: "rd" } as Record<string, string>)[ordinal.select(n)] ?? "th");
/** 이 동네 방이 같은 돈으로 작은 편인지 큰 편인지. words.ts의 rankLine과 같다. */
export function rankLineEn(name: string, { narrow, wide, of }: Rank, mostSaid: boolean): string {
  const [at, size] = narrow <= wide ? [narrow, "smallest"] : [wide, "largest"];
  return `${name}${mostSaid ? ", the neighborhood AIs named most," : ""} has the ${at === 1 ? "" : `${nth(at)} `}${size} rooms of ${of} AI-named neighborhoods for this money. Only places with ${ENOUGH} or more of these contracts are counted.`;
}

export const metresEn = (v: number) => `${v.toFixed(1)} m`;

/** 주소에서는 쉼표가 칸을 나누므로 이름의 쉼표를 뺀다. "Sillim-dong Gwanak-gu" */
export const linkName = (name: string) => name.replace(",", "");
/** 동네와 돈을 담은 영어 화면 주소. 읽는 쪽은 RoomCheckEn.tsx와 ScanRoom.tsx다. */
export const linkEn = (shared: Shared, to = "/en") => `${to}${shareHash({ ...shared, here: linkName(shared.here), there: linkName(shared.there) })}`;

const HOLES = { 창: "window", 문: "door" };
/** 방 찍기(ScanRoom.tsx)에 나오는 말. 한국어는 words.ts의 SCAN_WORDS다. */
export const SCAN_WORDS_EN: ScanWords = {
  keep: (line) => keepEn(line), name: shortEn, size: ROOM_WORDS_EN.size, metres: metresEn, basis: basisLineEn,
  wider: (at, area) => widerLineEn(at, area === null ? null : { label: "Your room", area, mine: true }),
  home: "/en", linkName, link: (shared) => linkEn(shared),

  title: ["Turn around once.", "Get a floor plan."],
  lead: "Stand in the middle of the room, hold your phone upright and turn slowly. AI finds the walls, ceiling, windows and doors, and draws the plan.",
  sample: "An arrow turning right, all the way around, in the middle of an L-shaped room",
  open: "Scan my room", opening: "Turning on the camera", again: "Scan again", quit: "Go back without measuring", typeIn: "Type the size if you know it",
  privacy: "The camera view is read on your phone and isn’t sent anywhere. The first time, a 35 MB AI model is downloaded, so use Wi-Fi.",
  see: "Try a sample room",
  seeing: "AI looks around a computer-drawn room and draws its floor plan. The first time, a 35\u00a0MB AI model is downloaded.",
  qr: { src: "/qr-en.svg", alt: "QR code that opens this page on your phone", say: "Your own room needs a phone. Point its camera here to open this page." },

  lost: ["Not enough walls were found", "Turn the lights on and hold the phone upright, so the line where the walls meet the ceiling shows near the top of the screen. Then go around once more."],
  notYet: "Can’t scan yet", never: "This device can’t scan a room",
  troubles: {
    denied: "The camera isn’t allowed, so your room can’t be scanned. Allow it in your browser settings.",
    noCamera: "The camera didn’t turn on. If you’re on a computer, open this page on your phone. If you’re inside an app like Instagram or KakaoTalk, open it in Chrome or Safari.",
    tiltDenied: "The motion sensor has to be allowed to tell which way you turn. Close the browser completely, open it again and allow it.",
    download: "The AI model didn’t download. Check your connection and scan again.",
    sample: "The sample video didn’t play. Check your connection, turn off low power mode and try again.",
    noTilt: "This device doesn’t report how it moves, so it can’t scan a room. Open this page on your phone.",
    run: "This browser can’t run the AI model. Open this page in a recent Chrome or Safari.",
  },

  live: "Scanning the room", stop: "Stop scanning", drawn: "A computer-drawn sample. You don’t have to turn.",
  loading: "Getting the AI", early: "You can start turning", drawing: "Drawing the plan", seen: "Seen so far", walls: (n) => `${n} walls`, looking: "Looking for walls",
  wall: (long) => `wall ${metresEn(long)}`, hole: (name) => HOLES[name],
  guide: {
    start: "Stay on the spot and turn slowly", keep: "Keep turning slowly", slower: "Turn a little slower",
    lift: "Tilt up a little", good: "Good, keep turning", lower: "Tilt down a little", upright: "Hold it more upright",
    right: "Show more to the right", left: "Show more to the left", door: "Show a door from ceiling to floor", over: "All done, you can stop",
  },

  about: (size) => `About ${size}`, mine: "Your room", letters: { mine: 56, size: 95 }, exact: (area) => `${sqft(area)} sq ft`,
  slanted: "one slanted wall", bent: "L-\u2060shaped", nook: "a hallway or nook", holes: (name, n) => `${n}\u00a0${HOLES[name]}${n === 1 ? "" : "s"}`,
  unseen: "Many walls were hard to see, so this could be far off.", noDoor: "No door was seen from top to bottom, so this could be far off.",
  picture: (walls, size, other) => `Your room from above, at an angle. ${walls} walls, about ${size}${other ? `, with an outline of a ${shortEn(other.name)} room, ${other.size}` : ""}`,
  pick: "Tap a neighborhood to compare its rooms", failed: "The reported contracts did not load.", waiting: "Looking up the reported contracts.",
  places: "Neighborhood to compare", ceiling: "Ceiling height", high: (metres) => `${metres} m`,
  shapes: { 네모: "Wrong shape? Make it a rectangle", 꺾임: "Wrong shape? Make it L-shaped" },
  rough: (high) => `This is an estimate, and scanning the same room again can change it by 35 to 70 sq ft. Closed-off spaces like the bathroom are left out. It takes the ceiling as ${high} m high, so move the slider if yours is different.`,
  compare: "Compare at other rents",

  example: {
    opening: "Opening the sample room", early: "The video starts after this", again: "Watch again", notYet: "The sample room didn’t open", never: "It can’t run here",
    lost: ["Not enough walls were found", "Watch again, and the AI looks for the sample room’s walls from the start."],
    about: (size) => `Sample: about\u00a0${size}`, mine: "Sample room", letters: { mine: 46, size: 95 },
    wider: (at, area) => widerLineEn(at, area === null ? null : { label: "The sample room", area, mine: true }),
    picture: (walls, size, other) => `The sample room from above, at an angle. ${walls} walls, about ${size}${other ? `, with an outline of a ${shortEn(other.name)} room, ${other.size}` : ""}`,
    rough: (high) => `This room was drawn on a computer to be ${sizeEn(12.8)}. The AI doesn’t know that number and only sees the video. The size is an estimate that takes the ceiling as ${high} m high.`,
  },
};

/** AI가 말한 금액. 가장 높음 → "the highest rent in Seoul" */
export function saidEn({ said, range }: Pick<Checked, "said" | "range">, format = money): string {
  if (!range) return `the ${said.includes("높") ? "highest" : "lowest"} rent in Seoul`;
  // 금액 하나만 말했으면 range는 그 금액 한 칸이다. "53만~55만"은 55만까지, "30만 원대"는 40만 앞까지
  if (range.to - range.from < 1.01) return format(range.from);
  return /~(?!.*대)/.test(said) ? `${format(range.from)} to ${format(range.to - 1)}` : `${format(range.from)} to under ${format(range.to)}`;
}

const hrefOf = (name: string) => `/n/${encodeURIComponent(name)}`;
/** 영어 이름을 단 동네. href는 한국어 화면 주소다. 여러 동을 늘어놓은 곳은 영어 이름이 없어 뺀다. */
export const namedEn = (places: PlacePage[]) => places.flatMap((p) => {
  const name = englishPlace(p.name, p.place);
  return name ? [{ ...p, name, href: hrefOf(p.name) }] : [];
});
/** 처음 화면. 고르는 규칙은 한국어와 같은 opening이고, 거기서 동네를 찾는 주소만 영어 이름으로 바꿔 건넨다. */
export function openingEn({ places, book }: Pick<Site, "places" | "book">, claims: Checked[]): Opening {
  const named = namedEn(places);
  return opening({ places: named, book }, claims.flatMap((c) => {
    const at = named.find((p) => p.href === c.placeHref);
    return at ? [{ ...c, placeHref: hrefOf(at.name) }] : [];
  }));
}
/** AI가 말한 월세로 쟀을 때, 월세 칸의 금액이 어디서 왔는지 적는다. range = 구간으로 말했으면 그 구간 */
export const leadEn = (place: string, rent: number, range: string | null) =>
  `${money(rent)} is the ${range ? `middle of the ${range}` : "rent"} an AI mentioned for ${shortEn(place)}.`;

/** AI 답 가운데 구나 동의 월세를 금액으로 말한 답과 방 넓이를 적은 답. 세는 일은 gap.ts의 areaLines에 맡기고 그 문장의 숫자만 꺼낸다. */
export function areaLineEn(...counted: Parameters<typeof areaLines>): string {
  const [, area, rent] = areaLines(...counted).join(" ").match(/\d+/g)!;
  return `${rent} of them named a rent in won for a neighborhood or district, leaving out prices that include goshiwon (tiny rooms), and ${area} gave a room size in m² or pyeong.`;
}

/** 비율을 낼 때 보증금을 맞췄는지. 방 크기를 잰 ₩10,000,000과 섞여 읽히지 않게 적는다. */
export const countedByEn = (v: Verdict) =>
  v.kind === "average" || (v.kind === "band" && v.converted) ? `Every deposit is moved to ${money(1000)} first.` : v.kind === "band" || v.kind === "median" ? "Deposits of any size are counted." : "";

/** [크게 보일 결과, 덧붙이는 말]. 도우미에게는 둘을 이어서 준다. */
export function verdictLines(place: string, v: Verdict): [string, string] {
  switch (v.kind) {
    case "band":
      return [`${share(v.share)} of ${contractCount(v.n)} in ${place} fall in that range.`,
        `Across all of them, the middle rent is ${money(v.rentMedian)}${v.converted ? " after every deposit is moved to ₩10,000,000" : ` and the middle deposit is ${money(v.depositMedian)}`}.`];
    case "average":
      return [`${share(v.atOrBelow)} of ${contractCount(v.n)} in ${place} are at or below that amount.`,
        `Their average is ${money(v.mean)}, after every deposit is moved to ₩10,000,000.`];
    case "median":
      return [`${share(v.atOrBelow)} of ${contractCount(v.n)} in ${place} are at or below that amount.`,
        `Across all of them, the middle rent is ${money(v.rentMedian)} and the middle deposit is ${money(v.depositMedian)}.`];
    case "rank":
      return [`By the middle rent of reported contracts, ${place} is number ${v.rank} of ${v.of} Seoul districts, counting from the cheapest.`,
        `Its middle rent is ${money(v.median)} after every deposit is moved to ₩10,000,000.`];
    case "tooFew":
      return [tooFew(place, v.n), ""];
    case "notCompared":
      return [`${place} could not be matched to reported contracts in Seoul.`, ""];
  }
}
export const verdictSentence = (place: string, v: Verdict) => verdictLines(place, v).join(" ").trim();

/** "Nowon-gu", "108 sq ft", "10 m²", "3.6 m", "13 years"가 가운데에서 줄을 바꾸지 않게 한다. */
export const keepEn = (line: string) => line.replace(/-(?=(?:gu|dong|ga)\b)/g, "-\u2060")
  .replace(/(\d) (?=sq|m\b|years?\b)/g, "$1\u00a0").replace(/sq ft/g, "sq\u00a0ft").replace(/ × /g, "\u00a0×\u00a0").replace(/m² (?=\(\d)/g, "m²\u00a0");
