"use client";

import { useEffect, useRef, useState } from "react";
import { fonts } from "../lib/card.ts";
import { cover, drawLaid, type DrawnWords, paintRoom, stillOf, type Laid, type View } from "../lib/lay-draw.ts";
import { type Aim, aimAt, type Axes, CEILING, farWall, focalLength, heading, type MyRoom, REACH, roomFrom, rotation, sideWall, STANDING, tallerCeiling, TURN, turnLeft } from "../lib/lay.ts";
import { fitLens, type Still } from "../lib/lens.ts";
import { LAY_HASH, SITE_NAME } from "../lib/site-info.ts";
import { shareHash, type Money, type Shared, type SizeRow } from "../lib/size.ts";
import { depthLine, keep, metres, pyeong, shortName } from "../lib/words.ts";
import { sendPicture, type Sent, SentPicture } from "./RoomSize.tsx";

const TROUBLES = {
  inApp: "카카오톡 같은 앱 안에서는 카메라를 못 쓸 때가 있어요. 이 주소를 사파리나 크롬으로 열어 주세요.",
  insecure: "주소가 https로 시작해야 카메라를 쓸 수 있어요.",
  denied: "카메라를 허용하지 않아서 비출 수 없어요. 브라우저 설정에서 이 사이트의 카메라를 허용해 주세요.",
  none: "쓸 수 있는 카메라를 찾지 못했어요. 다른 앱이 카메라를 쓰고 있으면 끄고 다시 눌러 주세요.",
  tiltDenied: "기울기 센서를 허용하지 않아서 잴 수 없어요. 브라우저를 완전히 닫았다가 열거나, 사이트 설정에서 동작 센서를 허용해 주세요.",
  noTilt: "이 기기는 기울기를 알려 주지 않아서 잴 수 없어요.",
};
type Trouble = keyof typeof TROUBLES;

