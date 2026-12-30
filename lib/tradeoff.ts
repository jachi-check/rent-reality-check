import { monthlyCost } from "./budget.ts";
import { money, wonOf } from "./en.ts";
import { LIMIT, MAX_DEPOSIT, MAX_SHARE, perMonth, START_BUDGET, youthLoan } from "./loan-facts.ts";
import type { Contract, House } from "./types.ts";
import { CONVERSION_RATES } from "./verdict.ts";

/** cash = 대출 없이 낼 수 있는 보증금, income = YOUTH_RATES의 순번 */
export type Deal = { house: House; deposit: number; rent: number; cash: number; newDeposit: number; income: number; smallCompany: boolean };
export type Month = { deposit: number; rent: number; borrowed: number; interest: number; total: number };

/** 보증금을 바꾸면 월세는 전환율만큼 움직이고, 내 돈으로 모자란 보증금에는 버팀목 이자가 붙는다. */
export function tradeoff(deal: Deal): { kind: "ok"; rate: number; before: Month; after: Month } | { kind: "noRent" } | { kind: "noLoan"; deposit: number } {
  const loan = youthLoan(deal.income, deal.smallCompany);
  const month = (deposit: number, rent: number): Month | null => {
    const contract: Contract = { deposit, rent, house: deal.house, area: 0, built: null, floor: null };
    const total = monthlyCost(contract, { ...START_BUDGET, cash: deal.cash, loan });
    return total === null ? null : { deposit, rent, borrowed: Math.max(0, deposit - deal.cash), interest: total - rent, total };
  };
  const rentAfter = deal.rent - perMonth(deal.newDeposit - deal.deposit, CONVERSION_RATES[deal.house] * 100);
  if (rentAfter < 0) return { kind: "noRent" };
  const before = month(deal.deposit, deal.rent);
  if (!before) return { kind: "noLoan", deposit: deal.deposit };
  const after = month(deal.newDeposit, rentAfter);
  if (!after) return { kind: "noLoan", deposit: deal.newDeposit };
  return { kind: "ok", rate: loan.ratePercent, before, after };
}

/** [크게 보일 결과, 덧붙이는 말] */
export function tradeoffLines(t: ReturnType<typeof tradeoff>): [string, string] {
  if (t.kind === "noRent") return ["That deposit would take the rent below zero.", "This is at the average conversion rate. Try a smaller deposit."];
  if (t.kind === "noLoan") return [`The youth Beotimmok loan would not cover a ${money(t.deposit)} deposit here.`, `It lends up to ${MAX_SHARE * 100}% of the deposit and up to ${money(LIMIT)}, for deposits up to ${money(MAX_DEPOSIT)}. The rest has to be your own money.`];
  const { before, after, rate } = t;
  const change = wonOf(after.total) - wonOf(before.total);
  return [
    `With a ${money(after.deposit)} deposit the month costs about ${money(after.total)}, ${change === 0 ? "the same as now" : `₩${Math.abs(change).toLocaleString("en-US")} ${change < 0 ? "less" : "more"} than now`}.`,
    `Rent goes from ${money(before.rent)} to about ${money(after.rent)}.${after.borrowed > 0 ? ` Borrowing ${money(after.borrowed)} at ${rate}% a year costs ${money(after.interest)} a month.` : ""}`,
  ];
}
export const tradeoffSentence = (t: ReturnType<typeof tradeoff>) => tradeoffLines(t).join(" ");
