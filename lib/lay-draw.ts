import { type Face, fonts, INK, png, RED, TAPE } from "./card.ts";
import { type Axes, CEILING, clipNear, heading, type MyRoom, project, resized, toCamera, TURN, type Vec, wallAhead, type Walls } from "./lay.ts";
import { edgesOf, type Still } from "./lens.ts";
import { BED, DESK, fits, type Money } from "./size.ts";

/** 줄자 폭의 반(m) */
const TAPE_HALF = 0.16;

/** 겹쳐 볼 방. 이름은 짧은 이름이다. */
export type Laid = { name: string; area: number };
/** 그림에 적는 말. ends는 겹친 방의 이름표로 cut이면 선이 단추에 가린 것이고, wall은 내 방 벽까지의 거리(m)다. strip은 보낼 사진 아래 노란 띠의 세 줄이다. */
export type DrawnWords = { bed: string; desk: string; ends: (name: string, cut: boolean) => string; wall: (away: number) => string; strip: (room: Laid, money: Money) => [string, string, string] };
/** 어디서 어느 쪽을 보는지. front는 방의 정면으로 잡은 쪽(라디안), w와 h는 화면 크기(px), eye는 눈높이(m), reach는 선 자리에서 휴대폰까지(m), clear는 위쪽 단추가 가린 높이(px) */
export type View = { axes: Axes; front: number; w: number; h: number; focal: number; eye: number; reach: number; clear: number };
/** 카메라 화면 위에는 바닥이 비치게 칠하고, 카메라가 없으면 천장까지 막힌 방을 그린다. */
export type Look = keyof typeof LOOKS;
const LOOKS = {
  live: { floor: "rgba(201, 29, 12, 0.62)", end: "rgba(201, 29, 12, 0.3)", sides: "rgba(201, 29, 12, 0.18)", ceiling: null, edge: "#fff" },
  drawn: { floor: RED, end: "#e6eaea", sides: "#d3dadb", ceiling: "#f6f8f8", edge: INK },
};

/** 두 벽의 이름표를 놓을 높이(px, 이름표 가운데). 먼 벽은 선 위, 가까운 벽은 선 아래에 적어 서로 가리지 않는다. 먼 벽의 선이 위쪽 단추에 가리면 그 바로 아래로 내려온다. 자리가 없으면 null이다. */
export function labelRows({ far, near, half, top, bottom }: { far: number; near: number | null; half: number; top: number; bottom: number }) {
  const gap = 5, above = far - gap - half, high = above - half >= top ? above : Math.max(far + gap, top) + half;
  const low = near === null || near < top ? null : near + gap + half;
  return { far: high + half <= (near ?? bottom) ? high : null, near: low !== null && low + half <= bottom ? low : null };
}

