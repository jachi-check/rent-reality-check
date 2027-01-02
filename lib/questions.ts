import { MAX_DEPOSIT } from "./loan-facts.ts";
import type { Room, RoomCheck } from "./room.ts";
import type { KeptRoom } from "./scan/kept.ts";
import { Q_LOAN } from "./site-info.ts";
import { CONVERSION_RATES } from "./verdict.ts";
import { count, HOUSE_NAMES, percent, won } from "./words.ts";

/** room이 없으면 빈 종이다. 계약 파일을 받기 전에는 check가 없다. contracted = 견준 계약을 맺은 때, "2025년 10월부터 12월까지" */
export type Ctx = { room: Room | null; check: RoomCheck | null; contracted: string };

type Question = {
  id: string;
  applies: (ctx: Ctx) => boolean;
  text: (ctx: Ctx) => string;
  link?: { href: string; text: string };
} & (
  /** ask = 중개사에게 보낼 글에 쓰는 말. 내가 가서 할 일이면 없다 */
  | { when: "visit"; ask?: (ctx: Ctx) => string }
  | { when: "deposit" | "move" }
);

export const WHEN = [["visit", "방을 볼 때"], ["deposit", "계약금을 보내기\u00a0전"], ["move", "이사한 날"]] as const;

/** 보증금을 올려 달라고 물어볼 때 쓰는 금액 */
const RAISE = 500;
const always = () => true;
const shareOf = ({ check }: Ctx) => (check?.kind === "share" ? check : null);
/** 비싼지 싼지는 집 종류가 같은 계약으로 본다. 그런 계약이 적으면 동네 전체로 본다. */
function rentOf(ctx: Ctx) {
  const check = shareOf(ctx);
  return check && { ...(check.same ?? check), converted: check.converted, of: check.same ? `${HOUSE_NAMES[check.same.house]} ` : "" };
}
const canBorrow = ({ room }: Ctx) => !room || (room.deposit > 0 && room.deposit <= MAX_DEPOSIT);

const QUESTIONS: Question[] = [
  {
    id: "fee", when: "visit", applies: always,
    text: () => "관리비가 얼마이고 무엇이 들어 있는지 물어보세요. 신고된 월세에는 관리비가 없어요.",
    ask: () => "관리비가 얼마이고 무엇이 포함돼 있는지 알려 주실 수 있을까요?",
  },
  {
    id: "papers", when: "visit", applies: always,
    text: () => "등기부등본과 건축물대장을 보여 달라고 하세요. 집에 걸린 빚과 위반건축물인지가 나와요.",
    ask: () => "등기부등본과 건축물대장을 미리 볼 수 있을까요?",
  },
  {
    id: "insured", when: "visit", applies: always,
    text: () => "보증금 반환 보증에 가입할 수 있는 집인지, 전입신고가 되는지 물어보세요.",
    ask: () => "보증금 반환 보증에 가입할 수 있고 전입신고도 되는 집인가요?",
  },
  {
    id: "cheap", when: "visit", applies: (ctx) => (rentOf(ctx)?.share ?? 1) <= 0.25,
    text: (ctx) => `이 동네 ${rentOf(ctx)!.of}계약 중 ${percent(rentOf(ctx)!.share)}만 이보다 싸요. 반지하나 옥탑인지, 월세가 이 금액인 까닭이 있는지 물어보세요.`,
    ask: () => "방이 반지하나 옥탑인지, 월세가 이 금액인 까닭이 있는지 여쭤봐도 될까요?",
  },
  {
    id: "pricey", when: "visit", applies: (ctx) => (rentOf(ctx)?.share ?? 0) >= 0.75,
    text: (ctx) => `보증금을 1,000만 원으로 맞추면 이 방은 월 ${won(rentOf(ctx)!.converted)}, 이 동네 ${rentOf(ctx)!.of}계약의 가운데 값은 월 ${won(rentOf(ctx)!.median)}이에요. 월세를 내려 줄 수 있는지 물어보세요.`,
    ask: (ctx) => `${ctx.contracted} 맺고 신고한 이 동네 ${rentOf(ctx)!.of}월세 계약을 찾아보니, 보증금을 1,000만 원으로 맞췄을 때 가운데 값은 월 ${won(rentOf(ctx)!.median)}이고 이 방은 월 ${won(rentOf(ctx)!.converted)}이었습니다. 월세를 조금 내려 주실 수 있을까요?`,
  },
  {
    id: "small", when: "visit", applies: (ctx) => { const size = shareOf(ctx)?.size; return !!size && size.wider / size.n >= 0.75; },
    text: (ctx) => `같은 돈으로 계약된 방 ${count(shareOf(ctx)!.size!.n)} 중 ${count(shareOf(ctx)!.size!.wider)}이 이보다 넓어요. 들은 넓이가 전용면적인지 물어보세요.`,
    ask: () => "말씀해 주신 넓이가 전용면적인지 계약면적인지 알려 주실 수 있을까요?",
  },
  {
    id: "swap", when: "visit", applies: always,
    text: ({ room }) => room
      ? `보증금을 ${won(RAISE)} 올리면 월세를 얼마나 내려 주는지 물어보세요. 서울 평균 전환율이면 월 ${won((RAISE * CONVERSION_RATES[room.house]) / 12)}쯤이에요.`
      : "보증금을 올리면 월세가 얼마나 내려가는지 물어보세요. 내려가는 월세가 대출 이자보다 크면 반전세가 한 달에 덜 들어요.",
    ask: () => `보증금을 ${won(RAISE)} 올리면 월세를 얼마나 내려 주실 수 있을까요?`,
    link: { href: `/q/${Q_LOAN}`, text: "대출 이자 보기" },
  },
  {
    id: "measure", when: "visit", applies: always,
    text: () => "휴대폰을 들고 제자리에서 한 바퀴 돌며 방을 재 보세요. 몇 평인지 나와요.",
    link: { href: "/ask", text: "재는 방법 보기" },
  },
  {
    id: "registry", when: "deposit", applies: canBorrow,
    text: () => "버팀목 대출을 쓸 거면 은행에 그 집 등기부등본을 먼저 보여 주세요. 집에 문제가 있으면 대출이 안 나와요.",
  },
  {
    id: "refund", when: "deposit", applies: canBorrow,
    text: () => "대출이 안 나오면 계약금을 돌려받는다는 문장을 계약서 특약에 넣어 달라고 하세요.",
  },
  {
    id: "report", when: "move", applies: ({ room }) => !room || room.deposit > 6000 || room.rent > 30,
    text: ({ room }) => (room
      ? `${room.rent > 30 ? "월세가 30만 원" : "보증금이 6,000만 원"}을 넘으니 계약하고 30일 안에 임대차 신고를 하세요.`
      : "보증금이 6,000만 원을 넘거나 월세가 30만 원을 넘으면 계약하고 30일 안에 임대차 신고를 하세요."),
  },
  { id: "movein", when: "move", applies: always, text: () => "전입신고를 하고 확정일자를 받으세요." },
];

