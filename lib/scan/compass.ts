import type { Plan, Point } from "./outline.ts";
import type { Axes, Vec } from "./pose.ts";

const RAD = Math.PI / 180;
/** 나침반의 북쪽이 진짜 북쪽에서 시계 방향으로 돌아간 각도(도). 서울은 WMM2025와 IGRF-14에서 2027년 1월에 서쪽으로 9.0도이고, 부산 8.5도, 제주 7.8도다. */
const DECLINATION = -9;
/** 재려는 쪽이 이만큼(6도쯤)도 눕지 않고 위나 아래를 가리키면 방위를 모른다. */
const LEAN = 0.1;
/** 북쪽을 안다고 하는 데 드는 값의 수(초당 60번 오는 휴대폰에서 0.5초)와, 봐주는 흩어짐(도) */
const ENOUGH = 30, SPREAD = 20;

const wrap = (degrees: number) => ((degrees % 360) + 360) % 360;
/** y 쪽에서 시계 방향으로 잰 각도(도) */
const bearing = ([x, y]: Vec | Point) => Math.atan2(x, y) / RAD;

/** 각도(도)의 원형 평균과 원형 표준편차. 359도와 1도의 평균은 180도가 아니라 0도다. */
export function average(degrees: number[]): { mean: number; spread: number } {
  const [x, y] = [Math.cos, Math.sin].map((part) => degrees.reduce((sum, d) => sum + part(d * RAD), 0) / degrees.length) as [number, number];
  return { mean: wrap(Math.atan2(y, x) / RAD), spread: Math.sqrt(-2 * Math.log(Math.min(1, Math.hypot(x, y)))) / RAD };
}
const settle = (degrees: number[]) => {
  const { mean, spread } = average(degrees);
  return degrees.length >= ENOUGH && spread <= SPREAD ? mean : null;
};

/** 방을 찍는 동안 나침반과 자세를 견준다. 자세(Axes)의 땅은 센서를 켠 때 휴대폰이 향한 쪽이 y라서, 그쪽이 진짜 북쪽에서 얼마나 돌아가 있는지 찾아야 한다. */
export function openCompass() {
  /** 같은 때에 나침반이 말한 방위에서 방의 방위를 뺀 것(도). 반대쪽을 말했을 수 있으면 isSure가 아니다. */
  const gaps: { gap: number; isSure: boolean }[] = [];
  const add = (real: number, seen: Vec, isSure: boolean) => { if (Math.hypot(seen[0], seen[1]) > LEAN) gaps.push({ gap: wrap(real + DECLINATION - bearing(seen)), isSure }); };
  return {
    /** 안드로이드. 같은 때의 두 자세로, room은 켠 쪽이 기준이고 earth는 나침반의 북쪽이 기준이다. alpha는 세워 들면 튀어서 카메라가 보는 쪽으로 견준다. */
    addPose(room: Axes, earth: Axes) {
      if (Math.hypot(earth.ahead[0], earth.ahead[1]) > LEAN) add(bearing(earth.ahead), room.ahead, true);
    },
    /** 아이폰. heading은 휴대폰의 위쪽이 가리키는 방위인데, 위쪽이 몸 쪽으로 넘어가게 들면 어느 순간 반대쪽을 말한다. 언제 뒤집히는지는 적힌 곳이 없어서, 앞으로 숙여 들었을 때의 값만 그대로 믿는다. */
    addHeading(room: Axes, heading: number, accuracy: number) {
      if (heading >= 0 && accuracy >= 0) add(heading, room.up, room.ahead[2] < -LEAN);
    },
    /** 방의 y 쪽이 진짜 북쪽에서 시계 방향으로 몇 도 돌아가 있는지. 값이 모자라거나 흩어지면 null이다. */
    north(): number | null {
      const sure = settle(gaps.filter(({ isSure }) => isSure).map(({ gap }) => gap));
      return sure === null ? null : settle(gaps.map(({ gap }) => (Math.abs(((gap - sure + 540) % 360) - 180) > 90 ? gap + 180 : gap)));
    },
  };
}

/** 그 벽에 난 창이 바깥으로 보는 쪽(진짜 북쪽에서 시계 방향으로 잰 도). wall은 holesOf가 낸 벽의 번호다. */
export const facingOf = ({ tilt, walls }: Pick<Plan, "tilt" | "walls">, wall: number, north: number) => wrap(bearing(walls[wall]!.normal) + tilt / RAD + north);