const DRAWN: DrawnWords = {
  bed: "침대", desk: "책상", ends: (name, cut) => `${name} 방은 ${cut ? "더 멀리" : "여기까지"}`, wall: (away) => `내 방 벽 ${away.toFixed(1)}m`,
  strip: ({ name, area }, { deposit, rent }) => [`${name} ${pyeong(area)}(${area}㎡) 방을 겹쳐 봤어요`, `보증금 ${deposit}에 월세 ${rent}`, `${SITE_NAME}  ${location.host}`],
};
/** 화면에 나오는 말. 영어 화면은 같은 꼴의 말을 건네 온다(LayRoomEn.tsx). */
const KO = {
  troubles: TROUBLES, drawn: DRAWN, short: shortName,
  open: "지금 있는 방이랑 비교하기", openAgain: "지금 있는 방 다시 재기", title: "지금 있는 방 재기", close: "닫기", upright: "휴대폰을 세워 주세요",
  measuring: "재기", measuringView: "방을 재는 카메라 화면", undo: "한 번 전으로",
  rooms: "겹쳐 볼 방", roomSize: ({ name, area }: Laid): React.ReactNode => keep(`${name} ${pyeong(area)}`),
  laidView: (name: string) => `카메라에 비친 바닥에 겹친 ${name} 방`,
  drawnView: (name: string) => `눈높이에서 본 ${name} 방.${byTouch() ? "" : " 화살표 키로 둘러봐요."}`,

  /** 어디에 서서 어느 선을 겨누는지 옆에서 본 그림의 말 */
  how: { alt: "방 가운데 서서 앞 벽의 바닥 선과 천장 선을 겨누고, 제자리에서 한 바퀴 도는 그림", floor: "바닥 선", ceiling: "천장 선", turn: "한 바퀴" },
  ready: "지금 있는 방이 몇 평인지 재요",
  readyMore: keep("방 가운데쯤 서서 휴대폰을 눈높이에 들어요. 노란 줄을 선에 맞추고 누르면서, 그 자리에서 오른쪽으로 한 바퀴 돌아요."),
  /** 재는 차례 1, 2, 3~5 */
  order: ["앞 벽의 바닥 선", "그 벽의 천장 선", keep("돌면서 나머지 벽 3개의 천장 선")],
  camera: "카메라 켜고 재기", cameraOpening: "카메라를 켜고 있어요", cameraAgain: "카메라 다시 켜 보기", noCamera: (name: string) => keep(`재지 않고 ${name} 방만 그림으로 보기`),
  privacy: keep("카메라 화면은 저장하거나 보내지 않아요. 사진은 마지막에 직접 보낼 때만 나가요."),

  /** 노란 줄에 붙는 말 */
  aim: {
    floor: "이 줄을 바닥 선에", ceiling: "이 줄을 천장 선에", down: "아래로 기울이세요", up: "위로 기울이세요", left: "왼쪽으로 조금 도세요", right: "오른쪽으로 도세요",
    wall: (away: number) => `벽까지 ${metres(away)}`, lost: "천장 선에 맞추세요", stuck: "안 눌리면 눈높이에 들고 한 번 전으로",
  },
  /** 잴 때 큰 글씨로 하는 말, 작은 글씨로 하는 말. 큰 글씨만 읽어도 맞게 움직이게 쓴다. */
  steps: [
    ["1/5 앞\u00a0벽의 바닥\u00a0선", keep("방 가운데쯤 서서 휴대폰을 눈높이에 들고, 앞\u00a0벽과 바닥이 만나는 선에 맞추세요. 침대가 가리면 그\u00a0벽에서 바닥이 보이는 곳이면 돼요.")],
    ["2/5 그\u00a0벽의 천장\u00a0선", keep("눈높이에 든 채로 휴대폰만 위로 기울여 맞추세요. 옷장이 가리면 그 옆으로 보이는 천장\u00a0선이면 돼요.")],
    ["3/5 오른쪽으로 돌아 천장\u00a0선", keep("그 자리에서 오른쪽으로 돌면 다음 벽이 보여요. 옷장이 가리면 그 옆으로 보이는 천장\u00a0선이면 돼요.")],
    ["4/5 한 번 더 돌아 천장\u00a0선", keep("그 자리에서 오른쪽으로 한 번 더 돌면 다음 벽이에요. 옷장이 가리면 그 옆으로 보이는 천장\u00a0선이면 돼요.")],
    ["5/5 마지막 벽의 천장\u00a0선", keep("그 자리에서 오른쪽으로 한 번만 더 돌면 마지막 벽이에요. 옷장이 가리면 그 옆으로 보이는 천장\u00a0선이면 돼요.")],
  ] as [string, string][],
  /** 다 겨눴는데 방이 안 나왔을 때 */
  missed: ["선이 맞지 않았어요", keep("앞 벽의 바닥 선부터 다시 맞춰 주세요.")] as [string, string],
  markFloor: "바닥 선에 맞췄어요", markCeiling: "천장 선에 맞췄어요", restart: "처음부터 다시 재기", again: "다시 재기",

  /** 다 쟀을 때. floor는 내 방 넓이(㎡) */
  result: ({ depth, width }: MyRoom, floor: number, { name, area }: Laid, money: Money): [React.ReactNode, string] => [
    keep(`지금 있는\u00a0방은 약 ${pyeong(floor)}`),
    keep(`${metres(depth)} × ${metres(width)}, 약 ${floor}㎡예요. 보증금 ${money.deposit}에\u00a0월세\u00a0${money.rent}이면 ${name} 방은 부엌과 화장실까지 합쳐 보통 ${pyeong(area)}이에요.`),
  ],
  tall: (high: number) => keep(`눈높이에 들었나요? 그럼 천장이 ${metres(high)}보다 높은\u00a0방이에요.`), recount: (taller: number) => keep(`천장 ${metres(taller)}로 다시 계산하기`),
  lay: (name: string) => keep(`${name} 방을 이 바닥에 겹쳐 보기`),
  highFold: (high: number) => keep(`천장을 ${metres(high)}로 봤어요. 다르면 고치기`), high: (_high: number) => "천장 높이 (m)",
  highNotes: [
    keep("천장이 더 높으면 방이 실제보다 작게, 더 낮으면 크게 나와요. 네모난 방으로 보고 재서, 욕실이 튀어나온 방은 실제보다 크게 나와요."),
    keep("재는 동안 발을 옮겼거나, 옷장 윗선처럼 천장이 아닌 선에 맞췄으면 다시 재 주세요."),
  ],
  /** 겹쳐 볼 때 */
  laid({ name, area }: Laid, floor: number): [React.ReactNode, string] {
    const more = Math.round((parseFloat(pyeong(area)) - parseFloat(pyeong(floor))) * 10) / 10;
    return [
      keep(Math.abs(more) < 0.3 ? `${name} 방이랑 크기가 비슷해요` : `${name} 방이 ${Math.abs(more)}평 더 ${more > 0 ? "넓어요" : "좁아요"}`),
      keep(`그 자리에서 돌며 벽을 보세요. 부엌과\u00a0화장실까지 합친 보통 ${name} 방을 내\u00a0방 모양대로 그렸어요. 비뚤면 벽을 똑바로\u00a0보고 화면을 누르세요.`),
    ];
  },
  use: "내 방까지 한 그림에서 보기", send: "친구에게 보내기", failed: "이 브라우저에서는 그림을 만들지 못했어요.", back: "다시 비추기",
  link: (shared: Shared) => `/${shareHash(shared)}`,
  photo: ({ name, area }: Laid) => ({ file: `${name} 방 겹쳐 보기.png`, text: `${name} ${pyeong(area)} 방을 내 방에 겹쳐 봤어. 네 방도 재 봐.` }),
  sent: (sent: Sent): React.ReactNode => <SentPicture sent={sent} alt={sent.text.split("\n")[0]!} />,

  /** 카메라 없이 그린 방에 서 있을 때의 말 */
  stood({ name, area }: Laid, other: Laid | undefined, byHand: boolean): [string, string] {
    const side = Math.sqrt(area);
    return [other ? depthLine(name, side, `${other.name} 방`, Math.sqrt(other.area)) : `${name} 방에 서서 본 눈높이예요`,
      keep(`${pyeong(area)}(${area}㎡)을 한 변 ${metres(side)} 정사각형으로 그렸어요. ${byHand ? (byTouch() ? "끌어서 둘러봐요." : "끌거나 화살표 키로 둘러봐요.") : "휴대폰을 눈앞에 들고 둘러봐요."}`)];
  },
  // shortcut: 처음 화면의 주소만 담은 그림이다, 넣은 돈까지 넘겨야 하면 QR을 그 자리에서 그린다
  qr: <p className="lay-qr"><img src="/qr.svg" alt="rent-reality-check-rosy.vercel.app 주소가 담긴 QR 코드" width={112} height={112} /><span>{keep("지금 있는 방을 재려면 휴대폰 카메라로 이 QR을 찍고, 열린 화면에서 “지금 있는 방이랑 비교하기”를 누르세요.")}</span></p> as React.ReactNode,
};
export type LayWords = typeof KO;
export type LayProps = { /** 이미 잰 방이 그림에 있는지 */ again: boolean; money: Money; here: SizeRow; there: SizeRow; onArea: (area: number) => void };
type Step =
  | { at: "closed" }
  | { at: "ready"; trouble: Trouble | null }
  /** 카메라와 센서를 써도 되는지 묻는 동안 */
  | { at: "opening" }
  /** taps는 STEPS의 순서로 겨눈 것. laid면 재고 나서 방을 겹쳐 보는 중이다. */
  | { at: "live"; stream: MediaStream; taps: Aim[]; laid: boolean; shot: Sent | "failed" | null }
  | { at: "drawn"; by: "hand" | "tilt" };

