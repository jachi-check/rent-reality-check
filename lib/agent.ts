import { ageEn, coversEn, HOUSE_EN, money, roomSentence, saidEn, share, sizeEn, sizeLineEn, verdictSentence, wonOf } from "./en.ts";
import { LIMIT, MAX_DEPOSIT, MAX_SHARE, SMALL_COMPANY_CUT, YOUTH_LOAN_2027, YOUTH_LOAN_CHECKED, YOUTH_LOAN_SOURCE } from "./loan-facts.ts";
import { resolvePlace } from "./places.ts";
import { checkRoom } from "./room.ts";
import { englishDong, englishPlace, englishWord, gusOf, koreanName } from "./romanize.ts";
import { genrankQuestion, Q_JACHI } from "./site-info.ts";
import { NEAR, sizeOf, type SizeRow } from "./size.ts";
import { type Deal, type Month, tradeoff, tradeoffSentence } from "./tradeoff.ts";
import type { House, Place } from "./types.ts";
import { CONVERSION_RATES, contractsFor, judge, MIN_CONTRACTS } from "./verdict.ts";
import { keyOf, type Site } from "./view.ts";

/** 도우미(에이전트)와 사이트 액션이 부르는 셈 4가지. 금액은 원으로 받고 원으로 답한다. 비율은 lib의 셈을 그대로 쓴다. */

export const HOUSE_KEYS: Record<string, House> = { detached_or_multi_family: "단독다가구", villa_or_row_house: "연립다세대", officetel: "오피스텔" };
/** YOUTH_RATES와 같은 순서 */
export const INCOME_KEYS = ["up_to_20m", "up_to_40m", "up_to_60m", "up_to_75m"] as const;

/** 받은 값이 틀렸거나 셀 자료가 없을 때. message는 그대로 답에 나간다. */
class Refusal extends Error {}
type Answer = { ok: false; reason: string } | ({ ok: true } & Record<string, unknown>);
function answer(work: () => Record<string, unknown>): Answer {
  try {
    return { ok: true, ...work() };
  } catch (e) {
    if (e instanceof Refusal) return { ok: false, reason: e.message };
    throw e;
  }
}

/** 원으로 받아 만 원으로 돌려준다. */
function won(q: URLSearchParams, name: string, min: number, max: number): number {
  const raw = q.get(name) ?? "";
  if (!/^\d{1,12}$/.test(raw)) throw new Refusal(`${name} must be a whole number of Korean won, digits only.`);
  const value = Number(raw);
  if (value < min || value > max) throw new Refusal(`${name} must be from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")} won. Korean listings write amounts in units of 10,000 won, so 68 there means 680000 here.`);
  return value / 10_000;
}
const depositOf = (q: URLSearchParams, name: string) => {
  const deposit = won(q, name, 0, 2_000_000_000);
  if (deposit > 0 && deposit < 10) throw new Refusal(`${name} looks too small. Korean listings write amounts in units of 10,000 won, so 1000 there means 10000000 here.`);
  return deposit;
};
const rentOf = (q: URLSearchParams, name: string) => won(q, name, 10_000, 20_000_000);
function choice<T extends string>(q: URLSearchParams, name: string, allowed: readonly T[]): T {
  const found = allowed.find((a) => a === q.get(name));
  if (!found) throw new Refusal(`${name} must be one of: ${allowed.join(", ")}.`);
  return found;
}
const houseOf = (q: URLSearchParams): House => HOUSE_KEYS[choice(q, "house_type", Object.keys(HOUSE_KEYS))]!;

function placeOf(q: URLSearchParams, name = "place"): { place: Place; label: string; info: Record<string, unknown> } {
  const text = (q.get(name) ?? "").trim();
  if (!text || text.length > 60) throw new Refusal(`${name} must be one Seoul neighborhood or district, up to 60 characters.`);
  const korean = koreanName(text);
  const place: Place = korean ? resolvePlace(korean) : { scope: "unknown" };
  if (place.scope === "outside") throw new Refusal("That place is outside Seoul. The contracts here cover Seoul only.");
  if (place.scope === "unknown") {
    const gus = korean ? gusOf(korean) : [];
    throw new Refusal(gus.length > 1
      ? `Seoul has more than one place with that name. Ask which one: ${gus.map((gu) => `${englishWord(korean!)}, ${englishWord(gu)}`).join(" or ")}.`
      : "That is not a Seoul neighborhood this site knows. Give one neighborhood or district, such as Sillim-dong or Gwanak-gu.");
  }
  const label = englishPlace(korean!, place) ?? "these neighborhoods";
  return { place, label, info: { name: label, counted: place.scope === "dongs" ? place.dongs.map(englishDong) : [label] } };
}

/** 모든 답에 붙는 자료의 기간과 한계 */
const dataOf = (site: Site) => ({
  covers: coversEn(site.book),
  signed_from: site.book.from,
  signed_to: site.book.to,
  source: "Seoul Open Data Plaza OA-21276",
  limits: "Only deposits above ₩60,000,000 or rents above ₩300,000 must be reported, so cheap rooms can be under-counted. Maintenance fees are not included.",
});

/** 내가 본 방보다 싼 계약이 몇 %인지 */
export const checkRoomFor = (site: Site, q: URLSearchParams) => answer(() => {
  const { place, label, info } = placeOf(q);
  const room = { place: label, house: houseOf(q), deposit: depositOf(q, "deposit_krw"), rent: rentOf(q, "monthly_rent_krw"), area: null };
  const check = checkRoom(contractsFor(site.book, place), room);
  return {
    place: info,
    room: { house_type: HOUSE_EN[room.house], deposit_krw: wonOf(room.deposit), monthly_rent_krw: wonOf(room.rent) },
    contracts: check.n,
    summary: roomSentence(label, check),
    ...(check.kind === "share" && {
      cheaper_contracts: check.below,
      cheaper_share: share(check.share),
      rent_at_10m_deposit_krw: wonOf(check.converted),
      middle_rent_at_10m_deposit_krw: wonOf(check.median),
      method: "Every contract and this room are moved to a ₩10,000,000 deposit with the Korea Real Estate Board conversion rates before comparing.",
    }),
    data: dataOf(site),
  };
});