/** 방 안에 서서 본 방. 자리는 (선 자리에서 오른쪽, 앞, 바닥에서 위)이고 단위는 m다. mine은 재 놓은 내 방이다. 있으면 견줄 방을 내 방 모양대로 그리고, 줄자와 이름표는 보고 있는 벽 쪽에 놓는다. */
export function paintRoom(g: CanvasRenderingContext2D, view: View, { name, area }: Laid, look: Look, mine: MyRoom | null, face: Face, words: DrawnWords) {
  const { floor, end, sides, ceiling, edge } = LOOKS[look];
  const side = Math.sqrt(area), half = side / 2, turn = heading(view.axes) - view.front;
  const [front, right, back, left]: Walls = mine ? resized(mine, area) : [side, half, 0, half];
  // 잰 방에서는 휴대폰이 몸을 따라 돈다. 그린 방에서는 뒷벽에 등을 대고 서서, 돌면 벽 뒤로 나간다
  const phone = mine ? [view.reach * Math.sin(turn), view.reach * Math.cos(turn)] as const : [0, view.reach] as const;
  const seen = ([x, y, z]: Vec) => toCamera(view.axes, view.front, [x - phone[0], y - phone[1], z - view.eye]);
  function plane(corners: Vec[], fill: string | null, line?: string, width = 3) {
    const shown = clipNear(corners.map(seen)).map((p) => project(p, view));
    if (shown.length < 3) return;
    g.beginPath();
    for (const [x, y] of shown) g.lineTo(x, y);
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (line) {
      g.strokeStyle = line;
      g.lineWidth = width;
      g.stroke();
    }
  }
  const flat = (x0: number, y0: number, x1: number, y1: number, z = 0): Vec[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  const wall = (x0: number, y0: number, x1: number, y1: number): Vec[] => [[x0, y0, 0], [x1, y1, 0], [x1, y1, CEILING], [x0, y0, CEILING]];
  /** 바닥에 적는 글자. tall은 실제 높이(m)이고 lines만큼 아래로 내린다. 억지로 키우면 그림의 선과 겹쳐서, 작아지거나 반쯤 가려지면 쓰지 않는다. taken은 이름표와 선이 차지한 높이(px)로, 글자나 글자가 가리키는 눈금이 거기 걸려도 쓰지 않는다. 썼으면 true다. */
  function write(text: string, at: Vec, tall: number, color: string, lines = 0, taken: [number, number][] = []): boolean {
    const p = seen(at), size = Math.min(44, view.w * 0.075, (view.focal * tall) / p[2]);
    if (p[2] < 0.3 || size < 11) return false;
    const [x, row] = project(p, view), y = row + lines * size;
    g.font = face(size);
    const wide = g.measureText(text).width / 2;
    if (x < wide || x > view.w - wide || y - size / 2 < view.clear || y + size / 2 > view.h || taken.some(([from, to]) => y + size / 2 > from && Math.min(row, y - size / 2) < to)) return false;
    g.fillStyle = color;
    g.fillText(text, x, y);
    return true;
  }
  /** 화면 끝에서 잘리지 않게 안으로 당긴 이름표. y는 가운데 높이(px) */
  function tag(text: string, x: number, y: number, size: number, back: string) {
    g.font = face(size);
    const width = Math.min(g.measureText(text).width, view.w * 0.88) + size * 0.6, room = width / 2 + 8;
    g.fillStyle = back;
    x = Math.max(room, Math.min(view.w - room, x));
    g.fillRect(x - width / 2, y - size * 0.68, width, size * 1.36);
    g.fillStyle = "#fff";
    g.fillText(text, x, y, width);
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";

  const corners: [number, number][] = [[-left, front], [right, front], [right, -back], [-left, -back]];
  if (ceiling) plane(flat(-left, -back, right, front, CEILING), ceiling, edge);
  corners.forEach(([x, y], i) => {
    const [nextX, nextY] = corners[(i + 1) % 4]!;
    plane(wall(x, y, nextX, nextY), i % 2 ? sides : end, edge);
  });
  plane(flat(-left, -back, right, front), floor, edge, 4);
  // 카메라에는 진짜 가구가 비쳐서 그리지 않는다
  if (look === "drawn" && fits(area)) {
    plane(flat(-half, side - BED.h, -half + BED.w, side), null, "#fff", 2);
    plane(flat(half - DESK.w, side - DESK.h, half, side), null, "#fff", 2);
    // 휴대폰 화면은 좁아서 침대가 다 안 들어온다. 글자는 줄자 쪽으로 당겨 둔다
    write(words.bed, [Math.min(-half + BED.w - 0.6, -0.7), side - BED.h / 2, 0], 0.17, "#fff");
    write(words.desk, [half - DESK.w / 2, side - DESK.h / 2, 0], 0.17, "#fff");
  }

  // 보고 있는 벽. 줄자는 발밑에서 그 벽까지 놓는다. 내 방과 같은 모양이라 두 방에서 같은 벽이다
  const walls: Walls = [front, right, back, left], mineWalls = mine && resized(mine, mine.depth * mine.width);
  const facing = mine ? wallAhead(walls, turn) : 0, toRight = (facing + 1) % 4, toLeft = (facing + 3) % 4;
  const [sin, cos] = [[0, 1], [1, 0], [0, -1], [-1, 0]][facing] as [number, number];
  const ahead = (t: number, aside = 0): Vec => [sin * t + cos * aside, cos * t - sin * aside, 0];
  const strip = (from: number, to: number, a: number, b: number) => [ahead(from, a), ahead(from, b), ahead(to, b), ahead(to, a)];
  const theirs = walls[facing]!, own = mineWalls ? mineWalls[facing]! : null, reach = Math.max(theirs, own ?? 0);
  plane(strip(0, reach, -TAPE_HALF, TAPE_HALF), TAPE);
  for (let t = 0.5; t < reach; t += 0.5) plane(strip(t - 0.012, t + 0.012, -TAPE_HALF, t % 1 ? -TAPE_HALF / 2 : TAPE_HALF), INK);
  // 내 방 테두리. 가까운 벽에서도 막대처럼 굵어지지 않게 화면에서 같은 굵기로 긋는다
  if (mineWalls) for (const [color, width] of [["#fff", 9], [INK, 5]] as const) plane(flat(-mineWalls[3], -mineWalls[2], mineWalls[1], mineWalls[0]), null, color, width);

  // 이름표는 몸을 돌려도 벽을 따라 화면 가운데로 온다. 벽이 끝나면 모서리에 남는다
  const lineOf = (w: Walls) => {
    const away = w[facing]!, p = seen(ahead(away, Math.max(-w[toLeft]!, Math.min(w[toRight]!, away * Math.tan(turn - facing * TURN)))));
    if (p[2] < 0.3) return null;
    const at = project(p, view);
    return at[0] < 0 || at[0] > view.w ? null : at;
  };
  const line = lineOf(walls), ownLine = mineWalls && lineOf(mineWalls);
  const size = Math.max(16, Math.min(30, view.w * 0.066)), tall = size * 0.68;
  const farther = own === null || theirs >= own, [far, near] = farther ? [line, ownLine] : [ownLine, line];
  const rows = far && labelRows({ far: far[1], near: near?.[1] ?? null, half: tall, top: view.clear + 8, bottom: view.h - 4 });
  const [y, ownY] = !rows ? [null, null] : farther ? [rows.far, rows.near] : [rows.near, rows.far];
  const around = (middle: number | null | undefined, half: number): [number, number][] => (middle == null ? [] : [[middle - half, middle + half]]);
  const taken = [...around(y, tall), ...around(ownY, tall), ...around(line?.[1], 5), ...around(ownLine?.[1], 5)];
  // 1m 눈금이 모두 가리면 0.5m 눈금에라도 적는다
  let numbered = false;
  for (const from of [1, 0.5]) if (!numbered) for (let t = from; t < reach; t++) if (write(`${t}m`, ahead(t), 0.13, INK, 0.75, taken)) numbered = true;
  if (line && y !== null) tag(words.ends(name, line[1] < view.clear), line[0], y, size, RED);
  if (ownLine && ownY !== null) tag(words.wall(own!), ownLine[0], ownY, size, INK);
}

/** 카메라 화면을 w, h 칸에 꽉 채울 때의 배율. 영상 크기를 아직 모르면 세로 9:16으로 본다. */
export const cover = (w: number, h: number, { videoWidth, videoHeight }: HTMLVideoElement) => Math.max(w / (videoWidth || 9), h / (videoHeight || 16));

/** 지금 카메라 화면을 화각을 알아낼 만큼만 작게 남긴다. 기기 안에서만 쓴다. */
export function stillOf(video: HTMLVideoElement, axes: Axes): Still | null {
  const k = 160 / Math.max(video.videoWidth, video.videoHeight), width = Math.round(video.videoWidth * k), height = Math.round(video.videoHeight * k);
  if (!width || !height) return null;
  const g = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(video, 0, 0, width, height);
  return { edges: edgesOf(g.getImageData(0, 0, width, height)), w: width, h: height, axes };
}

/** 지금 카메라 화면에 방을 겹쳐 한 장으로 만든다. 기기 안에서만 그린다. */
export async function drawLaid(video: HTMLVideoElement, view: View, room: Laid, mine: MyRoom | null, money: Money, words: DrawnWords): Promise<Blob> {
  const width = 1080, strip = 270, scale = width / view.w, top = Math.round(view.h * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width, height: top + strip });
  const g = canvas.getContext("2d")!;
  const font = fonts(), lines = words.strip(room, money);
  const k = cover(view.w, view.h, video), w = video.videoWidth * k, h = video.videoHeight * k;
  g.scale(scale, scale);
  g.drawImage(video, (view.w - w) / 2, (view.h - h) / 2, w, h);
  paintRoom(g, view, room, "live", mine, font.title, words);
  // 글꼴을 기다리는 동안 손이 움직여도 누른 순간의 화면이 남게, 띠는 맨 나중에 그린다
  await document.fonts.load(font.title(66), lines.join(""));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = TAPE;
  g.fillRect(0, top, width, strip);
  g.fillStyle = "#b98d00";
  g.fillRect(0, top + strip - 10, width, 10);
  g.fillStyle = INK;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  for (const [text, y, size] of [[lines[0], 88, 66], [lines[1], 158, 48], [lines[2], 220, 40]] as const) {
    g.font = font.title(size);
    g.fillText(text, 48, top + y, width - 96);
  }
  return png(canvas);
}
