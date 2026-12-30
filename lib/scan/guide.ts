/** 한 바퀴를 나눈 쪽. 20도마다 한 장씩 찍는다. */
export const SECTORS = 18;
const EACH = 360 / SECTORS;

export type Shot = {
  /** 처음 본 쪽에서 오른쪽으로 몇 번째 쪽인지. 다 돌고 문을 보려고 찍은 것은 "door"다. */
  at: number | "door";
  /** 찍은 시각(ms) */
  time: number;
  /** 천장 선이 거의 안 보였는지. 아직 읽지 않은 사진은 보인 것으로 친다. */
  weak: boolean;
};
export type Now = {
  shots: Shot[];
  /** 처음 본 쪽에서 오른쪽으로 돈 각도(0~360), 위로 든 각도(도), 도는 빠르기(초당 도) */
  turned: number; pitch: number; speed: number;
  /** 너무 빨리 돈 지 조금 지났는지 */
  hurried: boolean;
  /** 초점 거리가 사진의 긴 쪽의 몇 배인지 */
  lens: number;
  /** 문 위의 천장 선과 문 아래의 바닥 선으로 든 높이를 쟀는지 */
  door: boolean;
  /** 앞서 더 비춰 달라고 한 쪽 */
  aim: number | null;
  /** 문을 비춰 달라고 하기 시작한 때와 지금, 마지막으로 찍은 지 얼마나 됐는지(ms) */
  doorSince: number | null; now: number; sinceShot: number;
};
export type Guide = {
  say: string;
  /** 지금 찍을 쪽 */
  take: Shot["at"] | null;
  /** 쪽마다 다 봤는지 */
  seen: boolean[];
  aim: number | null;
  /** 한 바퀴를 다 봤는지, 문까지 보고 끝났는지 */
  round: boolean; over: boolean;
  doorSince: number | null;
};

/** 도는 동안 무엇을 말하고 언제 찍을지. 흔들리거나 너무 기울면 기다린다. */
export function guideFor({ shots, turned, pitch, speed, hurried, lens, door, aim: before, doorSince: since, now, sinceShot }: Now): Guide {
  const taken = Array.from({ length: SECTORS }, (_, i) => shots.filter(({ at }) => at === i));
  // 천장 선이 안 보인 쪽은 휴대폰을 들고 한 번 더 찍는다
  const seen = taken.map((list) => list.some(({ weak }) => !weak) || list.length > 1), left = seen.flatMap((yes, i) => (yes ? [] : [i]));
  const here = Math.floor(((turned + EACH / 2) % 360) / EACH), again = taken[here]!.length > 0 && !seen[here];

  // 한 장이 양옆 26도(넓은 렌즈는 38도)까지 보므로, 못 본 쪽이 하나(넓으면 둘)씩 떨어져 있으면 이웃 사진으로 충분하다
  const wide = lens < 0.58, missing = (i: number) => left.includes(i % SECTORS);
  const round = shots.length > 9 && left.length < 6 && left.every((i) => !missing(i + 1) || (wide && !missing(i + 2)));
  // 다 돌면 문을 천장부터 바닥까지 한 사진에 담아서 벽까지의 거리를 잰다. 바닥만 보라고 하면 휴대폰을 30cm쯤 내리게 되고, 그러면 한 바퀴 돌 때의 높이를 알 수 없다. 문 앞에는 가구가 없어서 바닥 선이 보인다. 끝내 안 보이면 여섯 장이나 12초 뒤에 넘어간다
  // 사진을 늦게 읽어서 다시 찍을 쪽이 생기면, 돌아왔을 때 시간을 새로 센다
  const doorSince = round ? since ?? now : null;
  const over = round && (door || shots.filter(({ at }) => at === "door").length > 5 || now - (doorSince ?? now) > 12000);

  // 한번 가리킨 쪽은 찍힐 때까지 바꾸지 않는다
  const turnTo = (i: number) => ((i * EACH - turned + 540) % 360) - 180;
  const aim = left.length > 5 || !left.length ? null : before !== null && left.includes(before) ? before : left.reduce((a, i) => (Math.abs(turnTo(i)) < Math.abs(turnTo(a)) ? i : a));
  const gap = aim === null ? 0 : turnTo(aim);

  const say = over ? "다 봤어요, 멈춰도 돼요"
    : round ? "문을 천장부터 바닥까지 비춰 주세요"
    : hurried ? "조금만 천천히 도세요"
    : again ? (pitch < 12 ? "조금 위로 들어 주세요" : "좋아요, 그대로 도세요")
    : pitch > 38 ? "조금 아래로 숙여 주세요"
    : pitch < -16 ? "조금 세워 주세요"
    : !shots.length ? "제자리에서 천천히 도세요"
    : Math.abs(gap) > 14 ? (gap > 0 ? "오른쪽을 더 비춰 주세요" : "왼쪽을 더 비춰 주세요")
    : "그대로 천천히 도세요";
  const wall = speed < 50 && pitch <= 40 && (again ? pitch >= 12 : !seen[here] && pitch >= -16);
  // 문 쪽으로 도는 동안에는 찍지 않고, 멈춰서 휴대폰을 세웠을 때 찍는다
  const whole = round && speed < 20 && pitch > -24 && pitch < 12 && sinceShot > 1000;
  return { say, take: over ? null : wall ? here : whole ? "door" : null, seen, aim, round, over, doorSince };
}