export const questionsFor = (ctx: Ctx) => QUESTIONS.filter((q) => q.applies(ctx));

/** 중개사에게 보낼 글. 방을 볼 때 물어볼 것만 담는다. seen은 찍어서 본 방으로 남긴 방이고, 동네는 모른다. */
export function brokerMessage(ctx: Ctx, seen: Pick<KeptRoom, "deposit" | "rent"> | null = null): string {
  const { room } = ctx, paid = room ?? (seen?.rent && seen.deposit !== null ? { deposit: seen.deposit, rent: seen.rent } : null);
  const asks = questionsFor(ctx).flatMap((q) => (q.when === "visit" && q.ask ? q.ask(ctx) : []));
  return [
    `안녕하세요. ${room ? `${room.place} ` : ""}${paid ? `보증금 ${won(paid.deposit)}에 월세 ${won(paid.rent)}인 ` : ""}방을 ${seen ? "보고 나서" : "보러 가기 전에"} 여쭤볼 것이 있어 연락드렸습니다.`,
    "",
    ...asks.map((ask, i) => `${i + 1}. ${ask}`),
    "",
    "확인 부탁드립니다. 감사합니다.",
  ].join("\n");
}
/** 방 보는 날의 달력에 적을 글. home은 이 사이트의 주소다. */
export const visitNote = (ctx: Ctx, home: string) => [
  ...(ctx.room ? [`보증금 ${won(ctx.room.deposit)}에 월세 ${won(ctx.room.rent)}`, ""] : []),
  ...questionsFor(ctx).filter((q) => q.when === "visit").map((q) => `- ${q.text(ctx)}`),
  "",
  home,
].join("\n");

const BLANK: Ctx = { room: null, check: null, contracted: "" };
/** 찍은 결과 아래(ScanRoom.tsx)의 다음에 할 일과, 종이의 복사 단추에 나오는 말. 영어 화면은 같은 꼴의 말을 건넨다. */
export const NEXT_WORDS = {
  title: "다음에 할 일",
  copy: "중개사에게 보낼 글 복사", letter: "중개사에게 보낼 글", copied: "복사했어요. 문자나 메신저에 붙여 넣으세요.", blocked: "이 브라우저에서는 복사가 안 돼요. 아래 글을 길게 눌러 복사해 주세요.",
  message: (seen: KeptRoom | null) => brokerMessage(BLANK, seen),
  visit: "다음 방 보는 날", add: "달력에 넣기", event: "방 보기", note: (home: string) => visitNote(BLANK, home),
};
export type NextWords = typeof NEXT_WORDS;
