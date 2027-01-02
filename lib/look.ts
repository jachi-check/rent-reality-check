import type { Topic } from "./asked.ts";
import type { Vec } from "./scan/pose.ts";

/** 첫 화면에서 둘러보는 예시 방. 방 가운데에 휴대폰을 들고 선 자리가 원점이고, x는 창을 볼 때의 오른쪽, y는 창 쪽, z는 위다(m). */
export const SPOTS = {
  sun: [-0.1, 2.4, 0.2], mold: [1.19, 2.39, 0.9], size: [0, 2.15, -1.45],
  lock: [2.58, -0.85, -0.42], night: [2.58, -0.4, 0.42], noise: [-1.38, 1.45, -0.1],
} satisfies Partial<Record<Topic, Vec>>;
/** 창이 보는 쪽(진짜 북쪽에서 시계 방향으로 잰 도). public/sample-room.json의 north와 같다. */
export const WINDOW_FACING = 225;
/** 처음 보는 쪽(도). 창과 천장 구석과 바닥이 같이 보인다. */
export const LOOK = { yaw: 7, pitch: -5 };
/** 둘러볼 수 있다는 것을 알리려고 처음에 한 번 돌아봤다 오는 쪽 */
export const PEEK = { yaw: 42, pitch: -5 };
/** 초점 거리가 그림 높이의 몇 %인지 */
export const FOCAL = 70;

/** 그 자리를 보려면 돌아야 하는 쪽(도). 창이 0이고 오른쪽이 +다. */
export const yawTo = ([x, y]: Vec) => (Math.atan2(x, y) * 180) / Math.PI;
/** 지금 향한 쪽에서 가장 덜 돌아서 그 쪽으로 가는 각도. 몇 바퀴를 돌았든 되감지 않는다. */
export const nearest = (now: number, to: number) => now + ((((to - now) % 360) + 540) % 360) - 180;

/** yaw, pitch(도)로 볼 때 그 자리가 그림 가운데에서 얼마나 떨어졌는지. 단위는 그림 높이의 %고 오른쪽과 아래가 +다. 뒤에 있으면 null */
export function spotOn(yaw: number, pitch: number, [x, y, z]: Vec): [right: number, down: number] | null {
  const [sy, cy, sp, cp] = [yaw, pitch].flatMap((a) => [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]) as [number, number, number, number];
  const ahead = x * sy + y * cy, depth = ahead * cp + z * sp;
  return depth < 0.4 ? null : [((x * cy - y * sy) / depth) * FOCAL, ((ahead * sp - z * cp) / depth) * FOCAL];
}
/** 그림 가운데에 가장 가까운 것. 가운데에서 옆으로 그림 높이의 30%보다 멀면 이름표가 휴대폰 화면 밖으로 잘려서 고르지 않는다. */
export function facing<T extends { at: Vec }>(yaw: number, pitch: number, spots: T[]): T | undefined {
  const near = spots.map((spot) => { const on = spotOn(yaw, pitch, spot.at); return { spot, off: on && Math.abs(on[0]) < 30 ? Math.hypot(...on) : Infinity }; }).reduce((a, b) => (b.off < a.off ? b : a));
  return near.off < 50 ? near.spot : undefined;
}
