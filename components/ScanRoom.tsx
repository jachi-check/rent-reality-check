"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fonts } from "../lib/card.ts";
import type { Check } from "../lib/scan/checks.ts";
import { facingOf } from "../lib/scan/compass.ts";
import { type Axes, CEILING } from "../lib/scan/pose.ts";
import { chancesOf, edgesIn, type Edge, type Frame } from "../lib/scan/frame.ts";
import { type Guide, guideFor, SECTORS, type Shot as Taken } from "../lib/scan/guide.ts";
import { type KeptRoom, layOver, seenRooms } from "../lib/scan/kept.ts";
import { dimmed, isAskew, lensFrom, USUAL_LENS } from "../lib/scan/lens.ts";
import { type Backed, backedBy, drawFound, drawMap } from "../lib/scan/live-draw.ts";
import { type Choice, holesOf, type Plan, planFrom, type Shape } from "../lib/scan/outline.ts";
import { openReader, type Reader } from "../lib/scan/reader.ts";
import { openCamera, openSample, type Source, type Trouble } from "../lib/scan/source.ts";
import { saveEvent } from "../lib/ics.ts";
import { likeRoom, smallFirst } from "../lib/model-room.ts";
import { NEXT_WORDS, type NextWords } from "../lib/questions.ts";
import { type Money, readShared, type Shared, sizeOf, type SizeRow } from "../lib/size.ts";
import type { Place } from "../lib/types.ts";
import { contractsFor } from "../lib/verdict.ts";
import { SCAN_WORDS, type ScanWords } from "../lib/words.ts";
import { CheckList } from "./CheckList.tsx";
import { CopyMessage } from "./CopyMessage.tsx";
import { KeepRoom, KeptRooms, type Scanned } from "./KeptRooms.tsx";
import { PlanModel } from "./PlanModel.tsx";
import { useBook } from "./useBook.ts";
import { useKept } from "./useKept.ts";

/** 찍지 못했을 때 다시 해 볼 수 있는지 */
const RETRY: Record<Trouble, boolean> = { denied: true, noCamera: true, tiltDenied: true, download: true, sample: true, noTilt: false, run: false };

/** 찍은 방. base는 천장 높이를 바꿔도 같은 모양 근처에서 다시 찾게 하는 처음 모양이고, north는 방의 y 쪽이 진짜 북쪽에서 돌아간 도(모르면 null)다. */
type Result = { frames: Frame[]; plan: Plan; base: Shape; high: number; north: number | null };
type Step =
  | { at: "start" }
  /** 카메라와 센서를 써도 되는지 묻는 동안 */
  | { at: "opening" }
  | { at: "live"; source: Source }
  | { at: "done"; result: Result }
  /** 다 돌았지만 벽을 못 찾았을 때 */
  | { at: "lost" }
  | { at: "unable"; trouble: Trouble };

const RAD = Math.PI / 180;
/** AI에 넣는 사진의 긴 쪽(px). 14의 배수여야 한다. */
const LONG = 392;

