import { Q_JACHI } from "./site-info.ts";
import type { QuestionWeek } from "./types.ts";

/** 방을 구할 때 AI에게 물을 만한 질문. GenRank.com이 매주 같은 말로 묻는 것 가운데 골랐다. */
export const ASKED = [
  Q_JACHI,
  "realestate-agents-best-studio-rental",
  "realestate-agents-best-studio-rental-2",
  "realestate-agents-transactional-proptech-agent",
  "realestate-agents-best-proptech-agent",
  "lifestyle-realestate-best-general-2",
  "realestate-coliving-best-general",
  "realestate-coliving-best-general-2",
  "realestate-coliving-best-general-3",
  "realestate-coliving-transactional-general",
];

/** 첫 화면의 방에서 이름표가 붙는 자리. 손은 틀어 보거나 켜 볼 것, 질문은 방에 가도 안 보이는 것 */
export type Spot = "창" | "문" | "벽" | "천장" | "바닥" | "손" | "질문";

/** 방을 보러 가거나 계약하기 전에 살펴볼 것 */
export const TOPICS = {
  sun: { name: "채광", spot: "창", said: /채광|햇빛|햇볕|일조/ },
  air: { name: "환기", spot: "창", said: /환기|통풍/ },
  lock: { name: "도어락과 현관", spot: "문", said: /도어락|공동\s?현관|현관\s?보안|잠금\s?장치|방범창/ },
  night: { name: "밤길과 치안", spot: "문", said: /치안|밤길|가로등|골목길|CCTV/ },
  noise: { name: "소음과 방음", spot: "벽", said: /소음|방음/ },
  mold: { name: "곰팡이와 누수", spot: "천장", said: /곰팡이|결로|누수/ },
  size: { name: "방 크기", spot: "바닥", said: /(?:방|개인실|호실|개인 공간)(?:의|\s)*(?:실제\s*)?(?:크기|넓이|면적|평수)|전용\s?면적|실평수|실제\s*(?:크기|넓이|면적|평수)/ },
  water: { name: "수압과 배수", spot: "손", said: /수압|배수/ },
  option: { name: "옵션 상태", spot: "손", said: /(?:옵션|냉장고|세탁기|에어컨|가전)[^.|]{0,12}(?:작동|연식|품목|갖춰|구비|여부|확인하세요)/ },
  heat: { name: "난방", spot: "손", said: /보일러|난방(?!비)/ },
  fee: { name: "관리비", spot: "질문", said: /관리비/ },
  deed: { name: "등기부등본", spot: "질문", said: /등기부|등기사항/ },
  insurance: { name: "보증금 반환 보증", spot: "질문", said: /보증보험|반환\s?보증|보증\s?가입/ },
  illegal: { name: "위반건축물", spot: "질문", said: /위반\s?건축물|건축물\s?대장/ },
  movein: { name: "전입신고", spot: "질문", said: /전입\s?신고|확정\s?일자/ },
} satisfies Record<string, { name: string; spot: Spot; said: RegExp }>;
export type Topic = keyof typeof TOPICS;
const topics = Object.keys(TOPICS) as Topic[];

