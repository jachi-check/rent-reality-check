import type { Axes } from "./pose.ts";

/** AI가 칸마다 고르는 갈래의 번호. 0은 가구와 커튼처럼 그 밖의 것이다. */
const WALL = 1, FLOOR = 2, CEILING = 3;
export const WINDOW = 4, DOOR = 5;
const KINDS = 6;

/** 휴대폰은 몸 가운데에서 이만큼 앞에 있고 몸을 돌리면 함께 돈다(m). 실제 기록 두 벌에서 0.17m 안팎이었다. */
export const REACH = 0.2;

/** 사진 한 장. AI가 칸마다 무엇으로 봤는지와 찍은 순간의 자세다. */
export type Frame = {
  /** 칸마다 여섯 갈래일 확률. [갈래][행][열] 차례로 이어 붙였다. */
  chances: Float32Array;
  cols: number; rows: number;
  /** 사진의 크기와 초점 거리(px) */
  width: number; height: number; focal: number;
  axes: Axes;
  /** 화각을 재려고 줄여 둔 밝기 그림(lens.ts) */
  dim: Float32Array;
  /** 한 바퀴를 돈 뒤 문을 보려고 더 찍은 사진인지. 그동안 휴대폰을 내렸거나 올렸을 수 있어서 천장 선은 방 모양을 찾는 데 쓰지 않는다. */
  extra?: boolean;
};

/** 벽이 천장이나 바닥과 만나는 선의 한 점. 방향은 북쪽에서 오른쪽으로 돈 라디안이다. */
export type Edge = {
  kind: "ceiling" | "floor";
  turn: number;
  /** 천장이나 바닥까지의 높이를 1로 본 벽까지의 거리 */
  reach: number;
  /** 얼마나 뚜렷한 선인지(0~1) */
  sure: number;
  /** 문 아래에서 찾은 바닥 선인지 */
  door: boolean;
  /** 바닥 선일 때, 같은 사진의 같은 쪽에 천장 선도 보였으면 천장 높이를 1로 본 벽까지의 거리. 휴대폰을 어떤 높이에 들었든 맞는다. 안 보였으면 0이다. */
  across: number;
  /** across가 있고 한 바퀴를 돌며 찍은 사진일 때, 휴대폰을 든 높이를 천장 높이로 나눈 값. 사진 한 장만으로 나오므로 그사이 자리를 옮겼어도 맞는다. 없으면 0이다. */
  tall: number;
  /** 찍을 때 휴대폰이 향한 방향 */
  front: number;
};

/** 모델이 낸 점수를 칸마다 더해서 1이 되는 확률로 바꾼다. */
export function chancesOf(scores: Float32Array, cols: number, rows: number): Float32Array {
  const cells = cols * rows, out = new Float32Array(KINDS * cells);
  for (let i = 0; i < cells; i++) {
    let top = -Infinity, sum = 0;
    for (let k = 0; k < KINDS; k++) top = Math.max(top, scores[k * cells + i]!);
    for (let k = 0; k < KINDS; k++) sum += out[k * cells + i] = Math.exp(scores[k * cells + i]! - top);
    for (let k = 0; k < KINDS; k++) out[k * cells + i]! /= sum;
  }
  return out;
}

/** 사진의 점이 땅에서 가리키는 쪽. slope는 높낮이로, 위를 보면 +이고 45도면 1이다. */
export function rayAt({ axes: { right, up, ahead }, width, height, focal }: Frame, x: number, y: number): { turn: number; slope: number } {
  const a = (x - width / 2) / focal, b = (height / 2 - y) / focal;
  const [east, north, rise] = [0, 1, 2].map((i) => right[i]! * a + up[i]! * b + ahead[i]!) as [number, number, number];
  return { turn: Math.atan2(east, north), slope: rise / Math.hypot(east, north) };
}