type Pose = { axes: Axes; /** 북쪽에서 오른쪽으로 돈 각도와 위로 든 각도(도) */ yaw: number; pitch: number; time: number };
type Shot = Taken & { axes: Axes; photo: ImageData };
/** 화면에 적는 말 */
type Talk = { say: string; doing: string; part: number; found: string; isFound: boolean; /** 문을 바닥까지 봐야 해서 아래쪽 상자를 치울 때인지 */ isClear: boolean };
const QUIET: Talk = { say: "", doing: "", part: 0, found: "", isFound: false, isClear: false };

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
/** 지금 화면을 AI에 넣을 크기로 줄여 찍는다. 옆으로 긴 화면은 가운데의 3:4만 쓴다. */
function photograph(video: HTMLVideoElement): ImageData {
  const { videoWidth: wide, videoHeight: tall } = video, scale = LONG / tall, width = Math.floor((Math.min(wide, tall * 0.75) * scale) / 14) * 14, crop = width / scale;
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
function Live({ words, checks, source, note, reader, part, onDone, onTrouble, onQuit }: { words: ScanWords; checks: Check[]; source: Source; /** 진짜 방이 아닐 때 화면에 적어 둘 말 */ note: string | null; reader: Reader; /** 모델을 받은 비율. 다 준비되면 null이다. */ part: { current: number | null }; onDone: (frames: Frame[]) => void; onTrouble: (trouble: Trouble) => void; onQuit: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), marks = useRef<HTMLCanvasElement>(null), map = useRef<HTMLCanvasElement>(null), tag = useRef<HTMLParagraphElement>(null);
  const [talk, setTalk] = useState(QUIET);

  useEffect(() => {
    const box = dialog.current!, view = video.current!, over = marks.current!, small = map.current!, face = fonts().title;
    let gone = false, loop = 0, lock: WakeLockSentinel | null = null;
    /** 조금 전까지 휴대폰이 향한 쪽 */
    let poses: Pose[] = [];
    let first: number | null = null, aim: number | null = null, doorSince: number | null = null, hurry = 0, guide: Guide | null = null;
    let lens = USUAL_LENS, edges: Edge[] = [], plan: Plan | null = null, backed: Backed = [], north: number | null = null, next = 0;
    const shots: Shot[] = [], frames: Frame[] = [];

    const feel = (axes: Axes) => {
      const time = performance.now();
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
        // 문을 보려고 더 찍은 사진은 휴대폰을 든 높이가 달라서 견주지 않는다
        if (plan) backed = backedBy(plan, frames.flatMap((f) => (f.extra ? [] : edgesIn(f))));
        north = source.north();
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
          const then = now - source.late, { axes } = poses.reduce((a, b) => (Math.abs(b.time - then) < Math.abs(a.time - then) ? b : a));
          shots.push({ at: guide.take, time: now, weak: false, axes, photo: photograph(view) });
          navigator.vibrate?.(12);
        }
      }
      source.keepPace(view, { isLoading: part.current !== null, unread: shots.length - next, round: guide.round, over: guide.over });

      const { clientWidth: width, clientHeight: height } = over;
      drawFound(board(over), { axes: pose.axes, focal: lens * view.videoHeight * Math.max(width / view.videoWidth, height / view.videoHeight), width, height, top: tag.current ? tag.current.getBoundingClientRect().bottom + 25 : 104, bottom: height - (guide.round && !guide.over ? 40 : 250) }, edges, plan, backed, face, words, checks, (wall) => (north === null ? null : words.checks.sun(facingOf(plan!, wall, north), new Date().getMonth() + 1)));
      drawMap(board(small), small.clientWidth, { seen: guide.round ? guide.seen.map(() => true) : guide.seen, plan, first, turned });
      // 도는 동안의 숫자는 고리와 같은 것(둘러본 쪽)을 세고, 다 돌면 남은 사진을 읽은 만큼을 센다
      const [doing, share] = part.current !== null ? [words.loading, part.current] : guide.over ? [words.drawing, frames.length / shots.length] : [words.seen, guide.round ? 1 : guide.seen.filter(Boolean).length / SECTORS];
      const said: Talk = { say: words.guide[note && part.current !== null ? "start" : guide.say], doing, part: Math.round(share * 100), found: part.current !== null ? words.early : plan ? words.walls(plan.walls.length) : words.looking, isFound: part.current === null && plan !== null, isClear: guide.round && !guide.over };
      setTalk((old) => ((Object.keys(said) as (keyof Talk)[]).every((k) => old[k] === said[k]) ? old : said));
    };

    // 화면이 꺼지면 카메라도 멈춘다. 다른 앱에 다녀오면 풀려서 다시 켠다
    const awake = async () => { if (document.visibilityState === "visible") lock = await navigator.wakeLock?.request("screen").catch(() => null) ?? null; if (gone) void lock?.release(); };

    box.showModal();
    const leave = source.start(view, feel, onTrouble);
    document.addEventListener("visibilitychange", awake);
    void awake();
    read().catch((why: unknown) => {
      if (gone) return;
      console.error(why);
      onTrouble(why === "download" ? "download" : "run");
    });
    watch();
    return () => {
      gone = true;
      cancelAnimationFrame(loop);
      leave();
      document.removeEventListener("visibilitychange", awake);
      void lock?.release();
      box.close();
    };
  }, [source]);

  return (
    <dialog ref={dialog} className="scan-live" aria-label={words.live} onCancel={(e) => { e.preventDefault(); onQuit(); }}>
      <video ref={video} playsInline muted autoPlay />
      <canvas ref={marks} aria-hidden="true" />
      <button type="button" className="scan-quit" aria-label={words.stop} onClick={onQuit}>×</button>
      <div className="scan-says">
        <p className="scan-say" role="status">{talk.say}</p>
        {note && <p ref={tag} className="scan-note">{note}</p>}
      </div>
      <div className="scan-tray" hidden={talk.isClear}>
        <canvas ref={map} aria-hidden="true" />
        <p><span>{talk.doing}</span><b>{talk.part}%</b><span className={talk.isFound ? "found" : undefined}>{talk.found}</span></p>
      </div>
    </dialog>
  );
}