/** 낱말과 하라는 말이 같이 있어도 그것을 살펴보라는 말이 아닌 것 */
const NOT: Partial<Record<Topic, RegExp>> = {
  // "방 크기에 따라 값이 달라진다"
  size: /(?:크기|넓이|면적|평수)[^.]{0,24}(?:에 따라|달라|다르)|별로 방 크기|(?:크기|넓이|면적)를 줄이/,
  // "3D 단지 투어, 일조량 확인 등 시각화 기능이 강점"
  sun: /3D|VR|삼차원|시각화/,
  // "옵션, 주차 여부를 조건으로 설정", "풀옵션 여부에 따라 관리비가 달라지니"
  option: /주차|여부에 따라/,
  // "관리비에 수도, 난방 비용이 포함되는지"
  heat: /포함/,
  // "건축물대장을 함께 살펴보는 서비스예요", "위반건축물이면 보증 가입이 거절될 수 있으니"
  illegal: /서비스|안내합니다|줍니다|살필 수 있|거절/,
  // "전입신고 당일에 등기부등본을 다시", "확정일자를 받으시고", 답 끝의 출처 목록
  movein: /당일|전날|받으시|순서|^\[/,
};

export type Quote = { modelId: string; text: string };
/**
 * said = 살펴보라고 한 답의 수, quotes = 항목마다 대표 문장 하나, size = 방 크기를 말한 문장, how = 방을 재는 방법을 말한 문장,
 * facing = 창 방향을 보라고 한 문장, twice = 낮과 밤에 다 가 보라고 한 답의 수. 답 하나에 문장 하나만 남긴다.
 */
export type AskedWeek = { week: string; answers: number; said: Record<Topic, number>; quotes: Partial<Record<Topic, Quote>>; size: Quote[]; how: Quote[]; facing: Quote[]; twice: number };
/** data/asked.json. weeks는 새 주가 먼저 */
export type Asked = { slug: string; text: string; weeks: AskedWeek[] };

const LOOK = /확인하|확인해|확인이 필요|체크|따져|살펴|비교하|비교해|문의|직접 (?:방문|보)|투어|정하|설정|추가하/;
/** "평면도를 확인할 수 있어요"는 앱의 기능이지 하라는 말이 아니다 */
const FEATURE = /(?:확인|비교|살펴볼|체크)할 수 있/;
const HOW = /줄자|치수|실측|측정(?:해|하)|(?:직접|방을|방바닥을|벽을|길이를)\s*재(?:어|\s?보|고|면|세)|(?<!헛|첫)걸음(?:으로|을 세|\s*수)|(?:침대|책상)[^.\n]{0,12}(?:들어가|놓을 수|놓아)/;
/** "동향"은 시세 동향과 섞이고, 창을 말할 때는 남향이 같이 나와서 뺐다 */
const FACING = /남향|북향|서향|창문?(?:의|이)?\s*방향/;
/** "낮과 밤에 각각 방문해". [로 시작하는 줄은 답 끝의 출처 목록이다 */
const TWICE = /^(?!\[).*낮(?:과|·|뿐만? 아니라|에만 보지 말고,)\s*밤.*(?:방문|답사|걸어|직접|살펴|확인)/;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/\*\*|`|^[\s*#>|-]+|\s*\[[\d, ]+\]/g, "").trim()).filter(Boolean);
const told = (said: RegExp, s: string) => said.test(s) && LOOK.test(s) && !FEATURE.test(s);
const tells = (topic: Topic) => (s: string) => told(TOPICS[topic].said, s) && !NOT[topic]?.test(s);
/** 대표 문장이 될 만한 20~80자의 다 끝난 문장 */
const WHOLE = /^.{18,78}[가-힣]\.$/;
/** 여럿이 같이 사는 집이나 앱의 검색 조건에만 맞는 말은 대표로 삼지 않는다 */
const APART = /공용|공유|청소|개인 방|개인실|여성 전용|함께 [사살]|외부인|식사|기숙|고시원|원룸텔|[셰쉐]어|코리빙|지점|필터|앱/;
/** 한 문장이 살펴볼 것을 몇 가지나 말하는지. 하나만 말한 문장이 그 항목을 가장 잘 보여 준다 */
const width = ({ text }: Quote) => topics.filter((t) => TOPICS[t].said.test(text)).length;
const byFocus = (a: Quote, b: Quote) => width(a) - width(b) || a.text.length - b.text.length;

export function countWeek({ week, answers }: QuestionWeek): AskedWeek {
  const split = answers.map(({ modelId, text }) => ({ modelId, lines: sentences(text) }));
  const quotes = (test: (s: string) => boolean): Quote[] => split.flatMap(({ modelId, lines }) => {
    const text = lines.find(test);
    return text ? [{ modelId, text }] : [];
  });
  const best = (t: Topic) => split.flatMap(({ modelId, lines }) => lines.filter((s) => WHOLE.test(s) && !APART.test(s) && tells(t)(s)).map((text) => ({ modelId, text }))).sort(byFocus)[0];
  return {
    week,
    answers: answers.length,
    said: Object.fromEntries(topics.map((t) => [t, quotes(tells(t)).length])) as Record<Topic, number>,
    quotes: Object.fromEntries(topics.flatMap((t) => { const q = best(t); return q ? [[t, q]] : []; })),
    size: quotes(tells("size")),
    how: quotes((s) => HOW.test(s)),
    facing: quotes((s) => told(FACING, s)),
    twice: quotes((s) => TWICE.test(s)).length,
  };
}

/** 문장이 되도록 마침표 없이 끝난다 */
export const askedLine = ({ answers, how }: AskedTotal) => `AI 답 ${answers}개 중 방 재는 방법을 알려 준 답은 ${how ? `${how}개예요` : "없어요"}`;

export type AskedTotal = { answers: number; how: number; facing: number; twice: number; said: { topic: Topic; name: string; spot: Spot; answers: number; quote: (Quote & { week: string }) | null }[] };
/** 많이 말한 것부터. quote는 그 항목만 말한 문장이고, 그런 문장이 여러 주에 있으면 가장 새 주의 것 */
export function askedTotal(weeks: AskedWeek[]): AskedTotal {
  const sum = (of: (w: AskedWeek) => number) => weeks.reduce((a, w) => a + of(w), 0);
  const newest = (t: Topic) => weeks.flatMap(({ week, quotes: { [t]: q } }) => (q ? [{ ...q, week }] : [])).sort((a, b) => width(a) - width(b) || b.week.localeCompare(a.week))[0] ?? null;
  return {
    answers: sum((w) => w.answers),
    how: sum((w) => w.how.length),
    facing: sum((w) => w.facing.length),
    twice: sum((w) => w.twice),
    said: topics.map((topic) => ({ topic, name: TOPICS[topic].name, spot: TOPICS[topic].spot, answers: sum((w) => w.said[topic]), quote: newest(topic) })).sort((a, b) => b.answers - a.answers),
  };
}
