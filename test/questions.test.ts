import assert from "node:assert/strict";
import { test } from "node:test";
import { brokerMessage, NEXT_WORDS, questionsFor, visitNote, type Ctx } from "../lib/questions.ts";
import type { Room, RoomCheck } from "../lib/room.ts";

const room = (more: Partial<Room> = {}): Room => ({ place: "봉천동", house: "단독다가구", deposit: 1000, rent: 45, area: null, ...more });
const contracted = "2025년 10월부터 12월까지";
const share = (value: number): RoomCheck => ({ kind: "share", n: 100, below: value * 100, share: value, converted: 45, median: 52, same: null, size: null });
const ids = (r: Room | null, check: RoomCheck | null = null) => questionsFor({ room: r, check, contracted }).map((q) => q.id);
const text = (id: string, ctx: Ctx) => questionsFor(ctx).find((q) => q.id === id)!.text(ctx);

test("빈 종이에는 숫자를 몰라도 되는 물어볼 것이 모두 나온다", () => {
  assert.deepEqual(ids(null), ["fee", "papers", "insured", "swap", "measure", "registry", "refund", "report", "movein"]);
  assert.match(text("report", { room: null, check: null, contracted }), /넘거나 .* 넘으면/);
});

test("싼 쪽 4분의 1과 비싼 쪽 4분의 1에서만 월세 금액을 묻는다", () => {
  const about = (check: RoomCheck | null) => ids(room(), check).filter((id) => id === "cheap" || id === "pricey");
  assert.deepEqual([0, 0.25, 0.26, 0.74, 0.75, 1].map((v) => about(share(v))), [["cheap"], ["cheap"], [], [], ["pricey"], ["pricey"]]);
  assert.deepEqual([about({ kind: "tooFew", n: 3 }), about(null)], [[], []]);
});

test("버팀목을 쓸 수 있는 보증금일 때만 대출 이야기를 한다", () => {
  const loan = (deposit: number) => ids(room({ deposit })).includes("registry") && ids(room({ deposit })).includes("refund");
  assert.deepEqual([0, 1, 30000, 30001].map(loan), [false, true, true, false]);
});

test("임대차 신고는 보증금 6,000만 원이나 월세 30만 원을 넘을 때만 나온다", () => {
  const report = (deposit: number, rent: number) => ids(room({ deposit, rent })).includes("report");
  assert.deepEqual([report(6000, 30), report(6001, 30), report(6000, 31)], [false, true, true]);
});

test("보증금 500만 원과 바꿀 월세는 집 종류의 전환율로 낸다", () => {
  assert.match(text("swap", { room: room(), check: null, contracted }), /월 2\.8만 원쯤/); // 500 × 6.66% ÷ 12
  assert.match(text("swap", { room: room({ house: "연립다세대" }), check: null, contracted }), /월 1\.9만 원쯤/);
});

test("비싼 쪽이면 이 방과 가운데 값을 같은 보증금으로 맞춰서 말한다", () => {
  const check: RoomCheck = { ...(share(0.8) as Extract<RoomCheck, { kind: "share" }>), converted: 80 };
  assert.equal(text("pricey", { room: room({ deposit: 10000, rent: 30 }), check, contracted }), "보증금을 1,000만 원으로 맞추면 이 방은 월 80만 원, 이 동네 계약의 가운데 값은 월 52만 원이에요. 월세를 내려 줄 수 있는지 물어보세요.");
  assert.match(brokerMessage({ room: room({ deposit: 10000, rent: 30 }), check, contracted }), /보증금을 1,000만 원으로 맞췄을 때 가운데 값은 월 52만 원이고 이 방은 월 80만 원이었습니다/);
});