/** 처음 화면의 방. 네모가 아닌 방도 된다는 것을 글 대신 보여 준다. */
const SAMPLE = {
  corners: [[-1.4, 2.4], [1.2, 2.4], [1.2, 0.4], [2.6, 0.4], [2.6, -1.5], [-1.4, -1.5]] as [number, number][], high: CEILING,
  holes: [{ name: "창", wall: 0, from: 0.5, to: 2.1 }, { name: "문", wall: 3, from: 0.5, to: 1.35 }] as ReturnType<typeof holesOf>,
};

/** 예시 방의 결과에 겹쳐 볼 방. 카메라가 없는 사람도 겹쳐 볼 수 있게 정해 둔 것이고, 기기에 남기지 않는다. */
const KEPT_SAMPLE: KeptRoom = { id: "sample", as: 1, day: "2026-12-31", corners: [[-1.6, 2.55], [1.6, 2.55], [1.6, -2.55], [-1.6, -2.55]], holes: [], high: CEILING, area: 16.3, doubt: false, facing: null, checked: [], deposit: null, rent: null };

/** next가 없으면 결과 아래에 다음에 할 일을 두지 않는다. */
type Words = ScanWords & { next?: NextWords };
const WORDS: Words = { ...SCAN_WORDS, next: NEXT_WORDS };

