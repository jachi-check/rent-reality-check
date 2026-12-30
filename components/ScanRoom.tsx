"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fonts } from "../lib/card.ts";
import { type Axes, CEILING, rotation } from "../lib/lay.ts";
import { chancesOf, edgesIn, type Edge, type Frame } from "../lib/scan/frame.ts";
import { type Guide, guideFor, SECTORS, type Shot as Taken } from "../lib/scan/guide.ts";
import { dimmed, lensFrom, USUAL_LENS } from "../lib/scan/lens.ts";
import { drawFound, drawMap } from "../lib/scan/live-draw.ts";
import { type Choice, holesOf, type Plan, planFrom, type Shape } from "../lib/scan/outline.ts";
import { openReader, type Reader } from "../lib/scan/reader.ts";
import type { Money, SizeRow } from "../lib/size.ts";
import { basisLine, keep, metres, pyeong, ROOM_WORDS, shortName, widerLine } from "../lib/words.ts";
import { PlanModel } from "./PlanModel.tsx";

/** 찍지 못한 까닭. again이면 다시 해 볼 수 있다. */
const TROUBLES = {
  denied: { again: true, why: "카메라를 허용하지 않아서 찍을 수 없어요. 브라우저 설정에서 허용해 주세요." },
  noCamera: { again: true, why: "카메라를 켜지 못했어요. 카카오톡 안이라면 크롬이나 삼성 인터넷으로 열어 주세요." },
  tiltDenied: { again: true, why: "움직임 센서를 허용해야 도는 방향을 알 수 있어요. 브라우저를 완전히 닫았다가 열어서 허용해 주세요." },
  download: { again: true, why: "AI 모델을 받지 못했어요. 인터넷 연결을 확인하고 다시 찍어 주세요." },
  noTilt: { again: false, why: "이 기기는 움직임 센서를 알려 주지 않아서 찍을 수 없어요. 휴대폰으로 열어 주세요." },
  run: { again: false, why: "이 브라우저에서는 AI 모델을 돌리지 못해요. 크롬이나 사파리 새 버전으로 열어 주세요." },
} satisfies Record<string, { again: boolean; why: string }>;
type Trouble = keyof typeof TROUBLES;

/** 찍은 방. base는 천장 높이를 바꿔도 같은 모양 근처에서 다시 찾게 하는 처음 모양이다. */
type Result = { frames: Frame[]; plan: Plan; base: Shape; high: number };
type Step =
  | { at: "start" }
  /** 카메라와 센서를 써도 되는지 묻는 동안 */
  | { at: "opening" }
  | { at: "live"; stream: MediaStream }
  | { at: "done"; result: Result }
  /** 다 돌았지만 벽을 못 찾았을 때 */
  | { at: "lost" }
  | { at: "unable"; trouble: Trouble };

const RAD = Math.PI / 180;
/** AI에 넣는 사진의 긴 쪽(px). 14의 배수여야 한다. */
const LONG = 392;
/** 카메라 화면은 센서보다 이만큼 늦게 온다(ms). */
const LATE = 80;

const stop = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());
const askTilt = async () => {
  // 아이폰은 단추를 누른 바로 그때 물어야 센서를 쓰게 해 준다. 묻지 않는 기기는 그냥 된다
  const Tilt = window.DeviceOrientationEvent as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | undefined;
  return !Tilt?.requestPermission || (await Tilt.requestPermission().catch(() => "denied")) === "granted";
};
async function openCamera(): Promise<MediaStream | Trouble> {
  if (!(await askTilt())) return "tiltDenied";
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1440 }, height: { ideal: 1080 } } });
  } catch (e) {
    return (e as Error).name === "NotAllowedError" ? "denied" : "noCamera";
  }
}

