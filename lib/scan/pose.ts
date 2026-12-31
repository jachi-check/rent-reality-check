/** 휴대폰이 향한 쪽. 땅은 x가 동쪽, y가 북쪽, z가 위이고 길이는 모두 m다. */
export type Vec = [number, number, number];
/** 휴대폰의 오른쪽, 위쪽, 뒤 카메라가 보는 쪽이 땅에서 가리키는 방향 */
export type Axes = { right: Vec; up: Vec; ahead: Vec };

/** 천장 높이의 처음 값(m). 방마다 달라서 찍은 뒤에 바꿀 수 있다. */
export const CEILING = 2.3;

const RAD = Math.PI / 180;

/** deviceorientation의 각도(도)를 방향 셋으로 바꾼다. 도는 순서는 W3C가 정한 z, x, y다. */
export function rotation(alpha: number, beta: number, gamma: number): Axes {
  const [sa, sb, sg] = [Math.sin(alpha * RAD), Math.sin(beta * RAD), Math.sin(gamma * RAD)];
  const [ca, cb, cg] = [Math.cos(alpha * RAD), Math.cos(beta * RAD), Math.cos(gamma * RAD)];
  return {
    right: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    up: [-sa * cb, ca * cb, sb],
    ahead: [-ca * sg - sa * sb * cg, ca * sb * cg - sa * sg, -cb * cg],
  };
}
