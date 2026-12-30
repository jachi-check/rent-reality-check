// 도우미가 부르는 사이트 액션 4개. 모두 읽기 전용이고 같은 도메인의 GET만 부른다. 셈은 서버의 lib/agent.ts가 한다.
// default 값은 심사 도구가 채워 넣어 볼 때도 진짜 답이 나오게 둔 예시다.

const place = {
  type: "string",
  minLength: 1,
  maxLength: 60,
  default: "Bongcheon-dong",
  description: "One Seoul neighborhood or district, in English or Korean, such as \"Sillim-dong\", \"Gwanak-gu\" or \"Hongdae\". Add the district when the name alone is unclear, as in \"Sinsa-dong, Gangnam-gu\".",
};
const houseType = {
  type: "string",
  enum: ["detached_or_multi_family", "villa_or_row_house", "officetel"],
  description: "The kind of building: detached_or_multi_family (단독·다가구), villa_or_row_house (연립·다세대, often called villa) or officetel (오피스텔). Ask the visitor when unknown.",
};
const won = (what, example, minimum, maximum) => ({
  type: "integer",
  minimum,
  maximum,
  default: example,
  description: `${what}, in full Korean won. Korean listings use units of 10,000 won: "1000/68" means 10000000 deposit and 680000 rent.`,
});
const deposit = won("The room's deposit", 20000000, 0, 2000000000);
const rent = won("The room's monthly rent, without the maintenance fee", 680000, 10000, 20000000);

const otherPlace = { ...place, default: "Hwagok-dong", description: "The other Seoul neighborhood or district to compare with, written the same way as place." };

const read = (path) => async (args) => {
  const response = await fetch(new URL(`${path}?${new URLSearchParams(args)}`, location.origin));
  if (!response.ok) return { ok: false, reason: "This check is not answering right now. The same check can be done by hand on this page." };
  return response.json();
};
const action = (name, description, properties, required, path) => ({
  name,
  description,
  effect: "read",
  inputSchema: { type: "object", additionalProperties: false, properties, required },
  execute: read(path),
});

export function registerActions(actions) {
  actions.register(action(
    "check_room",
    "Hold one room the visitor saw up against reported contracts in the same neighborhood. Returns the share of contracts that are cheaper, how many were counted, and the middle rent. Call it only when you know the place, house type, deposit and monthly rent.",
    { place, house_type: houseType, deposit_krw: deposit, monthly_rent_krw: rent },
    ["place", "house_type", "deposit_krw", "monthly_rent_krw"],
    "/api/check-room",
  ));
  actions.register(action(
    "compare_room_size",
    "Compare how big the rooms were that people rented for the same money in two Seoul places. Returns the middle size in m² and square feet, the middle year built and how many contracts were counted for each place. Call it only when you know both places, the house type, the deposit and the monthly rent.",
    {
      place, other_place: otherPlace, house_type: houseType,
      deposit_krw: won("The deposit the visitor can pay", 10000000, 0, 2000000000),
      monthly_rent_krw: won("The monthly rent the visitor can pay, without the maintenance fee", 500000, 10000, 20000000),
    },
    ["place", "other_place", "house_type", "deposit_krw", "monthly_rent_krw"],
    "/api/compare-size",
  ));
  actions.register(action(
    "compare_ai_rent",
    "Compare a rent an AI named with reported contracts. Without ai_rent_krw it returns the rents AIs named for that place in weekly answers collected by GenRank.com. With ai_rent_krw it checks the amount the visitor heard from an AI.",
    { place, ai_rent_krw: { type: "integer", minimum: 10000, maximum: 20000000, description: "The monthly rent an AI told the visitor, in full Korean won. Leave it out to read the collected answers." } },
    ["place"],
    "/api/compare-ai",
  ));
  actions.register(action(
    "deposit_tradeoff",
    "Work out what a different deposit does to the monthly cost: how far the rent moves at the average conversion rate, and what the youth Beotimmok loan costs in interest for the part of the deposit the visitor does not have. Ask for the yearly income first, since it sets the loan rate.",
    {
      house_type: houseType,
      deposit_krw: won("The deposit now", 10000000, 0, 2000000000),
      monthly_rent_krw: rent,
      new_deposit_krw: won("The deposit to try", 50000000, 0, 2000000000),
      own_money_krw: { type: "integer", minimum: 0, maximum: 2000000000, description: "How much deposit the visitor can pay without a loan, in full Korean won. Leave it out when they can pay exactly the deposit now." },
      yearly_income: { type: "string", enum: ["up_to_20m", "up_to_40m", "up_to_60m", "up_to_75m"], description: "Yearly income in million won, together with a spouse's if married. Pick the first bracket that fits." },
      small_company: { type: "boolean", description: "True if the visitor works at a small or medium-sized company, which lowers the rate by 0.3 points. Leave it out when unknown." },
    },
    ["house_type", "deposit_krw", "monthly_rent_krw", "new_deposit_krw", "yearly_income"],
    "/api/deposit-tradeoff",
  ));
}