export const byTouch = () => matchMedia("(pointer: coarse)").matches;
const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());
const inApp = (why: Trouble): Trouble => (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\//i.test(navigator.userAgent) ? "inApp" : why);

/** 아이폰은 단추를 누른 바로 그때 물어야 센서를 쓰게 해 준다. 묻지 않는 기기는 그냥 된다. */
async function askTilt(): Promise<boolean> {
  const Tilt = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  return !Tilt?.requestPermission || (await Tilt.requestPermission().catch(() => "denied")) === "granted";
}
async function openCamera(tilt: Promise<boolean>): Promise<MediaStream | Trouble> {
  if (!isSecureContext) return inApp("insecure");
  if (!(await tilt)) return inApp("tiltDenied");
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
  } catch (e) {
    return inApp((e as Error).name === "NotAllowedError" ? "denied" : "none");
  }
}

/** compass는 몸을 돌린 만큼을 기기가 알려 주는지. 못 알려 주는 기기는 null이나 0만 준다. */
type Pose = { axes: Axes; front: number; compass: boolean };
/** 손으로 둘러볼 때. turn은 오른쪽으로, down은 아래로 돌린 각도(도) */
const lookBy = ({ turn, down }: { turn: number; down: number }): Pose => ({ axes: rotation(-turn, 90 - down, 0), front: 0, compass: false });
const KEYS: Record<string, [right: number, down: number]> = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] };