type Pose = { axes: Axes; /** 북쪽에서 오른쪽으로 돈 각도와 위로 든 각도(도) */ yaw: number; pitch: number; time: number };
type Shot = Taken & { axes: Axes; photo: ImageData };
/** 화면에 적는 말 */
type Talk = { say: string; doing: string; part: number; found: string; isFound: boolean; /** 문을 바닥까지 봐야 해서 아래쪽 상자를 치울 때인지 */ isClear: boolean };
const QUIET: Talk = { say: "", doing: "", part: 0, found: "", isFound: false, isClear: false };

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** 지금 화면을 AI에 넣을 크기로 줄여 찍는다. 옆으로 긴 화면은 가운데의 3:4만 쓴다. */
function photograph(video: HTMLVideoElement): ImageData {
  const { videoWidth: wide, videoHeight: tall } = video, scale = LONG / Math.max(wide, tall), width = Math.floor((Math.min(wide, tall * 0.75) * scale) / 14) * 14, crop = width / scale;
  const g = Object.assign(document.createElement("canvas"), { width, height: LONG }).getContext("2d", { willReadFrequently: true })!;
  g.drawImage(video, (wide - crop) / 2, 0, crop, tall, 0, 0, width, LONG);
  return g.getImageData(0, 0, width, LONG);
}
/** 캔버스를 보이는 크기에 맞추고, 1이 CSS의 1px이 되게 한다. */
function board(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const sharp = Math.min(2, devicePixelRatio), width = Math.round(canvas.clientWidth * sharp), height = Math.round(canvas.clientHeight * sharp), g = canvas.getContext("2d")!;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  g.setTransform(sharp, 0, 0, sharp, 0, 0);
  return g;
}