/** 휴대폰을 들고 한 바퀴 돌면 방의 평면도가 나오는 화면. 잰 방은 신고된 계약의 방 크기와 견준다. */
export function ScanRoom({ words: mine = WORDS, checks, answers, money, dongs, first, places, source: asked }: { words?: Words; /** 방에서 확인할 것과, 그것을 센 AI 답의 수 */ checks: Check[]; answers: number; money: Money; /** 견줄 동네를 money로 잰 것 */ dongs: SizeRow[]; /** 먼저 겹쳐 볼 동네 */ first: string; places: { name: string; place: Place }[]; /** 견줄 동네를 어디서 골랐는지와 AI 답의 출처 */ source?: React.ReactNode }) {
  const [step, setStep] = useState<Step>({ at: "start" });
  /** 내 방이 아니라 컴퓨터로 그린 예시 방을 찍는지 */
  const [isSample, setIsSample] = useState(false);
  const words: Words = isSample ? { ...mine, ...mine.example } : mine;
  const [picked, setPicked] = useState<string | null>(first);
  /** 월세 화면에서 주소의 # 뒤에 들고 온 동네와 돈 */
  const [came, setCame] = useState<Shared | null>(null);
  const { file, load } = useBook();
  const source = step.at === "live" ? step.source : null;
  const reader = useRef<Reader | null>(null), part = useRef<number | null>(0), title = useRef<HTMLHeadingElement>(null), gone = useRef(false);

  useEffect(() => {
    const shared = readShared(location.hash), here = places.find((p) => words.linkName(p.name) === shared?.here)?.name;
    if (shared && here) {
      setCame({ ...shared, here });
      setPicked(here);
      void load();
    }
    // 카카오톡 안에서는 카메라와 센서가 막힐 때가 있어서 휴대폰의 기본 브라우저로 연다
    if (/KAKAOTALK/i.test(navigator.userAgent)) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;
    gone.current = false;
    return () => { gone.current = true; forget(); };
  }, []);
  useEffect(() => () => source?.close(), [source]);
  // 찍는 화면이 닫히면 누른 단추가 없어지므로 결과의 제목으로 옮겨 준다
  useEffect(() => {
    if (step.at !== "done" && step.at !== "lost" && step.at !== "unable") return;
    title.current!.focus();
    scrollTo(0, 0);
  }, [step.at]);

  const from = came ?? { ...money, here: first, there: "-" }, quit = came ? words.link(came) : words.start;
  // 들고 온 동네를 맨 앞에 세우고 들고 온 돈으로 다시 잰다. 계약 파일은 찍는 동안 받는다
  const rows = useMemo((): SizeRow[] | null => {
    if (!came) return dongs;
    if (file.state !== "ready") return null;
    return [...new Set([came.here, ...dongs.map((d) => d.name)])].map((name) => ({ name, ...sizeOf(contractsFor(file.book, places.find((p) => p.name === name)!.place), came) }));
  }, [came, file, dongs, places]);
  const at = rows?.find((d) => d.name === picked);

  const forget = () => { reader.current?.close(); reader.current = null; };
  function fail(trouble: Trouble) {
    if (trouble === "download" || trouble === "run") forget();
    setStep({ at: "unable", trouble });
  }
  async function open(sample: boolean) {
    const opening = sample ? openSample() : openCamera();
    setIsSample(sample);
    setStep({ at: "opening" });
    // 카메라를 허용하는 사이에 모델을 받기 시작한다. 한번 받으면 다시 찍을 때도 그대로 쓴다
    if (!reader.current) {
      part.current = 0;
      reader.current = openReader((got) => { part.current = got; });
      reader.current.ready.then(() => { part.current = null; }, () => {});
    }
    const opened = await opening;
    if (typeof opened === "string") return gone.current ? undefined : fail(opened);
    if (gone.current) return opened.close();
    setStep({ at: "live", source: opened });
  }
  /** 찍은 사진에서 방을 다시 찾는다. */
  function find(frames: Frame[], high: number, by: { near?: Shape; as?: Choice }, north: number | null) {
    const plan = planFrom(frames, high, by);
    setStep(plan ? { at: "done", result: { frames, plan, base: by.near ?? plan.shape, high, north } } : { at: "lost" });
  }

  if (step.at === "live") return <Live words={words} checks={checks} source={step.source} note={isSample ? words.drawn : null} reader={reader.current!} part={part} onDone={(frames) => find(frames, CEILING, {}, step.source.north())} onTrouble={fail} onQuit={() => setStep({ at: "start" })} />;

  if (step.at === "done") return (
    <Measured words={words} checks={checks} answers={answers} isComparing={came !== null} result={step.result} home={{ ...from, here: picked ?? from.here }} back={isSample ? (came ? quit : words.rents) : null} dongs={rows?.filter((d) => d.room) ?? []} picked={at?.room ? at : null} title={title} source={asked}
      ask={rows ? (at ? words.wider(at, null) : words.pick) : file.state === "error" ? words.failed : file.state === "slow" ? words.slow : words.waiting} onReload={!rows && file.state === "error" ? load : null} onPick={setPicked} onAgain={() => open(isSample)}
      onHigh={(high) => find(step.result.frames, high, { near: step.result.base }, step.result.north)} onShape={(as) => find(step.result.frames, step.result.high, { as }, step.result.north)} />
  );

  if (step.at === "lost" || step.at === "unable") {
    const trouble = step.at === "unable" ? step.trouble : null;
    // 카메라나 센서가 막혔으면 눌러도 또 막히므로 넓이를 직접 넣는 쪽을 앞에 둔다
    const canRetake = !trouble || trouble === "download" || trouble === "sample", typeIn = <a className={canRetake ? undefined : "pick main"} href={`${words.home}#mine`}>{words.typeIn}</a>;
    return (
      <section className="first scan">
        <div className="in">
          <div className="first-say">
            <h1 ref={title} tabIndex={-1}>{!trouble ? words.lost[0] : RETRY[trouble] ? words.notYet : words.never}</h1>
            <p>{words.keep(trouble ? words.troubles[trouble] : words.lost[1]!)}</p>
          </div>
          <div className="first-act">
            {canRetake ? <button type="button" className="pick main" onClick={() => open(isSample)}>{words.again}</button> : typeIn}
            {canRetake ? <p>{typeIn}</p> : RETRY[trouble] && <p><button type="button" className="text-button" onClick={() => open(isSample)}>{words.again}</button></p>}
            {!canRetake && trouble !== "run" && <p><button type="button" className="text-button" onClick={() => open(true)}>{words.see}</button></p>}
            <p><a href={quit}>{words.quit}</a></p>
          </div>
        </div>
      </section>
    );
  }

  return <>
    <section className="first scan start">
      <div className="in">
        <div className="first-say">
          <h1>{words.title[0]}<br />{words.title[1]}</h1>
          <p>{words.keep(words.lead)}</p>
        </div>
        <PlanModel {...SAMPLE} other={null} written="평" metres={words.metres} label={words.sample}>
          <path className="scan-turn" d="M-34 -36A50 50 0 1 1 -50 6" />
          <path className="scan-tip" d="M-50 -20L-66 10L-34 10Z" />
          <circle r={17} /><path d="M-13 -24L0 -42L13 -24Z" />
        </PlanModel>
        <div className="first-act">
          {/* 휴대폰과 컴퓨터에서 다르게 보이는 칸. 어느 기기인지는 서버가 모르므로 CSS가 하나만 남긴다 */}
          <div className="by-phone">
            <button type="button" className="pick main" disabled={step.at === "opening"} onClick={() => open(false)}>{step.at === "opening" ? words.opening : words.open}</button>
            <p>{words.keep(words.privacy)}</p>
          </div>
          <div className="by-desk">
            <button type="button" className="pick main" disabled={step.at === "opening"} onClick={() => open(true)}>{step.at === "opening" ? words.opening : words.see}</button>
            <p>{words.keep(words.seeing)}</p>
            <img src={words.qr.src} width={112} height={112} alt={words.qr.alt} />
            <p>{words.keep(words.qr.say)}</p>
          </div>
          <p><a href={quit}>{words.quit}</a></p>
        </div>
        {asked && <div className="basis">{asked}</div>}
      </div>
    </section>
    <KeptRooms words={words} />
  </>;
}

