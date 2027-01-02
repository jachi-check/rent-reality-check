import type { Topic } from "./asked.ts";
import { areaLines } from "./gap.ts";
import { NEXT_WORDS, type NextWords } from "./questions.ts";
import type { RoomCheck } from "./room.ts";
import { englishPlace } from "./romanize.ts";
import { sunlightIn } from "./sun.ts";
import { ENOUGH, type Money, opening, type Opening, type Rank, NEAR_AREA, type RentRow, shareHash, type Shared, type SizeRow } from "./size.ts";
import type { House, Verdict } from "./types.ts";
import { MIN_CONTRACTS } from "./verdict.ts";
import type { Checked, PlacePage, Site } from "./view.ts";
import type { Laid, LOOK_WORDS, Other, RoomWords, ScanWords } from "./words.ts";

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

/** "Sillim-dong, Gwanak-gu" → "Sillim". 구 이름은 "Nowon-gu" 그대로다. */
export const shortEn = (name: string) => name.split(",")[0]!.replace("-dong", "");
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

const widerBy = (from: number, to: number) => Math.round((to - from) * 10) / 10;
const gapEn = (a: number, b: number) => `${Math.abs(widerBy(a, b))} m² (${Math.abs(sqft(a) - sqft(b))} sq ft)`;
const lower = (name: string) => `${name[0]!.toLowerCase()}${name.slice(1)}`;
/** 문장에서 부르는 방 이름. 바닥과 이름표에는 짧게 적는다. "Sample" → "The sample room" */
const calledEn = (name: string) => (/sample$/i.test(name) ? `The ${lower(name)} room` : name);

/** 첫 화면 그림 아래의 한 줄. 늘 넓은 쪽을 말하고, 피트는 화면에 적힌 두 크기의 차와 같다. words.ts의 widerLine과 같다. */
export function widerLineEn(here: SizeRow, other: Other | null): string {
  const name = shortEn(here.name);
  if (!here.room || !other) return `Too few contracts were reported in ${name} at this rent.`;
  const wider = widerBy(here.room.area, other.area), more = gapEn(here.room.area, other.area);
  if (other.mine) {
    const seen = calledEn(other.label);
    return wider === 0 ? `${seen} is the same size as a ${name} room.` : wider > 0 ? `${seen} is ${more} larger than a ${name} room.` : `A ${name} room is ${more} larger than ${lower(seen)}.`;
  }
  if (wider === 0) return `For the same money, rooms in ${name} and ${other.label} are the same size.`;
  return `For the same money, you’d get ${more} more in ${wider > 0 ? other.label : `${name} than in ${other.label}`}.`;
}
/** 찍은 두 방을 견준 말을 한 줄에 하나씩. 고르는 규칙은 words.ts의 laidLines와 같고, 비슷하다고 보는 1 m²는 거기의 0.3평이다. */
export function laidLinesEn(mine: Laid, other: Laid): string[] {
  const wider = widerBy(mine.area, other.area), more = (by: number) => calledEn((by > 0 ? other : mine).name);
  const [rent, deposit] = (["rent", "deposit"] as const).map((key) => (mine[key] === null || other[key] === null ? null : other[key] - mine[key])) as [number | null, number | null];
  const lines = [Math.abs(wider) <= 1 ? "The two rooms are about the same size." : `${more(wider)} is ${gapEn(mine.area, other.area)} larger.`];
  if (rent !== null) lines.push(rent === 0 ? "The rent is the same." : `${more(rent)} costs ${money(Math.abs(rent))} more a month.`);
  if (deposit === 0) lines.push("The deposit is the same.");
  // 월세 줄에서 부른 방의 이야기를 이어 간다
  else if (deposit !== null) lines.push(rent ? `Its deposit is ${money(Math.abs(deposit))} ${rent * deposit > 0 ? "higher" : "lower"}.` : `${more(deposit)} has a deposit ${money(Math.abs(deposit))} higher.`);
  return lines;
}
/** 찍은 방의 넓이가 크게 틀릴 수 있을 때. 까닭은 찍은 화면에서만 말한다. */
export const doubtEn = (name: string) => `The size of ${lower(calledEn(name))} could be far off.`;
/** 찍은 방의 넓이에 무엇이 빠졌는지 */
export const leftOutEn = (name: string) => `The size of ${lower(calledEn(name))} is an estimate that leaves out closed-off spaces like the bathroom.`;
/** 방 크기 옆에 두는 조건. words.ts의 basisLine과 같다. */
export function basisLineEn({ house, deposit, rent }: Money, { name, n, room }: SizeRow): string {
  const at = `in ${shortEn(name)} at about ${money(rent)} a month with a ${money(deposit)} deposit (${HOUSE_EN[house].toLowerCase()}s only)`;
  if (!room) return `${n === 0 ? "No contracts were" : n === 1 ? "Only 1 contract was" : `Only ${n} contracts were`} reported ${at}. A size needs at least ${MIN_CONTRACTS}.`;
  return `This is the middle size of ${contractCount(n)} ${at}. It includes the kitchen and bathroom.`;
}

