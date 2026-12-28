/** 방 재기와 바닥에 겹쳐 보기의 계산. 땅은 x가 동쪽, y가 북쪽, z가 위이고 길이는 모두 m다. */
export type Vec = [number, number, number];
/** 휴대폰의 오른쪽, 위쪽, 뒤 카메라가 보는 쪽이 땅에서 가리키는 방향 */
export type Axes = { right: Vec; up: Vec; ahead: Vec };

/** 천장 높이의 처음 값(m). 방마다 달라서 잰 뒤에 바꿀 수 있다. */
export const CEILING = 2.3;
/** 서서 휴대폰을 눈높이에 든 높이(m). 재지 않고 그린 방을 볼 때와, 천장이 더 높은 방인지 알아볼 때 쓴다. */
export const STANDING = 1.5;
/** 눈높이에 든 휴대폰은 몸 가운데에서 이만큼 앞에 있고 몸을 돌리면 함께 돈다(m). 눈에서 화면까지 32~36cm, 몸 가운데에서 눈까지 8cm쯤으로 어림했다. 더하지 않으면 방이 양쪽에서 그만큼씩 작게 재진다. */
export const REACH = 0.4;
/** 휴대폰에서 벽까지 재는 거리(m). 더 멀면 손이 조금만 떨려도 크게 바뀐다. */
const NEAREST = 0.3, FAR = 12;
/** 서서 눈높이에 들었다면 이보다 낮게 나올 수 없다(m). 천장이 3m인 방도 넘게 잡았다. 낮게 나오면 바닥 선이나 천장 선을 잘못 맞춘 것이다. */
const LOWEST = 0.95;
const NEAR = 0.05;

const RAD = Math.PI / 180;
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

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

/** 지금 보는 쪽이 북쪽에서 오른쪽으로 돈 각도(라디안). 발밑이나 머리 위를 볼 때는 휴대폰 위쪽으로 안다. */
export function heading({ up, ahead }: Axes): number {
  const [x, y] = Math.hypot(ahead[0], ahead[1]) > 0.35 ? ahead : ahead[2] > 0 ? [-up[0], -up[1]] : up;
  return Math.atan2(x!, y!);
}

/** 화면 가운데로 겨눈 쪽. slope는 높낮이로 위를 보면 +이고 45도면 1이다. turn은 북쪽에서 오른쪽으로 돈 각도(라디안) */
export type Aim = { slope: number; turn: number };
export const aimAt = (axes: Axes): Aim => ({ slope: axes.ahead[2] / Math.hypot(axes.ahead[0], axes.ahead[1]), turn: heading(axes) });

export const TURN = Math.PI / 2;
/** 처음 본 벽에서 오른쪽으로 n번째 벽을 똑바로 보려면 오른쪽으로 더 돌 각도(라디안). 지나쳤으면 -다. */
export const turnLeft = (first: Aim, n: number, now: Aim) => { const d = first.turn + n * TURN - now.turn; return Math.atan2(Math.sin(d), Math.cos(d)); };
/** 벽을 똑바로 본 쪽이 straight일 때, 비껴 겨눈 기울기를 똑바로 겨눴을 때로 바꾼다. 비껴 보면 벽이 그만큼 멀어 보인다. */
const faced = ({ slope, turn }: Aim, straight: number) => slope / Math.max(0.1, Math.cos(turn - straight));

/** 같은 벽의 바닥 선과 천장 선을 겨눈 쪽으로 낸 벽까지의 거리와 휴대폰을 든 높이(m). 든 높이를 어림하지 않아서 가슴 높이로 들어도 맞고, 센서가 조금 틀려도 두 각에서 서로 지워진다. */
export function farWall(floor: Aim, ceiling: Aim, high: number, straight = ceiling.turn): { away: number; held: number } | null {
  const down = faced(floor, straight), up = faced(ceiling, straight), away = high / (up - down), held = -down * away;
  return Math.cos(floor.turn - ceiling.turn) > 0.6 && down < 0 && up > 0 && away >= NEAREST && away <= FAR && held >= LOWEST && held <= high - 0.3 ? { away, held } : null;
}
/** 휴대폰을 든 높이를 알면 다른 벽은 천장 선만 봐도 된다. */
export function sideWall(ceiling: Aim, held: number, high: number, straight = ceiling.turn): number | null {
  const up = faced(ceiling, straight), away = (high - held) / up;
  return up > 0 && away >= NEAREST && away <= FAR ? away : null;
}

