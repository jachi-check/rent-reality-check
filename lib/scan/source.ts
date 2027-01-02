import type { ScanWords } from "../words.ts";
import { openCompass } from "./compass.ts";
import { type Axes, rotation } from "./pose.ts";

export type Trouble = keyof ScanWords["troubles"];
/** 찍기가 얼마나 나아갔는지. unread는 찍고 아직 읽지 못한 사진의 수다. */
export type Pace = { isLoading: boolean; unread: number; round: boolean; over: boolean };
/** 찍는 화면에 영상과 자세를 넣어 주는 곳. 휴대폰의 카메라와 센서이거나, 컴퓨터로 그린 예시 방이다. */
export type Source = {
  /** 영상이 자세보다 이만큼 늦게 온다(ms). */
  late: number;
  /** 영상을 띄우고, 자세가 바뀔 때마다 알린다. 그만 알리게 하는 함수를 돌려준다. */
  start: (view: HTMLVideoElement, onPose: (axes: Axes) => void, onTrouble: (trouble: Trouble) => void) => () => void;
  /** 화면을 그릴 때마다 부른다. */
  keepPace: (view: HTMLVideoElement, pace: Pace) => void;
  /** 찍기가 끝났을 때 부른다. 자세의 땅에서 y 쪽이 진짜 북쪽에서 시계 방향으로 몇 도 돌아가 있는지이고, 나침반이 없거나 흔들렸으면 null이다. */
  north: () => number | null;
  close: () => void;
};

/** 아이폰의 나침반 값(도). 다른 기기에는 없다. */
type Heading = { webkitCompassHeading?: number | null; webkitCompassAccuracy?: number | null };

const askTilt = async () => {
  // 아이폰은 단추를 누른 바로 그때 물어야 센서를 쓰게 해 준다. 묻지 않는 기기는 그냥 된다
  const Tilt = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  return !Tilt?.requestPermission || (await Tilt.requestPermission().catch(() => "denied")) === "granted";
};
export async function openCamera(): Promise<Source | Trouble> {
  if (!(await askTilt())) return "tiltDenied";
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1440 }, height: { ideal: 1080 } } });
  } catch (e) {
    return (e as Error).name === "NotAllowedError" ? "denied" : "noCamera";
  }
  let compass = openCompass();
  return {
    late: 80,
    start(view, onPose, onTrouble) {
      // 센서를 다시 켜면 자세의 땅도 새로 정해진다
      compass = openCompass();
      let felt: Axes | null = null;
      const feel = ({ alpha, beta, gamma, webkitCompassHeading: heading, webkitCompassAccuracy: accuracy }: DeviceOrientationEvent & Heading) => {
        if (beta === null || gamma === null) return;
        felt = rotation(alpha ?? 0, beta, gamma);
        onPose(felt);
        if (typeof heading === "number" && typeof accuracy === "number") compass.addHeading(felt, heading, accuracy);
      };
      // 안드로이드는 나침반까지 쓴 자세를 따로 알려 준다
      const point = ({ absolute, alpha, beta, gamma }: DeviceOrientationEvent) => {
        if (felt && absolute && alpha !== null && beta !== null && gamma !== null) compass.addPose(felt, rotation(alpha, beta, gamma));
      };
      view.srcObject = stream;
      void view.play().catch(() => {});
      addEventListener("deviceorientation", feel);
      addEventListener("deviceorientationabsolute", point);
      // 전화가 오거나 다른 앱이 카메라를 가져가면 화면이 멈춘 채 센서만 돈다
      stream.getVideoTracks()[0]!.onended = () => onTrouble("noCamera");
      const quiet = setTimeout(() => { if (!felt) onTrouble("noTilt"); }, 1500);
      return () => { clearTimeout(quiet); removeEventListener("deviceorientation", feel); removeEventListener("deviceorientationabsolute", point); };
    },
    keepPace: () => {},
    north: () => compass.north(),
    close: () => stream.getTracks().forEach((track) => track.stop()),
  };
}

/** 예시 방(sample-room.json). turns는 영상의 프레임마다 휴대폰이 알려 줄 alpha, beta, gamma다. */
export type Path = {
  fps: number;
  /** 문을 천장부터 바닥까지 비추고 서 있는 동안(초). 영상은 한 바퀴를 돌고 여기를 지나 처음 자세로 돌아온다. */
  hold: [from: number, to: number];
  /** 그린 방의 넓이(㎡) */
  area: number;
  /** 방의 y 쪽(창이 난 쪽)이 진짜 북쪽에서 시계 방향으로 돌아가 있는 각도(도) */
  north: number;
  turns: [alpha: number, beta: number, gamma: number][];
};
/** 예시 방을 비추는 사람이 지금 할 일. AI가 밀리면 기다리고, 한 바퀴를 다 봤으면 문 앞에서 멈춘다. 컴퓨터가 잠깐 멈춘 사이에 문을 지나쳤으면 돌아간다. 다 못 봤으면 영상이 되풀이돼서 못 본 쪽이 다시 나온다. */
export function moveOf({ isLoading, unread, round, over }: Pace, time: number, [from, to]: Path["hold"]): "turn" | "wait" | "back" {
  if (isLoading || over) return "wait";
  if (round) return time < from ? "turn" : time > to ? "back" : "wait";
  return unread < 3 ? "turn" : "wait";
}

export async function openSample(): Promise<Source | Trouble> {
  const path = await fetch("/sample-room.json").then((res) => (res.ok ? (res.json() as Promise<Path>) : null)).catch(() => null);
  if (!path) return "sample";
  const { fps, hold, north, turns } = path;
  return {
    late: 0,
    start(view, onPose, onTrouble) {
      let gone = false;
      const tell = (time: number) => { if (!gone) onPose(rotation(...turns[Math.round(time * fps) % turns.length]!)); };
      // 화면에 뜬 프레임의 시각을 알려 주는 브라우저에서는 그 시각으로, 아니면 재생 시각으로 자세를 고른다
      const each = () => {
        if (gone) return;
        if (view.requestVideoFrameCallback) view.requestVideoFrameCallback((_, { mediaTime }) => { tell(mediaTime); each(); });
        else requestAnimationFrame(() => { if (view.readyState > 1) tell(view.currentTime - 0.5 / fps); each(); });
      };
      view.loop = true;
      view.onerror = () => { if (!gone) onTrouble("sample"); };
      each();
      view.src = "/sample-room.mp4";
      // 절전 중인 휴대폰처럼 영상을 못 틀게 하면 화면이 멈춘 채로 있지 않게 알린다
      view.play().catch((e: Error) => { if (!gone && e.name === "NotAllowedError") onTrouble("sample"); });
      return () => { gone = true; };
    },
    keepPace(view, pace) {
      const move = moveOf(pace, view.currentTime, hold);
      if (move === "back") view.currentTime = hold[0];
      if (move === "turn" && view.paused) void view.play().catch(() => {});
      if (move !== "turn" && !view.paused) view.pause();
    },
    north: () => north,
    close: () => {},
  };
}