/** 지금 있는 방을 재고, 같은 돈으로 계약된 방을 그 바닥에 실제 크기로 겹쳐 본다. 카메라 화면은 기기 밖으로 나가지 않는다. */
export function LayRoom({ again, money, here, there, onArea, words = KO }: LayProps & { words?: LayWords }) {
  const [step, setStep] = useState<Step>({ at: "closed" });
  const [picked, setPicked] = useState("");
  const [high, setHigh] = useState(String(CEILING));
  /** 노란 줄에 붙은 말과, 지금 눌러도 되는지 */
  const [aim, setAim] = useState<Guide>({ ok: false, say: "", away: "" });
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const pose = useRef<Pose | null>(null);
  /** 조금 전까지 휴대폰이 향한 쪽과 그 시각(ms) */
  const aims = useRef<[at: number, axes: Axes][]>([]);
  /** 바닥 선을 누를 때의 화면과, 거기서 고개를 들다가 가장 똑바로 앞을 본 화면. 천장 선을 누를 때의 화면까지 이어서 이 기기의 화각(lens)을 알아낸다. */
  const low = useRef<Still | null>(null);
  const mid = useRef<Still | null>(null);
  const lens = useRef<number | null>(null);
  const hand = useRef({ turn: 0, down: 10 });
  const grip = useRef({ x: 0, y: 0 });
  /** 아래쪽 단추가 바뀐 시각(ms). 두 번 눌러서 다음 단추까지 눌리지 않게 한다. */
  const changed = useRef(0);
  /** 허락을 기다리는 사이에 닫거나 다른 단추를 눌렀는지 알아내는 번호 */
  const asked = useRef(0);

  const rooms: Laid[] = [here, there].flatMap((r) => (r.room ? [{ name: words.short(r.name), area: r.room.area }] : []));
  const room = rooms.find((r) => r.name === picked) ?? rooms[0];
  const live = step.at === "live", drawn = step.at === "drawn";
  const stream = live ? step.stream : null;
  const taps = live ? step.taps : [], ceiling = Number(high) >= 1.8 && Number(high) <= 5 ? Number(high) : CEILING;
  const mine = roomFrom(taps, ceiling), laid = live && step.laid;

  useEffect(() => () => { asked.current++; }, []);
  useEffect(() => { changed.current = performance.now(); }, [step.at, taps.length, laid]);
  useEffect(() => {
    if (!stream) return;
    video.current!.srcObject = stream;
    // 전화가 오거나 다른 앱이 카메라를 가져가면 화면이 멈춘 채 거리만 바뀐다
    stream.getVideoTracks()[0]!.onended = () => setStep({ at: "ready", trouble: "none" });
    return () => stop(stream);
  }, [stream]);

  useEffect(() => {
    if (!live && !drawn) return;
    let felt = false;
    // 옆으로 긴 PC 화면은 위아래가 좁아서, 더 숙여야 바닥이 반을 채운다
    hand.current = { turn: 0, down: byTouch() ? 10 : 24 };
    pose.current = drawn ? lookBy(hand.current) : null;
    aims.current = [];
    const tilt = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      const axes = rotation(alpha ?? 0, beta, gamma);
      pose.current = { axes, front: felt ? pose.current!.front : heading(axes), compass: !!alpha };
      aims.current = [...aims.current.slice(-60), [performance.now(), axes]];
      if (!felt && drawn) setStep({ at: "drawn", by: "tilt" });
      felt = true;
    };
    // 책상에 놓인 노트북도 기울기를 알려 주는 것이 있어서, 그린 방에서는 손에 드는 기기만 듣는다
    if (live || byTouch()) addEventListener("deviceorientation", tilt);
    const quiet = setTimeout(() => { if (live && !felt) setStep({ at: "ready", trouble: inApp("noTilt") }); }, 1500);
    canvas.current!.focus();
    return () => {
      removeEventListener("deviceorientation", tilt);
      clearTimeout(quiet);
    };
  }, [step.at]);

  useEffect(() => {
    if ((!live && !drawn) || !room) return;
    const board = canvas.current!, g = board.getContext("2d")!, face = fonts().title;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const width = Math.round(board.clientWidth * devicePixelRatio), height = Math.round(board.clientHeight * devicePixelRatio);
      if (board.width !== width || board.height !== height) Object.assign(board, { width, height });
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      g.clearRect(0, 0, board.clientWidth, board.clientHeight);
      const view = sight();
      if (!view) return;
      if (!live || laid) return paintRoom(g, view, room, live ? "live" : "drawn", mine, face, words.drawn);
      const level = (axes: Axes) => Math.abs(aimAt(axes).slope);
      if (taps.length === 1 && level(view.axes) < 0.3 && (!mid.current || level(view.axes) < level(mid.current.axes) - 0.03)) mid.current = stillOf(video.current!, view.axes);
      const next = guide(taps, aimAt(view.axes), pose.current!.compass, ceiling, words.aim);
      setAim((now) => (now.say === next.say && now.away === next.away ? now : next));
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [step.at, laid, taps.length, high, room?.name, room?.area]);

  /** 지금 화면에 보이는 대로. 센서 값이 아직 없거나, 화면이 바뀌어 캔버스가 막 사라졌으면 null이다. */
  function sight(): View | null {
    if (!pose.current || !canvas.current) return null;
    const { clientWidth: w, clientHeight: h } = canvas.current, v = video.current;
    // 그린 방은 옆벽까지 보이게 카메라보다 넓게 본다
    const focal = v ? focalLength(Math.max(v.videoWidth || 9, v.videoHeight || 16) * cover(w, h, v), lens.current) : Math.max(w, h) / 2;
    const { axes, front } = pose.current;
    return { axes, front, w, h, focal, eye: laid && mine ? mine.held : STANDING, reach: REACH, clear: tools.current ? tools.current.offsetTop + tools.current.offsetHeight : 0 };
  }
  /** 지금 보는 쪽을 정면으로 잡는다. 잰 방에서는 보고 있는 벽만 똑바로 맞추고 앞 벽을 바꾸지 않는다. */
  function setFront() {
    if (!pose.current) return;
    const now = heading(pose.current.axes);
    pose.current.front = laid ? now - Math.round((now - pose.current.front) / TURN) * TURN : now;
  }
  /** 누르는 순간 손이 흔들려서, 누르기 조금 전에 멈춰 있던 동안의 가운데 값을 쓴다. */
  function tap() {
    if (!live || !pose.current) return;
    const now = performance.now(), held = aims.current.filter(([at]) => at > now - 350 && at < now - 120).map(([, axes]) => axes).sort((a, b) => aimAt(a).slope - aimAt(b).slope);
    const axes = held[held.length >> 1] ?? pose.current.axes, at = step.taps.length, still = at < 2 ? stillOf(video.current!, axes) : null;
    if (at === 0) [low.current, mid.current] = [still, null];
    // 한 번 알아낸 화각은 기기가 같으니, 다음에 못 알아내도 그대로 쓴다
    if (at === 1 && low.current && mid.current && still) lens.current = fitLens(low.current, mid.current, still) ?? lens.current;
    setStep({ ...step, taps: [...step.taps, aimAt(axes)] });
  }
  function lookAround(right: number, down: number) {
    const now = hand.current;
    hand.current = { turn: now.turn + right, down: Math.max(-60, Math.min(80, now.down + down)) };
    pose.current = lookBy(hand.current);
  }

  function hold(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY };
  }
  function drag(e: React.PointerEvent) {
    if (!e.buttons || !e.isPrimary) return;
    // 그린 방의 초점 거리는 긴 쪽의 반이라, 화면 가운데의 1px이 이만큼(도)이다
    const degrees = 360 / Math.PI / Math.max(e.currentTarget.clientWidth, e.currentTarget.clientHeight);
    lookAround((grip.current.x - e.clientX) * degrees, (grip.current.y - e.clientY) * degrees);
    grip.current = { x: e.clientX, y: e.clientY };
  }
  function turnByKey(e: React.KeyboardEvent) {
    const by = KEYS[e.key];
    if (!by) return;
    e.preventDefault();
    lookAround(...by);
  }

  async function shine() {
    const tilt = askTilt(), turn = ++asked.current;
    setStep({ at: "opening" });
    const opened = await openCamera(tilt);
    if (typeof opened === "string") {
      if (asked.current === turn) setStep({ at: "ready", trouble: opened });
    } else if (asked.current === turn) setStep({ at: "live", stream: opened, taps: [], laid: false, shot: null });
    else stop(opened);
  }
  async function standInDrawn() {
    const tilt = askTilt(), turn = ++asked.current;
    await tilt;
    if (asked.current === turn) setStep({ at: "drawn", by: "hand" });
  }
  async function send() {
    const view = sight();
    if (!live || !room || !view) return;
    const shown = (shot: Sent | "failed" | null) => setStep((now) => (now.at === "live" ? { ...now, shot } : now));
    const { file, text } = words.photo(room), link = location.origin + words.link({ ...money, here: here.name, there: there.name });
    try {
      const blob = await drawLaid(video.current!, { ...view, clear: 0 }, room, mine, money, words.drawn);
      shown(await sendPicture(blob, file, `${text}\n${link}`));
    } catch {
      shown("failed");
    }
  }

  function open() {
    dialog.current!.showModal();
    setStep(byTouch() ? { at: "ready", trouble: null } : { at: "drawn", by: "hand" });
  }
  // 다른 화면의 "내 방 크기 재기"가 이 주소로 온다. 새로 고칠 때 또 열리지 않게 주소에서 지운다
  useEffect(() => {
    if (location.hash !== LAY_HASH || !room) return;
    history.replaceState(history.state, "", location.pathname + location.search);
    open();
  }, []);

  const close = <button type="button" className="pick shut" onClick={() => dialog.current!.close()}>{words.close}</button>;
  const byHand = step.at === "drawn" && step.by === "hand";
  return (
    <>
      <button type="button" className="pick main" disabled={!room} onClick={open}>{again ? words.openAgain : words.open}</button>
      <dialog ref={dialog} className="lay" aria-label={words.title} onClose={() => { asked.current++; setStep({ at: "closed" }); }}>
        {room && (step.at === "ready" || step.at === "opening") && <>
          {close}
          <div className="lay-pad">
            <Ready words={words} name={room.name} opening={step.at === "opening"} trouble={step.at === "ready" ? step.trouble : null} onCamera={shine} onDrawn={standInDrawn} />
          </div>
        </>}
        {room && (live || drawn) && <>
          <div className="lay-stage">
            {live && <video ref={video} playsInline muted autoPlay />}
            <canvas ref={canvas} role="img" tabIndex={drawn ? 0 : -1} aria-label={!live ? words.drawnView(room.name) : laid ? words.laidView(room.name) : words.measuringView}
              onClick={byHand || (live && !laid) ? undefined : setFront} onPointerDown={byHand ? hold : undefined} onPointerMove={byHand ? drag : undefined} onKeyDown={byHand ? turnByKey : undefined} />
            {live && !laid && !mine && <p className="lay-aim">{aim.say} {aim.away && <small>{aim.away}</small>}</p>}
            {/* shortcut: 눕힌 화면의 각도는 바로잡지 않고 세워 달라고만 한다, 눕혀 쓰려는 사람이 있으면 screen.orientation.angle만큼 돌린다 */}
            <p className="lay-upright">{words.upright}</p>
            <div className="lay-top" ref={tools}>
              <div role="group" aria-label={live && !laid ? words.measuring : words.rooms}>
                {live && !laid && taps.length > 0 && <button type="button" className="pick back" onClick={() => setStep({ ...step, taps: taps.slice(0, -1) })}>{words.undo}</button>}
                {(!live || laid) && rooms.map((r) => <button key={r.name} type="button" className="pick" aria-pressed={r === room} onClick={() => setPicked(r.name)}>{words.roomSize(r)}</button>)}
              </div>
              {close}
            </div>
          </div>
          <div className="lay-foot" onClickCapture={(e) => { if (performance.now() - changed.current < 400) e.stopPropagation(); }}>
            {!live ? <Stood words={words} room={room} other={rooms.find((r) => r !== room)} byHand={byHand} />
              : step.shot && step.shot !== "failed" ? (
                <div className="sent" role="status">
                  {words.sent(step.shot)}
                  <button type="button" className="pick" onClick={() => setStep({ ...step, shot: null })}>{words.back}</button>
                </div>
              ) : <>
                <Measured words={words} room={room} money={money} at={step.taps.length} mine={mine} laid={laid} ready={aim.ok} high={ceiling} typed={high} onHigh={setHigh} onTap={tap} onAgain={() => setStep({ ...step, taps: [], laid: false })}
                  onLay={() => { if (pose.current && mine) pose.current.front = mine.front; setStep({ ...step, laid: true }); }} onSend={send} onUse={(area) => { dialog.current!.close(); onArea(area); }} />
                {step.shot && <p role="alert">{words.failed}</p>}
              </>}
          </div>
        </>}
      </dialog>
    </>
  );
}