/** 카메라를 들고 한 바퀴 도는 동안의 화면. 다 돌면 사진을 읽은 결과를 건넨다. 카메라 화면은 기기 밖으로 나가지 않는다. */
function Live({ stream, reader, part, onDone, onTrouble, onQuit }: { stream: MediaStream; reader: Reader; /** 모델을 받은 비율. 다 준비되면 null이다. */ part: { current: number | null }; onDone: (frames: Frame[]) => void; onTrouble: (trouble: Trouble) => void; onQuit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), marks = useRef<HTMLCanvasElement>(null), map = useRef<HTMLCanvasElement>(null);
  const [talk, setTalk] = useState(QUIET);

  useEffect(() => {
    const box = dialog.current!, view = video.current!, over = marks.current!, small = map.current!, face = fonts().title;
    let gone = false, loop = 0, lock: WakeLockSentinel | null = null;
    /** 조금 전까지 휴대폰이 향한 쪽 */
    let poses: Pose[] = [];
    let first: number | null = null, aim: number | null = null, doorSince: number | null = null, hurry = 0, guide: Guide | null = null;
    let lens = USUAL_LENS, edges: Edge[] = [], plan: Plan | null = null, next = 0;
    const shots: Shot[] = [], frames: Frame[] = [];

    const feel = ({ alpha, beta, gamma }: DeviceOrientationEvent) => {
      if (beta === null || gamma === null) return;
      const axes = rotation(alpha ?? 0, beta, gamma), time = performance.now();
      poses = [...poses.filter((p) => time - p.time < 400), { axes, yaw: Math.atan2(axes.ahead[0], axes.ahead[1]) / RAD, pitch: Math.asin(Math.max(-1, Math.min(1, axes.ahead[2]))) / RAD, time }];
    };
    /** 초당 몇 도로 도는지 */
    const speed = (now: number) => {
      const near = poses.filter((p) => now - p.time < 260), [a, b] = [near[0], near.at(-1)];
      return !a || a === b ? 0 : Math.abs(((b!.yaw - a.yaw + 540) % 360) - 180) / Math.max(0.03, (b!.time - a.time) / 1000);
    };

    /** 찍은 사진을 하나씩 AI로 읽고, 읽을 때마다 평면도를 다시 맞춘다. */
    async function read() {
      await reader.ready;
      while (!gone) {
        const shot = shots[next];
        if (!shot && guide?.over) break;
        if (!shot) { await wait(30); continue; }
        const { scores, cols, rows } = await reader.read(shot.photo), { width, height } = shot.photo;
        if (gone) return;
        frames.push({ chances: chancesOf(scores, cols, rows), cols, rows, width, height, focal: lens * LONG, axes: shot.axes, dim: dimmed(shot.photo.data, width, height), extra: shot.at === "door" });
        next++;
        // 화각은 사진이 여섯 장 더 모일 때마다 전체에서 찾고, 그 사이에는 언저리만 본다
        if (frames.length > 5 && frames.length % 3 === 0) refocus(lensFrom(frames, frames.length % 6 ? lens : undefined));
        shot.weak = edgesIn(frames.at(-1)!).filter(({ kind }) => kind === "ceiling").length < cols * 0.28;
        edges = frames.flatMap(edgesIn);
        // shortcut: 모양을 처음부터 찾는 열두 번째와 열여덟 번째에는 이 PC에서도 화면이 0.5초쯤 멈춘다, 휴대폰에서 거슬리면 planFrom도 워커로 옮긴다
        plan = frames.length < 8 ? null : planFrom(frames, CEILING, { near: plan && ![12, 18].includes(frames.length) ? plan.shape : undefined });
      }
      // 다 봤다는 말을 읽을 틈을 준다
      await wait(500);
      if (gone) return;
      refocus(lensFrom(frames));
      onDone(frames);
    }
    const refocus = (found: number) => { lens = found; for (const frame of frames) frame.focal = lens * LONG; };

    const watch = () => {
      loop = requestAnimationFrame(watch);
      const pose = poses.at(-1), now = performance.now();
      if (!view.videoWidth || !pose) return;
      first ??= pose.yaw;
      const turned = (((pose.yaw - first) % 360) + 360) % 360, fast = speed(now);
      hurry = fast > 55 ? hurry + 1 : 0;
      if (!guide?.over) {
        guide = guideFor({ shots, turned, pitch: pose.pitch, speed: fast, hurried: hurry > 6, lens, door: plan?.door ?? false, aim, doorSince, now, sinceShot: now - (shots.at(-1)?.time ?? -Infinity) });
        ({ aim, doorSince } = guide);
        if (guide.take !== null) {
          const then = now - LATE, { axes } = poses.reduce((a, b) => (Math.abs(b.time - then) < Math.abs(a.time - then) ? b : a));
          shots.push({ at: guide.take, time: now, weak: false, axes, photo: photograph(view) });
          navigator.vibrate?.(12);
        }
      }

      const { clientWidth: width, clientHeight: height } = over;
      drawFound(board(over), { axes: pose.axes, focal: lens * Math.max(view.videoWidth, view.videoHeight) * Math.max(width / view.videoWidth, height / view.videoHeight), width, height }, edges, plan, face);
      drawMap(board(small), small.clientWidth, { seen: guide.round ? guide.seen.map(() => true) : guide.seen, plan, first, turned });
      // 도는 동안의 숫자는 고리와 같은 것(둘러본 쪽)을 세고, 다 돌면 남은 사진을 읽은 만큼을 센다
      const [doing, share] = part.current !== null ? ["AI 받는 중", part.current] : guide.over ? ["평면도 그리는 중", frames.length / shots.length] : ["둘러본 곳", guide.round ? 1 : guide.seen.filter(Boolean).length / SECTORS];
      const said: Talk = { say: guide.say, doing, part: Math.round(share * 100), found: part.current !== null ? "먼저 돌아도 괜찮아요" : plan ? `찾은 벽 ${plan.walls.length}개` : "벽 찾는 중", isFound: part.current === null && plan !== null, isClear: guide.round && !guide.over };
      setTalk((old) => ((Object.keys(said) as (keyof Talk)[]).every((k) => old[k] === said[k]) ? old : said));
    };

    // 화면이 꺼지면 카메라도 멈춘다. 다른 앱에 다녀오면 풀려서 다시 켠다
    const awake = async () => { if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen").catch(() => null) ?? null; if (gone) void lock?.release(); };

    box.showModal();
    view.srcObject = stream;
    void view.play().catch(() => {});
    addEventListener("deviceorientation", feel);
    document.addEventListener("visibilitychange", awake);
    void awake();
    const quiet = setTimeout(() => { if (!poses.length) onTrouble("noTilt"); }, 1500);
    read().catch((why: unknown) => {
      if (gone) return;
      console.error(why);
      onTrouble(why === "download" ? "download" : "run");
    });
    watch();
    return () => {
      gone = true;
      cancelAnimationFrame(loop);
      clearTimeout(quiet);
      removeEventListener("deviceorientation", feel);
      document.removeEventListener("visibilitychange", awake);
      void lock?.release();
      box.close();
    };
  }, [stream]);

  return (
    <dialog ref={dialog} className="scan-live" aria-label="방 찍는 중" onCancel={(e) => { e.preventDefault(); onQuit(); }}>
      <video ref={video} playsInline muted autoPlay />
      <canvas ref={marks} aria-hidden="true" />
      <button type="button" className="scan-quit" aria-label="그만 찍기" onClick={onQuit}>×</button>
      <p className="scan-say" role="status">{talk.say}</p>
      <div className="scan-tray" hidden={talk.isClear}>
        <canvas ref={map} aria-hidden="true" />
        <p><span>{talk.doing}</span><b>{talk.part}%</b><span className={talk.isFound ? "found" : undefined}>{talk.found}</span></p>
      </div>
    </dialog>
  );
}

/** 처음 화면의 방. 네모가 아닌 방도 된다는 것을 글 대신 보여 준다. */
const SAMPLE = {
  corners: [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]] as [number, number][], high: CEILING, area: 12.8,
  holes: [{ name: "창", wall: 0, from: 0.5, to: 2.1 }, { name: "문", wall: 3, from: 0.5, to: 1.35 }] as ReturnType<typeof holesOf>,
};