/** 방 이름과 크기 사이. "Room 2 20 m²"가 한 숫자로 읽히지 않게 번호 뒤에는 쉼표를 넣는다. */
const pause = (name: string) => (/\d$/.test(name) ? ", " : " ");
/** 방 그림을 못 보는 사람에게 읽어 줄 말 */
const planLineEn = (name: string, walls: number, size: string, other: { name: string; size: string } | null) =>
  `${calledEn(name)} from above, at an angle. ${walls} walls, about ${size}${other ? `, with an outline of ${lower(calledEn(other.name))}, ${other.size}` : ""}`;
const dongRoom = (other: { name: string; size: string } | null) => other && { ...other, name: `a ${shortEn(other.name)} room` };

/** 첫 화면의 방 모형과 건물 그림에 나오는 말. 한국어는 words.ts의 ROOM_WORDS다. */
export const ROOM_WORDS_EN: RoomWords = {
  keep: (line) => keepEn(line), won: money, name: shortEn, size: (area) => `${area} m²`, pause,
  letters: { mine: 29, size: 95 },
  title: ["Lay a Seoul room", "over yours"],
  lead: "See how much larger or smaller a room for the same money is. Until you scan yours, it goes over a sample room.",
  picture: (name, walls, size, other) => planLineEn(name, walls, size, dongRoom(other)),
  suggested: "Neighborhoods AI recommends", places: "Neighborhood", rent: "Monthly rent",
  tick: (rent) => (rent === 0 ? "₩0" : short(rent)), tickUnit: "",
  shape: (name, isSquare) => (isSquare ? "The shapes aren’t known, so both rooms are drawn as squares." : `The Seoul room copies the shape of ${lower(calledEn(name))}, since contracts don’t give one.`),
  clip: { src: "/sample-scan-en.mp4", still: "/sample-scan-en.jpg", drawn: "The room in the video is computer-\u2060drawn.", play: "Play the video", stop: "Pause the video" },
  table: {
    /** 둘째 줄은 금액이거나 첫 줄에 이어지는 말이다 */
    title: (name) => `Rent in ${shortEn(name)}`, rent: (mid) => `${money(mid)} a month`, none: "needs more contracts",
    area: (area) => [`${area} m²`, `${sqft(area)} sq ft`],
    resize: "Change the room size", smaller: "1 square meter smaller", larger: "1 square meter larger",
    flags: "Rent at this size, ₩10M deposit", flag: (name, mid) => `${shortEn(name)} ${short(mid)}`, end: (top) => `₩${top / 100}M`,
    few: (names) => `${new Intl.ListFormat("en").format(names.map(shortEn))} ${names.length === 1 ? "has" : "have"} few contracts at this size.`,
    seen: {
      title: (n) => (n === 0 ? "Rooms you’ve seen" : `${n} ${n === 1 ? "room" : "rooms"} you’ve seen`), empty: (home) => `Scan each room you visit and save it. Its size, rent and deposit line up here${home ? " under your own room" : ""}.`,
      columns: ["Room", "Size", "Rent", "Deposit"], paid: (won) => (won === null ? "Not\u00a0set" : money(won)),
    },
  },
};