type Guide = { ok: boolean; say: string; away: string };
/** 지금 겨눈 곳에 할 말과, 단추를 눌러도 되는지 */
function guide(taps: Aim[], now: Aim, compass: boolean, high: number, words: LayWords["aim"]): Guide {
  const no = (say: string, away = "") => ({ ok: false, say, away });
  const [floor, first] = taps;
  if (!floor) return now.slope < -0.2 ? { ok: true, say: words.floor, away: "" } : no(words.down);
  // 돌지 않고 같은 벽을 또 누르거나 벽을 건너뛰면 엉뚱한 방이 된다. 옷장을 피해 35도까지는 비껴 봐도 된다
  const left = first && compass ? turnLeft(first, taps.length - 1, now) : 0;
  if (Math.abs(left) > 0.61) return no(left < 0 && left > -2.4 ? words.left : words.right);
  if (now.slope < 0.03) return no(words.up);
  const away = first ? sideWall(now, farWall(floor, first, high)?.held ?? high, high) : farWall(floor, now, high)?.away;
  return away ? { ok: true, say: words.ceiling, away: words.wall(away + REACH) } : no(words.lost, words.stuck);
}

/** 어디에 서서 어느 선을 겨누는지 옆에서 본 그림 */
const HowTo = ({ words }: { words: LayWords["how"] }) => (
  <svg className="lay-how" viewBox="0 0 360 170" role="img" aria-label={words.alt}>
    <path d="M40 20H320V150H40Z" fill="#fff" stroke="var(--ink)" strokeWidth="4" />
    <path d="M186 60 320 150M186 60 320 20" stroke="var(--tape)" strokeWidth="5" />
    <circle cx="158" cy="60" r="10" fill="var(--ink)" />
    <path d="M156 72V108L152 144M156 108 164 144M156 82 172 82 182 66" fill="none" stroke="var(--ink)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M185 50V70" stroke="var(--red)" strokeWidth="6" />
    <path d="M190 124C186 140 126 140 122 122" fill="none" stroke="var(--red)" strokeWidth="4" />
    <path d="M113 128 121 111 132 125Z" fill="var(--red)" />
    <g fill="var(--red)"><circle cx="320" cy="150" r="13" /><circle cx="320" cy="20" r="13" /></g>
    <g fill="#fff" textAnchor="middle" fontSize="17" fontWeight="700"><text x="320" y="156">1</text><text x="320" y="26">2</text></g>
    <g fill="var(--ink)" fontSize="17" fontWeight="600"><text x="300" y="93" textAnchor="end">{words.floor}</text><text x="300" y="61" textAnchor="end">{words.ceiling}</text><text x="52" y="104">{words.turn}</text></g>
  </svg>
);