/** 같은 돈으로 계약된 방의 가운데 크기를 두 동네에서 잰다. */
export const compareRoomSize = (site: Site, q: URLSearchParams) => answer(() => {
  const at = [placeOf(q), placeOf(q, "other_place")];
  if (keyOf(at[0]!.place) === keyOf(at[1]!.place)) throw new Refusal("place and other_place are the same place. Give two different ones.");
  const paid = { house: houseOf(q), deposit: depositOf(q, "deposit_krw"), rent: rentOf(q, "monthly_rent_krw") };
  const [here, there] = at.map(({ place, label }) => ({ name: label, ...sizeOf(contractsFor(site.book, place), paid) })) as [SizeRow, SizeRow];
  return {
    money: { house_type: HOUSE_EN[paid.house], deposit_krw: wonOf(paid.deposit), monthly_rent_krw: wonOf(paid.rent) },
    rooms: [here, there].map(({ n, room }, i) => ({ place: at[i]!.info, contracts: n, ...(room && { middle_size: sizeEn(room.area), middle_year_built: room.built }) })),
    summary: sizeLineEn(here, there),
    method: `Counted for each place: contracts for the same house type whose rent is within ${money(NEAR)} of this one, after every deposit is moved to ₩10,000,000. Size and year built are the middle values. With fewer than ${MIN_CONTRACTS} contracts no size is given.`,
    data: dataOf(site),
  };
});

/** AI가 말한 금액을 그 동네 계약과 견준다. 금액을 주면 그 금액을, 안 주면 GenRank가 모은 답을 쓴다. */
export const compareAiRent = (site: Site, q: URLSearchParams) => answer(() => {
  const { place, label, info } = placeOf(q);
  if (q.has("ai_rent_krw")) {
    const value = rentOf(q, "ai_rent_krw");
    const verdict = judge(site.book, { place, said: { kind: "average", value } });
    return { place: info, ai_rent_krw: wonOf(value), summary: verdictSentence(label, verdict), data: dataOf(site) };
  }
  const claims = site.claims.filter((c) => keyOf(resolvePlace(c.placeName)) === keyOf(place));
  if (claims.length === 0) throw new Refusal(`In ${site.weeks.length} weeks of collected AI answers, none named a rent for ${label}. If the visitor has an amount an AI told them, call again with ai_rent_krw.`);
  return {
    place: info,
    ai_answers: claims.slice(0, 5).map((c) => ({
      week: c.week, ai: c.model, said: saidEn(c), summary: verdictSentence(label, c.verdict),
      untrusted_quote_ko: c.quote.slice(0, 200),
    })),
    ai_answers_total: claims.length,
    ai_answers_source: { name: "GenRank.com", url: genrankQuestion(Q_JACHI) },
    age: ageEn(site.book.to, claims[0]!.week),
    data: dataOf(site),
  };
});

export const depositTradeoff = (q: URLSearchParams) => answer(() => {
  const deposit = depositOf(q, "deposit_krw");
  const deal: Deal = {
    house: houseOf(q), deposit, rent: rentOf(q, "monthly_rent_krw"), newDeposit: depositOf(q, "new_deposit_krw"),
    cash: q.has("own_money_krw") ? depositOf(q, "own_money_krw") : deposit,
    income: INCOME_KEYS.indexOf(choice(q, "yearly_income", INCOME_KEYS)),
    smallCompany: q.has("small_company") && choice(q, "small_company", ["true", "false"]) === "true",
  };
  const t = tradeoff(deal);
  if (t.kind !== "ok") throw new Refusal(tradeoffSentence(t));
  const inWon = (m: Month) => ({ deposit_krw: wonOf(m.deposit), monthly_rent_krw: wonOf(m.rent), borrowed_krw: wonOf(m.borrowed), loan_interest_krw: wonOf(m.interest), monthly_total_krw: wonOf(m.total) });
  return {
    summary: tradeoffSentence(t),
    before: inWon(t.before),
    after: inWon(t.after),
    loan: {
      name: "Youth Beotimmok deposit loan (National Housing and Urban Fund)",
      yearly_rate_percent: t.rate,
      small_company_cut_percent_points: deal.smallCompany ? SMALL_COMPANY_CUT : 0,
      limits: `Up to ${MAX_SHARE * 100}% of the deposit and ${money(LIMIT)}, deposits up to ${money(MAX_DEPOSIT)}. Heads of household under 25 living alone can borrow up to ₩120,000,000. Borrowers are aged 19 to 34 now. The government announced on 2026-12-22 that in 2027 the age limit rises to ${YOUTH_LOAN_2027.age} and the deposit limit to ${money(YOUTH_LOAN_2027.maxDeposit)}; the start date is not confirmed.`,
      checked: YOUTH_LOAN_CHECKED,
      source: YOUTH_LOAN_SOURCE,
    },
    rent_change: `Average Seoul conversion rate for this house type, ${(CONVERSION_RATES[deal.house] * 100).toFixed(2)}% a year (Korea Real Estate Board).`,
    limits: "An estimate from published rates. The landlord decides the real rent, and whether the visitor can get the loan was not checked.",
  };
});