/** 첫 화면 월세의 근거. words.ts의 rentLine과 같다. */
export function rentLineEn(house: House, area: number, { name, n, rent }: RentRow): string {
  const [from, to] = [-NEAR_AREA, NEAR_AREA].map((by) => Math.round((area + by) * 10) / 10), kind = HOUSE_EN[house].toLowerCase();
  if (!rent) return `${shortEn(name)} has ${contractCount(n)} for a ${kind} room of ${from} to ${to} m². With fewer than ${MIN_CONTRACTS}, no rent is shown.`;
  return `Middle rent of ${contractCount(n)} in ${shortEn(name)} for ${kind} rooms of ${from} to ${to} m². Half are ${money(Math.round(rent.from))} to ${money(Math.round(rent.to))}.${rent.built === null ? "" : ` A typical building dates from about ${rent.built}.`}`;
}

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

/** 방에서 확인할 것의 이름. 카메라 화면의 이름표에도 들어가게 짧게 적는다. 한국어는 asked.ts의 TOPICS다. */
export const TOPICS_EN: Record<Topic, string> = {
  sun: "Daylight", air: "Ventilation", lock: "Locks and entry", night: "Streets at night", noise: "Noise", mold: "Mold and leaks", size: "Room size",
  water: "Water and drains", option: "Appliances", heat: "Heating",
  fee: "Maintenance fee", deed: "Property register", insurance: "Deposit return insurance", illegal: "Illegal building work", movein: "Move-in registration",
};
/** 어떻게 볼지. 한국어와 같이 AI가 한 말이 아니라 이 사이트가 적은 것이다(words.ts의 CHECK_TIPS). */
export const CHECK_TIPS_EN: Partial<Record<Topic, string>> = {
  sun: "Open the curtains, turn off the lights and see how bright it is",
  air: "Open the window, and see if the bathroom has a window or a fan",
  mold: "Look for stains or loose wallpaper in the ceiling corners",
  noise: "Stand by the neighbor’s wall and listen quietly for a minute",
  lock: "Lock the door yourself, and check the building entrance too",
  night: "Walk from the station to the building once at night",
  water: "Run the sink and shower together and see if the water drains well",
  option: "Turn on the air conditioner and washer, and ask who owns them",
  heat: "Turn on the boiler and wait for the water to run hot",
};