/** 선 자리에서 앞, 오른쪽, 뒤, 왼쪽 벽까지의 거리(m) */
export type Walls = [front: number, right: number, back: number, left: number];
/** 잰 방(m). spot은 선 자리로, 방 가운데에서 오른쪽과 뒷벽에서 앞이다. front는 처음 본 벽 쪽(라디안) */
export type MyRoom = { depth: number; width: number; held: number; spot: [right: number, ahead: number]; front: number };
/** 앞벽의 바닥 선과 천장 선, 그리고 오른쪽으로 돌며 나머지 세 벽의 천장 선을 겨눈 것으로 방 크기를 낸다. 한자리에서 돌기만 해서 어디에 서도 되고 든 높이도 그대로다. */
export function roomFrom([floor, ...walls]: Aim[], high: number): MyRoom | null {
  if (!floor || walls.length < 4) return null;
  // 벽은 서로 직각이라, 네 번 겨눈 쪽을 90도씩 되돌린 가운데 값이 벽을 똑바로 본 쪽이다. 한두 번 크게 비껴 겨눠도 끌려가지 않는다
  const off = walls.map((wall, i) => -turnLeft(walls[0]!, i, wall));
  const square = off.every((d) => Math.abs(d) < 1), [, a, b] = [...off].sort((x, y) => x - y), lean = (a! + b!) / 2;
  const straight = walls.map(({ turn }, i) => (square ? walls[0]!.turn + i * TURN + lean : turn));
  const ahead = farWall(floor, walls[0]!, high, straight[0]);
  if (!ahead) return null;
  const [right, back, left] = [1, 2, 3].map((i) => sideWall(walls[i]!, ahead.held, high, straight[i]));
  if (!right || !back || !left) return null;
  const depth = ahead.away + back + 2 * REACH, width = left + right + 2 * REACH;
  return { depth, width, held: ahead.held, spot: [left + REACH - width / 2, back + REACH], front: straight[0]! };
}

/** 휴대폰을 든 높이가 눈높이라기엔 낮게 나왔으면, 눈높이에 들었을 때의 천장 높이(m). 잰 길이가 모두 천장 높이에 비례해서 천장이 더 높은 방은 든 높이도 낮게 나온다. */
export const tallerCeiling = (held: number, high: number): number | null => (held < 1.3 ? Math.round((high * STANDING * 10) / held) / 10 : null);

/** 넓이가 area인 방을 내 방 모양 그대로 키우거나 줄였을 때, 선 자리에서 앞, 오른쪽, 뒤, 왼쪽 벽까지의 거리(m). 선 자리도 같은 비율로 옮겨서, 넓이가 같으면 네 벽이 모두 내 벽 자리에 온다. */
export function resized({ depth, width, spot: [right, ahead] }: MyRoom, area: number): Walls {
  const k = Math.sqrt(area / (depth * width));
  return [(depth - ahead) * k, (width / 2 - right) * k, ahead * k, (width / 2 + right) * k];
}

/** 앞 벽에서 오른쪽으로 turn(라디안)만큼 돌았을 때 시선이 닿는 벽의 차례 */
export function wallAhead(walls: Walls, turn: number): number {
  const reach = walls.map((away, i) => { const c = Math.cos(turn - i * TURN); return c > 1e-9 ? away / c : Infinity; });
  return reach.indexOf(Math.min(...reach));
}

/** front를 정면으로 둔 자리(오른쪽, 앞, 눈높이에서 위)를 카메라에서 본 자리(오른쪽, 위, 앞)로 바꾼다. */
export function toCamera({ right, up, ahead }: Axes, front: number, [x, y, z]: Vec): Vec {
  const s = Math.sin(front), c = Math.cos(front);
  const place: Vec = [x * c + y * s, y * c - x * s, z];
  return [dot(right, place), dot(up, place), dot(ahead, place)];
}

/** 카메라 뒤로 넘어간 부분을 잘라 낸다. 그대로 투영하면 화면이 뒤집힌다. */
export function clipNear(corners: Vec[]): Vec[] {
  return corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    const seen = a[2] >= NEAR;
    if (seen === b[2] >= NEAR) return seen ? [a] : [];
    const t = (NEAR - a[2]) / (b[2] - a[2]);
    const cut: Vec = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
    return seen ? [a, cut] : [cut];
  });
}

/** 카메라에서 본 자리가 화면의 어느 점인지 */
export const project = ([x, y, z]: Vec, { w, h, focal }: { w: number; h: number; focal: number }): [number, number] => [w / 2 + (focal * x) / z, h / 2 - (focal * y) / z];

/** 카메라 화면의 긴 쪽이 long일 때의 초점 거리. lens는 이 기기의 화면들을 이어 알아낸 값(lib/lens.ts)이다. */
// shortcut: 못 알아냈으면 긴 쪽 화각을 71도로 어림한다(조준점까지의 거리는 화각과 관계없다), 민무늬 방에서 깔린 방이 어긋난다는 말이 나오면 손으로 맞추는 칸을 넣는다
export const focalLength = (long: number, lens: number | null) => long * (lens ?? 0.7);