test("중개사에게 보낼 글에는 방을 볼 때 물어볼 것만 담고, 가운데 값이 언제 계약인지 밝힌다", () => {
  assert.equal(brokerMessage({ room: room({ rent: 70 }), check: share(0.8), contracted }), `안녕하세요. 봉천동 보증금 1,000만 원에 월세 70만 원인 방을 보러 가기 전에 여쭤볼 것이 있어 연락드렸습니다.

1. 관리비가 얼마이고 무엇이 포함돼 있는지 알려 주실 수 있을까요?
2. 등기부등본과 건축물대장을 미리 볼 수 있을까요?
3. 보증금 반환 보증에 가입할 수 있고 전입신고도 되는 집인가요?
4. 2025년 10월부터 12월까지 맺고 신고한 이 동네 월세 계약을 찾아보니, 보증금을 1,000만 원으로 맞췄을 때 가운데 값은 월 52만 원이고 이 방은 월 45만 원이었습니다. 월세를 조금 내려 주실 수 있을까요?
5. 보증금을 500만 원 올리면 월세를 얼마나 내려 주실 수 있을까요?

확인 부탁드립니다. 감사합니다.`);
  assert.match(brokerMessage({ room: null, check: null, contracted }), /^안녕하세요\. 방을 보러 가기 전에/);
});

test("본 방으로 남긴 방이 있으면 방을 보고 나서 보내는 글이 되고, 적은 돈이 들어간다", () => {
  const first = (seen: Parameters<typeof brokerMessage>[1]) => brokerMessage({ room: null, check: null, contracted }, seen).split("\n")[0];
  const blank = "안녕하세요. 방을 보고 나서 여쭤볼 것이 있어 연락드렸습니다.";
  assert.equal(first(null), "안녕하세요. 방을 보러 가기 전에 여쭤볼 것이 있어 연락드렸습니다.");
  assert.equal(first({ deposit: 1000, rent: 50 }), "안녕하세요. 보증금 1,000만 원에 월세 50만 원인 방을 보고 나서 여쭤볼 것이 있어 연락드렸습니다.");
  // 한쪽만 적었거나 월세가 0이면 돈을 말하지 않는다
  assert.deepEqual([[null, null], [1000, null], [null, 50], [1000, 0]].map(([deposit, rent]) => first({ deposit: deposit!, rent: rent! })), Array(4).fill(blank));
});

test("방 보는 날의 달력에는 방을 볼 때 물어볼 것과 주소를 적고, 아는 돈이 있으면 맨 위에 적는다", () => {
  const asks = (r: Room | null) => questionsFor({ room: r, check: null, contracted }).filter((q) => q.when === "visit").map((q) => `- ${q.text({ room: r, check: null, contracted })}`);
  assert.equal(visitNote({ room: room(), check: null, contracted }, "https://a.kr/"), ["보증금 1,000만 원에 월세 45만 원", "", ...asks(room()), "", "https://a.kr/"].join("\n"));
  assert.equal(NEXT_WORDS.note("https://a.kr/"), [...asks(null), "", "https://a.kr/"].join("\n"));
});

test("같은 돈으로 계약된 방의 4분의 3이 더 넓으면 전용면적인지 묻는다", () => {
  const size = (wider: number): RoomCheck => ({ ...(share(0.5) as Extract<RoomCheck, { kind: "share" }>), size: { n: 100, wider } });
  assert.deepEqual([74, 75].map((w) => ids(room({ area: 16 }), size(w)).includes("small")), [false, true]);
  assert.match(text("small", { room: room({ area: 16 }), check: size(86), contracted }), /100건 중 86건이 이보다 넓어요/);
});

test("비싼지는 집 종류가 같은 계약으로 본다", () => {
  const mixed = (all: number, same: number): RoomCheck => ({ ...(share(all) as Extract<RoomCheck, { kind: "share" }>), same: { house: "오피스텔", n: 50, share: same, median: 74.6 } });
  assert.deepEqual([mixed(0.8, 0.5), mixed(0.5, 0.8), mixed(0.2, 0.5), mixed(0.5, 0.2)].map((c) => ids(room({ house: "오피스텔" }), c).filter((id) => id === "cheap" || id === "pricey")), [[], ["pricey"], [], ["cheap"]]);
  assert.match(text("pricey", { room: room({ house: "오피스텔" }), check: mixed(0.5, 0.8), contracted }), /이 동네 오피스텔 계약의 가운데 값은 월 74\.6만 원/);
});