/** 사진 한 장에서 벽이 천장과 만나는 선, 바닥과 만나는 선을 열마다 찾는다. 바닥 쪽은 가구가 끼면 벽 자리를 알 수 없어서 버리고, 천장 쪽은 커튼이나 붙박이장이 천장까지 닿은 것으로 본다. */
export function edgesIn(frame: Frame): Edge[] {
  const { chances, cols, rows, width, height, axes } = frame, front = Math.atan2(axes.ahead[0], axes.ahead[1]);
  const at = (kind: number, row: number, col: number) => chances[(kind * rows + row) * cols + col]!;
  const side = (row: number, col: number) => at(WALL, row, col) + at(WINDOW, row, col) + at(DOOR, row, col);
  type Line = { row: number; sure: number };

  /** from부터 step 쪽으로 세 칸의 평균 */
  const mean = (get: (row: number) => number, from: number, step: number) => {
    const near = [0, 1, 2].map((i) => from + step * i).filter((row) => row >= 0 && row < rows);
    return near.reduce((sum, row) => sum + get(row), 0) / near.length;
  };
  /** 천장(바닥)이 벽으로 바뀌는 가장 뚜렷한 곳. step은 천장이면 아래로 1, 바닥이면 위로 -1이다. */
  const sharp = (kind: number, step: number, col: number): Line | null => {
    let best: Line | null = null;
    for (let row = step > 0 ? 0 : rows - 1; row + step >= 0 && row + step < rows; row += step) {
      const here = at(kind, row, col) - side(row, col), next = at(kind, row + step, col) - side(row + step, col);
      if (here <= 0 || next > 0) continue;
      const sure = Math.min(mean((r) => at(kind, r, col), row, -step), mean((r) => side(r, col), row + step, step));
      if (sure > 0.5 && (!best || sure > best.sure)) best = { sure, row: row + step * (here / (here - next)) };
    }
    return best;
  };
  /** 모델은 커튼과 장을 벽이 아니라 그 밖의 것으로 부르고, 어두운 천장도 확신하지 못한다. 그래서 천장일 확률이 조금(0.1)이라도 남은 가장 아래 칸까지 천장으로 보고, 확률이 반으로 떨어지는 곳을 선으로 삼는다. 천장에 달린 등은 아래에 천장이 또 나와서 걸러진다. 천장 사이에 벽이 끼어 있으면 유리 너머로 보이는 다른 방의 천장이라 버린다. */
  const faint = (col: number): Line | null => {
    let row = rows - 2;
    while (row >= 0 && at(CEILING, row, col) <= 0.1) row--;
    if (row < 1) return null;
    for (let r = 0; r < row; r++) if (side(r, col) > 0.5) return null;
    const here = at(CEILING, row, col), over = at(CEILING, row - 1, col), under = at(CEILING, row + 1, col), full = Math.max(here, over), half = full / 2;
    return { sure: Math.sqrt(full), row: here > half ? row + (here - half) / (here - under) : row - 1 + (over - half) / (over - here) };
  };

  const edges = Array.from({ length: cols }, (_, col) => col).flatMap((col): Edge[] => ([["ceiling", sharp(CEILING, 1, col) ?? faint(col)], ["floor", sharp(FLOOR, -1, col)]] as const).flatMap(([kind, line]) => {
    if (!line) return [];
    const { turn, slope } = rayAt(frame, (col + 0.5) * (width / cols), (line.row + 0.5) * (height / rows));
    return (kind === "ceiling" ? slope > 0.08 : slope < -0.12) ? [{ kind, turn, reach: 1 / Math.abs(slope), sure: line.sure, door: kind === "floor" && at(DOOR, Math.floor(line.row), col) > at(WALL, Math.floor(line.row), col), across: 0, tall: 0, front }] : [];
  }));
  const apart = (a: Edge, b: Edge) => Math.abs(2 * Math.sin((a.turn - b.turn) / 2)), tops = edges.filter(({ kind }) => kind === "ceiling");
  return edges.map((edge) => {
    const top = edge.kind === "floor" && tops.length ? tops.reduce((a, b) => (apart(b, edge) < apart(a, edge) ? b : a)) : null;
    return top && apart(top, edge) < 0.05 ? { ...edge, across: 1 / (1 / edge.reach + 1 / top.reach), tall: frame.extra ? 0 : top.reach / (edge.reach + top.reach) } : edge;
  });
}