const SIDES_EN = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const sideEn = (facing: number) => SIDES_EN[Math.round(facing / 45) % 8]!;
const monthEn = (month: number) => new Date(Date.UTC(2027, month - 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long" });
const clock = (hour: number) => (hour === 12 ? "noon" : `${hour % 12}\u00a0${hour < 12 ? "a.m." : "p.m."}`);
const hoursEn = (from: number, to: number) => `${from < 12 === to < 12 || from === 12 ? clock(from).replace(/\u00a0.*/, "") : clock(from)}\u00a0to\u00a0${clock(to)}`;
/** 그 쪽을 보는 창에 그 달에 해가 바로 드는 시각들. 시간 단위로 줄이는 법은 words.ts의 sunHours와 같다. */
const sunEn = (facing: number, month: number) => sunlightIn(facing, month).map(({ from, to }) => [Math.ceil(from / 60), Math.floor(to / 60)] as const).filter(([from, to]) => to > from).map(([from, to]) => hoursEn(from, to)).join(" and ");

/** 첫 화면에서 방을 둘러볼 때. 한국어는 words.ts의 LOOK_WORDS다. */
export const LOOK_WORDS_EN: typeof LOOK_WORDS = {
  title: ["Scan a room and", "see what to check"], open: "Scan my room",
  look: { view: "A computer-drawn sample room", drag: "Drag to look around", turn: "Turn your phone to look around", spots: "Things to check in a room" },
  count: (answers) => `${answers} AI answers`,
  basis: (answers) => `We counted what ${answers} AI answers about finding a room said to check. The quotes are the AIs’ own words. The advice in English is ours.`,
  sun: (facing, month) => { const hours = sunEn(facing, month); return `A ${sideEn(facing)} window gets ${hours ? `${monthEn(month)} sun from ${hours}` : `no direct sun in ${monthEn(month)}`}`; },
  facing: (answers, facing) => `${facing} of ${answers} AI answers said to check its direction. A scan finds it by compass.`,
  size: `One turn measures it. This room is about ${sizeEn(12.8)}`,
};

const HOLES = { 창: "window", 문: "door" };
/** 중개사에게 보낼 글의 영어. 묻는 것과 차례는 한국어(questions.ts의 brokerMessage)와 같다. */
export const askEn = (seen: Parameters<NextWords["message"]>[0]) => `Hello. I have a few questions ${seen ? "after seeing" : "before I come to see"} ${seen?.rent && seen.deposit !== null ? `the room with a ${money(seen.deposit)} deposit and ${money(seen.rent)} a month` : "the room"}.

1. How much is the maintenance fee, and what does it cover?
2. Could I see the property register and the building register in advance?
3. Can this home get deposit return insurance, and can I register my move-in there?
4. If I raise the deposit by ${money(500)}, how much lower could the rent be?

Thank you.`;
/** 찍은 결과 아래의 다음에 할 일. 받는 사람은 한국 중개사라 한국어 글을 그대로 보내고, 무슨 말인지 알게 같은 뜻의 영어를 아래에 붙인다. */
export const NEXT_WORDS_EN: NextWords = {
  title: "What to do next",
  copy: "Copy a message for the agent", letter: "Message for the agent, in Korean and English", copied: "Copied. It’s in Korean with the English below, ready to paste into a text or chat.", blocked: "This browser can’t copy. Press and hold the text below to copy it.",
  message: (seen) => `${NEXT_WORDS.message(seen)}\n\n(English)\n${askEn(seen)}`,
  visit: "Next room visit", add: "Add to calendar", event: "See a room",
  note: (home) => ["- Ask how much the maintenance fee is and what it covers. Reported rents leave it out.", "- Ask to see the property register and the building register. They show debts on the home and any illegal building work.", "- Ask if the home can get deposit return insurance and if you can register your move-in.", "- Ask how much the rent drops if you raise the deposit.", "- Turn around once with your phone to measure the room.", "", `${home}en/scan`].join("\n"),
};

/** 방 찍기(ScanRoom.tsx)에 나오는 말. 한국어는 words.ts의 SCAN_WORDS다. */
export const SCAN_WORDS_EN: ScanWords = {
  keep: (line) => keepEn(line), name: shortEn, size: ROOM_WORDS_EN.size, metres: metresEn, basis: basisLineEn,
  wider: (at, area) => widerLineEn(at, area === null ? null : { label: "This room", area, mine: true }),
  start: "/en", home: "/en", rents: "/en#rents", linkName, link: (shared) => linkEn(shared),

  title: ["Turn around once", "with your phone"],
  lead: "Stand in the middle of the room, hold your phone upright and turn slowly. AI finds the windows, doors, walls and ceiling, and tags what to check. It draws a floor plan too.",
  sample: "An arrow turning right, all the way around, in the middle of an L-shaped room",
  open: "Scan my room", opening: "Turning on the camera", again: "Scan again", quit: "Go back without measuring", typeIn: "Type the size if you know it",
  privacy: "Camera images stay on your phone. The first time, a 35 MB AI model is downloaded, so use Wi-Fi.",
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

  tabs: { label: "What to do with this scan", check: "What to check", compare: "Compare rooms" },
  checks: {
    sides: SIDES_EN, facing: "The window faces", unknown: "pick one", pick: "Pick a side to see when the sun comes in",
    // 카메라 화면의 이름표에도 쓰는 말이라 짧게 적는다
    sun: (facing, month) => { const hours = sunEn(facing, month); return hours ? `${monthEn(month)} sun, ${hours}` : `No direct sun in ${monthEn(month)}`; },
    felt: "Found with your phone’s compass. Change it if it’s wrong.", blind: "Buildings in front and the weather aren’t counted.",
    done: (n, all) => `${n} of ${all} checked`, order: "In order around the room, starting at the window",
    basis: (answers) => `The numbers come from ${answers} AI answers about finding a room. This site wrote how to check.`,
  },

  about: (size) => `About ${size}`, mine: "This room", letters: { mine: 56, size: 95 }, exact: (area) => `${sqft(area)} sq ft`,
  slanted: "one slanted wall", bent: "L-\u2060shaped", nook: "a hallway or nook", holes: (name, n) => `${n}\u00a0${HOLES[name]}${n === 1 ? "" : "s"}`,
  unseen: "Many walls were hard to see, so this could be far off.", askew: "Neighboring photos didn’t line up, so this could be far off.", noDoor: "No door was seen from top to bottom, so this could be far off.",
  picture: (walls, size, other) => planLineEn("This room", walls, size, dongRoom(other)),
  pick: "Tap a neighborhood to compare its rooms", failed: "The reported contracts did not load.", reload: "Try again", waiting: "Looking up the reported contracts.", slow: "The connection is slow, so the reported contracts are taking a while.",
  places: "Room to lay on top", ceiling: "Ceiling height", high: (metres) => `${metres} m`,
  shapes: { 네모: "Wrong shape? Make it a rectangle", 꺾임: "Wrong shape? Make it L-shaped" },
  rough: (high) => `This is an estimate, and scanning the same room again can change it by 35 to 70 sq ft. Closed-off spaces like the bathroom are left out. It assumes a ${high}\u00a0m ceiling, so move the slider if yours is different.`,
  compare: "See rents at this size",

  // 찍은 방을 남길 때 "Your room"은 지금 사는 방, "Room 1"은 보러 간 방이다. 방금 찍어서 아직 안 남긴 방은 "This room"이다
  keptExample: "Saved sample", keptName: (as) => (as === "home" ? "Your room" : `Room\u00a0${as}`),
  laid: laidLinesEn, laidPicture: planLineEn, pause,
  laidRough: (doubtful) => `Both sizes are estimates, so the difference is only rough.${doubtful ? ` ${doubtEn(doubtful)}` : ""}`,
  kept: {
    keep: { home: "Save as my room", seen: "Save as a room I saw" },
    done: (as) => (as === "home" ? "Saved as your room" : `Saved as room\u00a0${as}`),
    won: 1,
    deposit: "Deposit (₩)", rent: "Rent (₩ a\u00a0month)", remove: "Delete", undo: "Undo", removed: (name) => `Deleted ${lower(name)}.`,
    only: "Saved rooms stay on this device.", blank: "You can leave the amounts blank.", swapped: "This replaced the room you’d saved as yours. Delete this one to get it back.",
    unsaved: "This browser blocks saving, so it’ll be gone when you leave this page.",
    title: "Saved rooms", list: "Two rooms to compare", more: "Tap one more to lay it on top.", alone: "Scan and save one more to lay it on top.",
    paid: ({ deposit, rent }) => [deposit === null ? "" : `${money(deposit)} deposit`, rent === null ? "" : `${money(rent)} a month`].filter(Boolean).join(", "),
    looked: ({ facing, checked }) => [...(facing === null ? [] : [`${sideEn(facing)} window`]), ...(checked.length ? [`${checked.length} checked`] : [])],
    day: (iso) => `Scanned ${weekEn(iso).replace(" ", "\u00a0")}`, doubt: "could\u00a0be\u00a0far\u00a0off",
    link: (n) => (n > 1 ? `Compare ${n} saved rooms` : "See your saved room"),
  },

  example: {
    opening: "Opening the sample room", early: "The video starts after this", again: "Watch again", notYet: "The sample room didn’t open", never: "It can’t run here",
    lost: ["Not enough walls were found", "Watch again, and the AI looks for the sample room’s walls from the start."],
    about: (size) => `Sample: about\u00a0${size}`, mine: "Sample", letters: { mine: 46, size: 95 },
    wider: (at, area) => widerLineEn(at, area === null ? null : { label: "Sample", area, mine: true }),
    picture: (walls, size, other) => planLineEn("Sample", walls, size, dongRoom(other)),
    rough: (high) => `This room was drawn on a computer to be ${sizeEn(12.8)}. The AI doesn’t know that number and only sees the video. The size is an estimate that assumes a ${high}\u00a0m ceiling.`,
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

/** "Nowon-gu", "108 sq ft", "10 m²", "3.6 m", "13 years", "December 27, 2026"이 가운데에서 줄을 바꾸지 않게 한다. */
export const keepEn = (line: string) => line.replace(/-(?=(?:gu|dong|ga)\b)/g, "-\u2060")
  .replace(/(\d) (?=sq|m\b|years?\b)/g, "$1\u00a0").replace(/sq ft/g, "sq\u00a0ft").replace(/ × /g, "\u00a0×\u00a0").replace(/m² (?=\(\d)/g, "m²\u00a0").replace(/([A-Z][a-z]{2,}) (\d{1,2})(, \d{4})?\b/g, (_, month, day, year = "") => `${month}\u00a0${day}${year.replace(" ", "\u00a0")}`);
