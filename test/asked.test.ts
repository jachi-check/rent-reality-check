import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ASKED, askedLine, askedTotal, countWeek, type Asked, type Topic } from "../lib/asked.ts";
import { Q_JACHI } from "../lib/site-info.ts";
import type { GenRankSnapshot } from "../lib/types.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const week = (...texts: string[]) => countWeek({ week: "2026-12-20", answers: texts.map((text, i) => ({ modelId: `m${i}`, text, entities: [], domains: [] })) });

test("살펴볼 것과 하라는 말이 한 문장에 같이 있어야 센다", () => {
  assert.equal(week("관리비에 무엇이 들어 있는지 확인하세요.").said.fee, 1);
  assert.equal(week("관리비가 5만 원이에요. 계약서를 확인하세요.").said.fee, 0);
  assert.equal(week("관리비를 확인하세요.\n관리비를 꼭 비교하세요.").said.fee, 1, "한 답은 한 번만 센다");
  assert.equal(week("관리비를 확인하세요.", "관리비를 확인하세요.").said.fee, 2);
  assert.equal(week("평면도와 전용면적을 확인할 수 있어요.").said.size, 0, "앱의 기능을 소개한 말");
});

test("방 크기는 보라고 한 말만 세고 문장을 남긴다", () => {
  const { said, size } = week("- **방 크기**: 개인실 면적은 지점마다 차이가 크니 직접 보는 것이 정확합니다. [1, 2]", "비용은 방 크기에 따라 달라지니 관리비를 비교하세요.", "공용 공간의 크기를 확인하세요.", "방 크기를 줄이는 대신 공용공간이 넓은 편이 좋은지 정하세요.");
  assert.equal(said.size, 1);
  assert.deepEqual(size, [{ modelId: "m0", text: "방 크기: 개인실 면적은 지점마다 차이가 크니 직접 보는 것이 정확합니다." }]);
});

test("재는 방법을 말한 답을 놓치지 않고, 헛걸음과 첫걸음은 세지 않는다", () => {
  const how = ["줄자를 가져가서 벽 길이를 재세요.", "방 가로와 세로를 걸음으로 재면 돼요.", "침대가 들어가는지 확인하세요.", "방을 직접 재 보세요."];
  assert.equal(week(...how).how.length, how.length);
  assert.equal(week("헛걸음 보상제를 운영해요.", "첫걸음으로 좋은 앱이에요.", "골목길 가로등을 확인하세요.").how.length, 0);
});

test("새 항목은 살펴보라는 말만 세고, 낱말만 겹친 말은 세지 않는다", () => {
  const cases: [Topic, yes: string, no: string][] = [
    ["sun", "낮에 방문해 채광을 확인하세요.", "직방은 3D 단지 투어, 일조량 확인 등 시각화 기능이 강점이에요."],
    ["air", "투어 때는 방의 환기를 살펴보세요.", "공기청정기를 확인하세요."],
    ["lock", "개인 방마다 도어락이 설치되어 있는지 확인하세요.", "현관문을 나서서 회사까지 40분 이내로 동네를 정하세요."],
    ["mold", "장롱 뒤에 곰팡이 자국이 없는지 살펴보세요.", "장롱 뒤를 살펴보세요."],
    ["water", "수압과 배수 상태를 살펴보세요.", "수도료를 확인하세요."],
    ["option", "옵션(세탁기, 냉장고 등)의 작동 여부를 확인하세요.", "풀옵션 여부에 따라 관리비가 달라지니 총비용으로 비교하세요."],
    ["option", "세탁기·냉장고 같은 옵션을 확인하세요.", "구조, 옵션, 주차 여부를 조건으로 설정하세요."],
    ["heat", "오래된 건물은 난방 상태를 살펴보세요.", "관리비에 수도, 난방 비용이 포함되는지 확인하세요."],
    ["heat", "보일러가 작동하는지 확인하세요.", "겨울철 난방비가 추가되는지 확인하세요."],
    ["illegal", "건축물대장으로 위반건축물 여부를 확인하세요.", "등기부등본과 건축물대장을 컨설턴트와 함께 살펴보는 서비스예요."],
    ["movein", "전입신고 가능 여부를 확인하세요.", "전입신고 당일에 등기부등본을 다시 확인하세요."],
  ];
  for (const [topic, yes, no] of cases) assert.deepEqual([week(yes).said[topic], week(no).said[topic]], [1, 0], `${topic}: ${yes} / ${no}`);
});