/** 다 찍은 뒤에 그 방에서 확인할 것을 보거나 동네 방과 견주는 화면 */
function Measured({ words, checks, answers, isComparing, result: { frames, plan, high, north }, home, back, dongs, picked, ask, title, source, onReload, onPick, onHigh, onShape, onAgain }: {
  words: Words; checks: Check[]; answers: number; /** 월세 화면에서 견주려고 왔는지 */ isComparing: boolean; result: Result; /** 들고 돌아갈 동네와 돈 */ home: Shared; /** 예시 방이면 넓이를 들고 가지 않고 돌아갈 주소 */ back: string | null; /** 모두 크기를 잰 곳이다. */ dongs: SizeRow[]; picked: SizeRow | null; /** 겹친 동네가 없을 때 하는 말 */ ask: string; title: React.Ref<HTMLHeadingElement>; source?: React.ReactNode;
  /** 계약 파일을 못 받았을 때만 있다 */ onReload: (() => void) | null; onPick: (name: string | null) => void; onHigh: (high: number) => void; onShape: (as: Choice) => void; onAgain: () => void;
}) {
  // 월세 화면에 들고 가는 넓이와 같은 숫자로 평수를 적는다
  const { corners, known, shape } = plan, area = Math.round(plan.area * 10) / 10, holes = useMemo(() => holesOf(plan), [plan]);
  const wide = (axis: 0 | 1) => { const list = corners.map((p) => p[axis]); return words.metres(Math.max(...list) - Math.min(...list)); };
  const kind = shape.awayA ? words.slanted : shape.deepA ? words.nook : corners.length > 4 ? words.bent : "", as: Choice = corners.length > 4 ? "네모" : "꺾임";
  const parts = (["창", "문"] as const).flatMap((name) => { const n = holes.filter((h) => h.name === name).length; return n ? [words.holes(name, n)] : []; });
  const size = words.size(area), tall = high.toFixed(2).replace(/0$/, ""), summary = [words.exact(area), `${wide(0)}\u00a0×\u00a0${wide(1)}`, ...(kind ? [kind] : []), ...parts].join(", ");
  const askew = useMemo(() => isAskew(frames), [frames]), doubt = known < 0.6 ? words.unseen : askew ? words.askew : plan.door ? "" : words.noDoor;
  const [tab, setTab] = useState<"check" | "compare">(isComparing ? "compare" : "check"), [checked, setChecked] = useState<string[]>([]), [turned, setTurned] = useState<number | null>(null);
  // 창이 여럿이면 가장 넓은 창으로 본다
  const pane = holes.filter(({ name }) => name === "창").reduce<(typeof holes)[number] | null>((a, b) => (a && a.to - a.from >= b.to - b.from ? a : b), null), felt = pane && north !== null ? facingOf(plan, pane.wall, north) : null, facing = turned ?? felt;
  /** 이 방을 남긴 것의 id와, 겹쳐 본 남겨 둔 방의 id */
  const [kept, setKept] = useState<string | null>(null), [laidId, setLaid] = useState<string | null>(null), { rooms } = useKept();
  const scanned = useMemo((): Scanned => ({ corners, holes, high, area, doubt: doubt !== "", facing, checked }), [plan, high, facing, checked]);
  const keptRooms = (back === null ? rooms.filter(({ id }) => id !== kept) : [KEPT_SAMPLE]).map((room) => ({ ...room, name: back === null ? words.keptName(room.as) : words.keptExample, size: words.size(room.area) }));
  // 남겨 둔 방을 누르면 동네 방 대신 겹친다. 다시 누르면 보던 동네 방으로 돌아온다
  const isCompare = tab === "compare", laid = isCompare ? keptRooms.find(({ id }) => id === laidId) : undefined, dong = laid || !isCompare ? null : picked;
  const me = { name: words.mine, area, size }, over = laid ?? (dong && { name: words.name(dong.name), area: dong.room!.area, size: words.size(dong.room!.area) });
  const [floor, tag] = smallFirst(over ? [me, over] : [me]), lines = useMemo(() => (laid ? layOver(corners, laid.corners) : dong && likeRoom(corners, dong.room!.area / area)), [corners, area, laid?.id, dong]);
  return (
    <section className="first scan">
      <div className="in">
        <div className="first-say">
          <h1 ref={title} tabIndex={-1}>{words.about(size)}</h1>
          <p>{words.keep(summary)}{doubt && <b className="scan-doubt">{doubt}</b>}</p>
        </div>
        <PlanModel corners={corners} high={high} holes={holes} name={floor!.name} written={floor!.size} letters={words.letters} metres={words.metres} other={lines && tag ? { corners: lines, small: tag === me, label: `${tag.name}${words.pause(tag.name)}${tag.size}` } : null}
          label={laid ? words.laidPicture(words.mine, corners.length, size, laid) : words.picture(corners.length, size, dong && { name: dong.name, size: words.size(dong.room!.area) })} />
        <div className="tabs" role="group" aria-label={words.tabs.label}>
          {(["check", "compare"] as const).map((key) => <button key={key} type="button" aria-pressed={key === tab} onClick={() => setTab(key)}>{words.tabs[key]}</button>)}
        </div>
        {!isCompare && <CheckList words={words} checks={checks} checked={checked} facing={facing} isFelt={turned === null && back === null} answers={answers} onCheck={setChecked} onFacing={setTurned} />}
        {isCompare && <p className="line" role="status">{laid ? words.laid({ name: words.mine, area, deposit: null, rent: null, ...rooms.find(({ id }) => id === kept) }, laid).map((said) => <span key={said}>{words.keep(said)}</span>) : words.keep(dong ? words.wider(dong, area) : ask)}</p>}
        {isCompare && onReload && !laid && <button type="button" className="pick" onClick={onReload}>{words.reload}</button>}
        {back === null && <KeepRoom words={words} scanned={scanned} id={kept} onKeep={setKept} />}
        {isCompare && <div className="suggested">
          <div className="dongs" role="group" aria-label={words.places}>
            {keptRooms.length > 0 && <span>{keptRooms.map(({ id, name }) => <button key={id} type="button" aria-pressed={id === laid?.id} onClick={() => setLaid(id === laid?.id ? null : id)}>{name}</button>)}</span>}
            {dongs.map(({ name }) => <button key={name} type="button" aria-pressed={name === dong?.name} onClick={() => { setLaid(null); onPick(name === dong?.name ? null : name); }}>{words.name(name)}</button>)}
          </div>
          {source && <div className="basis">{source}</div>}
        </div>}
        <div className="pay">
          <label htmlFor="scan-high">{`${words.ceiling} `}<output htmlFor="scan-high">{words.high(tall)}</output></label>
          <input id="scan-high" type="range" autoComplete="off" min={2.1} max={3} step={0.05} value={high} aria-valuetext={words.high(high.toFixed(2))} onChange={(e) => onHigh(Number(e.target.value))} />
          <button type="button" className="text-button" onClick={() => onShape(as)}>{words.shapes[as]}</button>
        </div>
        <div className="basis">
          <p>{words.keep(words.rough(tall))}{back === null && <> <a href={`${words.home}#mine`}>{words.typeIn}</a></>}</p>
          {laid && <p>{words.keep(words.laidRough(laid.doubt ? laid.name : undefined))}</p>}
          {dong && <p>{words.keep(words.basis(home, dong))}</p>}
        </div>
        <div className="first-act">
          <a className="pick main" href={back ?? words.link({ ...home, mine: { area, doubt: doubt !== "" } })}>{words.compare}</a>
          <button type="button" className="text-button" onClick={onAgain}>{words.again}</button>
        </div>
        {words.next && <NextSteps words={words.next} seen={seenRooms(rooms).find(({ id }) => id === kept) ?? null} />}
      </div>
    </section>
  );
}

/** 방을 찍은 다음에 할 일. 본 방으로 남긴 방이 있으면 보낼 글이 그 방 이야기가 된다. */
function NextSteps({ words, seen }: { words: NextWords; seen: KeptRoom | null }) {
  const [day, setDay] = useState(""), message = words.message(seen);
  return (
    <div className="after">
      <h2>{words.title}</h2>
      <div>
        {/* 글이 바뀌면 복사했다는 말을 지운다 */}
        <CopyMessage key={message} words={words} message={message} />
        <label htmlFor="next-visit">{words.visit}</label>
        <div className="visit">
          <input id="next-visit" type="date" max="9999-12-31" value={day} onChange={(e) => setDay(e.target.value)} />
          <button type="button" className="pick" disabled={!day} onClick={() => saveEvent({ id: `visit-${day}`, day, title: words.event, description: words.note(`${location.origin}/`) })}>{words.add}</button>
        </div>
      </div>
    </div>
  );
}