/** 휴대폰을 들고 한 바퀴 돌면 방의 평면도가 나오는 화면. 잰 방은 신고된 계약의 방 크기와 견준다. */
export function ScanRoom({ money, dongs, first }: { money: Money; /** 견줄 동네. 모두 크기를 잰 곳이다. */ dongs: SizeRow[]; /** 먼저 겹쳐 볼 동네 */ first: string }) {
  const [step, setStep] = useState<Step>({ at: "start" });
  const [picked, setPicked] = useState<string | null>(first);
  const stream = step.at === "live" ? step.stream : null;
  const reader = useRef<Reader | null>(null), part = useRef<number | null>(0), title = useRef<HTMLHeadingElement>(null), gone = useRef(false);

  useEffect(() => {
    // 카카오톡 안에서는 카메라와 센서가 막힐 때가 있어서 휴대폰의 기본 브라우저로 연다
    if (/KAKAOTALK/i.test(navigator.userAgent)) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;
    gone.current = false;
    return () => { gone.current = true; forget(); };
  }, []);
  useEffect(() => {
    if (!stream) return;
    // 전화가 오거나 다른 앱이 카메라를 가져가면 화면이 멈춘 채 센서만 돈다
    stream.getVideoTracks()[0]!.onended = () => fail("noCamera");
    return () => stop(stream);
  }, [stream]);
  // 찍는 화면이 닫히면 누른 단추가 없어지므로 결과의 제목으로 옮겨 준다
  useEffect(() => {
    if (step.at !== "done" && step.at !== "lost" && step.at !== "unable") return;
    title.current!.focus();
    scrollTo(0, 0);
  }, [step.at]);

  const forget = () => { reader.current?.close(); reader.current = null; };
  function fail(trouble: Trouble) {
    if (trouble === "download" || trouble === "run") forget();
    setStep({ at: "unable", trouble });
  }
  async function open() {
    const camera = openCamera();
    setStep({ at: "opening" });
    // 카메라를 허용하는 사이에 모델을 받기 시작한다. 한번 받으면 다시 찍을 때도 그대로 쓴다
    if (!reader.current) {
      part.current = 0;
      reader.current = openReader((got) => { part.current = got; });
      reader.current.ready.then(() => { part.current = null; }, () => {});
    }
    const opened = await camera;
    if (typeof opened === "string") return gone.current ? undefined : fail(opened);
    if (gone.current) return stop(opened);
    setStep({ at: "live", stream: opened });
  }
  /** 찍은 사진에서 방을 다시 찾는다. */
  function find(frames: Frame[], high: number, by: { near?: Shape; as?: Choice }) {
    const plan = planFrom(frames, high, by);
    setStep(plan ? { at: "done", result: { frames, plan, base: by.near ?? plan.shape, high } } : { at: "lost" });
  }

  if (step.at === "live") return <Live stream={step.stream} reader={reader.current!} part={part} onDone={(frames) => find(frames, CEILING, {})} onTrouble={fail} onQuit={() => setStep({ at: "start" })} />;

  if (step.at === "done") return (
    <Measured result={step.result} money={money} dongs={dongs} picked={dongs.find((d) => d.name === picked) ?? null} title={title} onPick={setPicked} onAgain={open}
      onHigh={(high) => find(step.result.frames, high, { near: step.result.base })} onShape={(as) => find(step.result.frames, step.result.high, { as })} />
  );

  if (step.at === "lost" || step.at === "unable") {
    const trouble = step.at === "unable" ? TROUBLES[step.trouble] : null;
    return (
      <section className="first scan">
        <div className="in">
          <div className="first-say">
            <h1 ref={title} tabIndex={-1}>{!trouble ? "벽을 충분히 찾지 못했어요" : trouble.again ? "아직 찍을 수 없어요" : "이 기기에서는 찍을 수 없어요"}</h1>
            <p>{keep(trouble?.why ?? "천장과 벽이 만나는 선이 화면 위쪽에 보이게 휴대폰을 세워 들고, 불을 켠 채 한 바퀴 다시 돌아 주세요.")}</p>
          </div>
          <div className="first-act">
            {(!trouble || trouble.again) && <button type="button" className="pick main" onClick={open}>다시 찍기</button>}
            <p><a href="/#mine">방 넓이를 알면 직접 넣기</a></p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="first scan start">
      <div className="in">
        <div className="first-say">
          <h1>한 바퀴 돌면<br />내 방 평면도</h1>
          <p>{keep("방 가운데 서서 휴대폰을 세워 들고 천천히 도세요. AI가 벽과 천장, 창과 문을 찾아 평면도를 그려요.")}</p>
        </div>
        <PlanModel {...SAMPLE} other={null} written="평" label="한쪽이 꺾인 방 가운데에서 오른쪽으로 한 바퀴 도는 그림">
          <path className="scan-turn" d="M-34 -36A50 50 0 1 1 -50 6" />
          <path className="scan-tip" d="M-50 -20L-66 10L-34 10Z" />
          <circle r={17} /><path d="M-13 -24L0 -42L13 -24Z" />
        </PlanModel>
        <div className="first-act">
          <button type="button" className="pick main" disabled={step.at === "opening"} onClick={open}>{step.at === "opening" ? "카메라를 켜고 있어요" : "방 찍기"}</button>
          <p>{keep("카메라 화면은 휴대폰 안에서만 읽고 밖으로 보내지 않아요. 처음 한 번 AI 모델 35MB를 받으니 와이파이에서 해 주세요.")}</p>
        </div>
      </div>
    </section>
  );
}

/** 다 찍은 뒤의 방과 동네 방을 견주는 화면 */
function Measured({ result: { plan, high }, money, dongs, picked, title, onPick, onHigh, onShape, onAgain }: {
  result: Result; money: Money; dongs: SizeRow[]; picked: SizeRow | null; title: React.Ref<HTMLHeadingElement>;
  onPick: (name: string | null) => void; onHigh: (high: number) => void; onShape: (as: Choice) => void; onAgain: () => void;
}) {
  const { corners, area, known, shape } = plan, holes = useMemo(() => holesOf(plan), [plan]);
  const wide = (axis: 0 | 1) => { const list = corners.map((p) => p[axis]); return metres(Math.max(...list) - Math.min(...list)); };
  const kind = shape.awayA ? "비스듬한 벽이 있는 방" : corners.length > 4 ? "한쪽이 꺾인 방" : "", as: Choice = corners.length > 4 ? "네모" : "꺾임";
  const parts = (["창", "문"] as const).flatMap((name) => { const n = holes.filter((h) => h.name === name).length; return n ? [`${name}\u00a0${n}개`] : []; });
  const size = pyeong(area), summary = [`${area.toFixed(1)}㎡`, `${wide(0)}\u00a0×\u00a0${wide(1)}`, ...(kind ? [kind] : []), ...parts].join(", ");
  const doubt = known < 0.6 ? "벽이 잘 안 보인 곳이 많아서 크게\u00a0틀릴\u00a0수\u00a0있어요." : plan.door ? "" : "문을 위아래로 다 못 봐서 크게\u00a0틀릴\u00a0수\u00a0있어요.";
  return (
    <section className="first scan">
      <div className="in">
        <div className="first-say">
          <h1 ref={title} tabIndex={-1}>약 {size}</h1>
          <p>{keep(summary)}{doubt && <b className="scan-doubt">{doubt}</b>}</p>
        </div>
        <PlanModel corners={corners} high={high} holes={holes} area={area} written={size} other={picked && { label: `${shortName(picked.name)} ${pyeong(picked.room!.area)}`, area: picked.room!.area }}
          label={`위에서 비스듬히 내려다본 내 방. 벽 ${corners.length}개, 약 ${size}${picked ? `, 겹쳐 그은 ${picked.name} 방 ${pyeong(picked.room!.area)}` : ""}`}>
          <text y={-36} fontSize={ROOM_WORDS.letters.name("")} fontWeight={700} letterSpacing={-1.5}>내 방</text>
          <text y={49} fontSize={ROOM_WORDS.letters.size} fontWeight={800} letterSpacing={-4.4}>{size}</text>
        </PlanModel>
        <p className="line" role="status">{keep(picked ? widerLine(picked, { label: "내\u00a0방", area, mine: true }) : "동네를 누르면 그 동네 방과 견줘 줘요")}</p>
        <div className="dongs" role="group" aria-label="겹쳐 볼 동네">
          {dongs.map(({ name }) => <button key={name} type="button" aria-pressed={name === picked?.name} onClick={() => onPick(name === picked?.name ? null : name)}>{shortName(name)}</button>)}
        </div>
        <div className="pay">
          <label htmlFor="scan-high">천장 높이 <output htmlFor="scan-high">{high.toFixed(2).replace(/0$/, "")}m</output></label>
          <input id="scan-high" type="range" autoComplete="off" min={2.1} max={3} step={0.05} value={high} aria-valuetext={`${high.toFixed(2)}m`} onChange={(e) => onHigh(Number(e.target.value))} />
          <button type="button" className="text-button" onClick={() => onShape(as)}>모양이 달라요? {as === "네모" ? "네모난 방으로 보기" : "꺾인 방으로 보기"}</button>
        </div>
        <div className="basis">
          <p>{keep("내 방은 따로 있는 부엌과 화장실은 빼고 잰 넓이예요. 천장이 이 높이라고 보고 어림했으니, 다르면 밀어서 맞춰 주세요.")}</p>
          {picked && <p>{keep(basisLine(money, picked))}</p>}
        </div>
        <div className="first-act"><button type="button" className="pick main" onClick={onAgain}>다시 찍기</button></div>
      </div>
    </section>
  );
}