function Ready({ words, name, opening, trouble, onCamera, onDrawn }: { words: LayWords; name: string; opening: boolean; trouble: Trouble | null; onCamera: () => void; onDrawn: () => void }) {
  return (
    <>
      <h2>{words.ready}</h2>
      <HowTo words={words.how} />
      <p>{words.readyMore}</p>
      <ol>
        {words.order.map((line, i) => <li key={line} className={i === 2 ? "rest" : undefined}>{line}</li>)}
      </ol>
      {trouble && <p className="notice" role="alert">{words.troubles[trouble]}</p>}
      <button type="button" className={trouble ? "pick" : "pick main"} disabled={opening} onClick={onCamera}>{opening ? words.cameraOpening : trouble ? words.cameraAgain : words.camera}</button>
      <button type="button" className={trouble ? "pick main" : "text-button"} onClick={onDrawn}>{words.noCamera(name)}</button>
      <p className="note">{words.privacy}</p>
    </>
  );
}

/** 겨눌 곳을 하나씩 알려 주고, 다 재면 몇 평인지와 같은 돈의 다른 동네 방을 말한다. */
function Measured({ words, room, money, at, mine, laid, ready, high, typed, onHigh, onTap, onAgain, onLay, onSend, onUse }: {
  words: LayWords; room: Laid; money: Money; at: number; mine: MyRoom | null; laid: boolean; ready: boolean; high: number; typed: string; onHigh: (high: string) => void;
  onTap: () => void; onAgain: () => void; onLay: () => void; onSend: () => void; onUse: (area: number) => void;
}) {
  const again = (say: string, main = false) => <button type="button" className={main ? "pick main" : "pick"} onClick={onAgain}>{say}</button>;
  if (!mine) {
    const [say, more] = words.steps[at] ?? words.missed;
    return (
      <>
        <p className="lay-say" role="status">{say}</p>
        <p>{more}</p>
        {at < words.steps.length ? <button type="button" className="pick main" disabled={!ready} onClick={onTap}>{at === 0 ? words.markFloor : words.markCeiling}</button> : again(words.restart, true)}
      </>
    );
  }
  const floor = Math.round(mine.depth * mine.width), taller = tallerCeiling(mine.held, high);
  const [say, more] = laid ? words.laid(room, floor) : words.result(mine, floor, room, money);
  if (laid) return (
    <>
      <p className="lay-say" role="status">{say}</p>
      <p>{more}</p>
      <button type="button" className="pick main" onClick={() => onUse(floor)}>{words.use}</button>
      <div className="lay-row">{again(words.again)}<button type="button" className="pick" onClick={onSend}>{words.send}</button></div>
    </>
  );
  return (
    <>
      <p className="lay-say" role="status">{say}</p>
      <p>{more}</p>
      {taller && <>
        <p>{words.tall(high)}</p>
        <button type="button" className="pick main" onClick={() => onHigh(String(taller))}>{words.recount(taller)}</button>
      </>}
      <button type="button" className={taller ? "pick" : "pick main"} onClick={onLay}>{words.lay(room.name)}</button>
      <details className="fold" onToggle={(e) => { if (e.currentTarget.open) e.currentTarget.scrollIntoView(); }}>
        <summary>{words.highFold(high)}</summary>
        <div className="field">
          <label htmlFor="lay-high">{words.high(high)}</label>
          <input id="lay-high" type="number" inputMode="decimal" min={1.8} max={5} step={0.1} value={typed} onChange={(e) => onHigh(e.target.value)} />
        </div>
        {words.highNotes.map((line) => <p key={line} className="note">{line}</p>)}
        <div className="lay-row">{again(words.restart)}</div>
      </details>
    </>
  );
}

/** 카메라 없이 그린 방에 서 있을 때의 말 */
function Stood({ words, room, other, byHand }: { words: LayWords; room: Laid; other: Laid | undefined; byHand: boolean }) {
  const [say, more] = words.stood(room, other, byHand);
  return (
    <>
      <p className="lay-say" role="status">{say}</p>
      <p>{more}</p>
      {byHand && !byTouch() && words.qr}
    </>
  );
}
