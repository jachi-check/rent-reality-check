import type { AskedTotal, Spot, Topic } from "../asked.ts";
import { holesOf, type Plan, type Point } from "./outline.ts";

/** 찍은 방에서 확인할 것 하나. count는 AI가 몇 번 말했는지, tip은 어떻게 볼지 */
export type Check = { topic: Topic; name: string; count: string; tip: string };

/** 방에 서서 둘러보는 차례. 방 크기는 찍은 결과가 답이라 빼고, 질문은 중개사에게 보낼 글에 넣는다. */
const ROUND: Spot[] = ["창", "천장", "벽", "문", "손"];
/** AI가 확인하라고 한 것 가운데 방에서 볼 수 있는 것. 같은 자리에서는 많이 말한 것부터 */
export const seenHere = (said: AskedTotal["said"]) => ROUND.flatMap((spot) => said.filter((s) => s.spot === spot));

/** 찍는 화면에서 방의 한 자리에 붙는 이름표. at은 방의 자리(m), wall은 벽의 번호, high는 바닥에서의 높이(m)다. */
export type Pin = { topic: Topic; at: Point; wall: number; high: number | "천장" };
export function pinsOf(plan: Plan): Pin[] {
  const { corners } = plan, holes = holesOf(plan), n = corners.length, pins: Pin[] = [];
  const on = (wall: number, far: number): Point => { const [x, y] = corners[wall]!, [u, v] = corners[(wall + 1) % n]!, long = Math.hypot(u - x, v - y); return [x + ((u - x) * far) / long, y + ((v - y) * far) / long]; };
  // 문이 여럿이면 어느 것이 현관인지 모른다
  const isOnlyDoor = holes.filter(({ name }) => name === "문").length === 1;
  for (const { name, wall, from, to } of holes) if (name === "창" || isOnlyDoor) pins.push({ topic: name === "창" ? "sun" : "lock", at: on(wall, (from + to) / 2), wall, high: name === "창" ? 1.45 : 1.1 });
  corners.forEach((a, wall) => {
    const b = corners[(wall + 1) % n]!, before = corners[(wall + n - 1) % n]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // 방 안으로 튀어나온 모서리는 구석이 아니다
    if ((b[0] - a[0]) * (a[1] - before[1]) - (b[1] - a[1]) * (a[0] - before[0]) > 0) pins.push({ topic: "mold", at: a, wall, high: "천장" });
    if (long > 1.5 && !holes.some((h) => h.wall === wall)) pins.push({ topic: "noise", at: on(wall, long / 2), wall, high: 1.85 });
  });
  return pins;
}