test("창 방향과 낮밤은 따로 센다", () => {
  const { facing, twice } = week("창문 방향이 북향인지 남향인지 꼭 체크하세요.", "시세 동향을 확인하세요.", "낮과 밤에 각각 방문해 보세요.", "낮뿐만 아니라 밤늦은 시간에 직접 걸어 보세요.", "신길동은 낮과 밤 분위기가 달라요.", "[낮과 밤에 방문해 본 후기](https://example.com)");
  assert.deepEqual(facing.map((q) => q.modelId), ["m0"]);
  assert.equal(twice, 2);
});

test("대표 문장은 그 항목만 말한 짧은 문장이고, 같은 조건이면 가장 새 주의 것을 쓴다", () => {
  const at = (day: string, ...texts: string[]) => ({ ...week(...texts), week: day });
  const long = "방을 볼 때는 낮과 밤에 각각 방문해 채광을 확인하고 창문도 살펴보세요.", short = "낮에 한 번 더 방문해 채광을 확인하세요.";
  assert.deepEqual(week(long, short, "채광과 밤길과 소음을 직접 체크하기", "채광을 확인하세요.").quotes.sun, { modelId: "m1", text: short });
  assert.ok(!("sun" in week("채광을 확인하세요.").quotes), "20자가 안 되면 남기지 않는다");
  assert.ok(!("noise" in week("공용 공간의 소음은 저녁에 방문해 확인하세요.").quotes), "같이 사는 집에만 맞는 말은 남기지 않는다");
  const mixed = "낮에 방문해 채광과 소음과 수압을 확인하세요.";
  assert.equal(week(mixed, long).quotes.sun!.text, long, "길어도 하나만 말한 문장이 먼저다");
  assert.equal(askedTotal([{ ...week(mixed), week: "2026-12-27" }, { ...week(long), week: "2026-12-20" }]).said.find((s) => s.topic === "sun")!.quote!.text, long, "새 주보다 하나만 말한 것이 먼저다");
  const of = (topic: Topic) => askedTotal([at("2026-12-13", short), at("2026-12-20", long), at("2026-12-27", "관리비를 확인하세요.")]).said.find((s) => s.topic === topic)!;
  assert.deepEqual(of("sun").quote, { modelId: "m0", text: long, week: "2026-12-20" });
  assert.deepEqual([of("sun").spot, of("heat").quote], ["창", null]);
});

const asked = read("data/asked.json") as Asked[];
test("저장본은 고른 질문을 모두, 같은 주만큼 담고 있다", () => {
  assert.deepEqual(asked.map((q) => q.slug), ASKED);
  const jachi = (read("data/genrank.json") as GenRankSnapshot).questions[Q_JACHI]!;
  for (const q of asked) assert.deepEqual(q.weeks.map((w) => w.week), jachi.weeks.map((w) => w.week), q.text);
  assert.deepEqual(asked[0]!.weeks, jachi.weeks.map(countWeek), "답 글이 저장된 질문은 지금 규칙으로 다시 세어도 같다");
});

test("한 줄은 재는 방법을 말한 답이 생기면 따라 바뀐다", () => {
  const total = askedTotal([week("방 크기를 확인하세요."), week("관리비를 확인하세요.")]);
  assert.equal(total.answers, 2);
  assert.equal(askedLine(total), "AI 답 2개 중 방 재는 방법을 알려 준 답은 없어요");
  assert.equal(askedLine(askedTotal([week("방 크기를 확인하고 줄자로 재세요.")])), "AI 답 1개 중 방 재는 방법을 알려 준 답은 1개예요");
});
