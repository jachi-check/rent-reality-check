import { stage } from "./room3d.mjs";
import { BINS, REACH, chances, dim, lensOf, linesIn, linesOf, openings, outline, plan } from "./outline.mjs";

const $ = (id) => document.getElementById(id), at = (name) => { document.body.dataset.at = name; }, RAD = Math.PI / 180, SECTORS = 18, LONG = 392;
const MODEL = window.MODEL_URL ?? "https://huggingface.co/ColorKeyLab/depth-anything-v2-small-room-structure/resolve/main/onnx/model_quantized.onnx";
const ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";

// 첫 화면의 방. 네모가 아닌 방도 된다는 것을 글 대신 보여 준다
const L = [[-1.4, -1.5], [2.6, -1.5], [2.6, 0.4], [1.2, 0.4], [1.2, 2.4], [-1.4, 2.4]];
stage($("demo"), { spin: true }).build({ corners: L, openings: [{ name: "창", a: [-1, 2.38], b: [0.6, 2.38] }, { name: "문", a: [2.58, -1.2], b: [2.58, -0.35] }], person: [0.75, -0.55], bed: [-0.8, 1.35, 0] });

/** 모델은 화면이 멈추지 않게 따로 돌린다. */
const code = `import * as ort from "${ORT}ort.wasm.bundle.min.mjs"; ort.env.wasm.wasmPaths = "${ORT}"; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1; ort.env.logLevel = "error";
let s; const M = [.485, .456, .406], D = [.229, .224, .225];
onmessage = async ({ data }) => { try {
  if (data.url) { const store = await caches?.open("room-model").catch(() => null), kept = await store?.match(data.url); const res = kept ?? await fetch(data.url); if (!res.ok) throw new Error("모델을 받지 못했어요 " + res.status);
    const total = +res.headers.get("content-length") || 31237376, parts = []; let n = 0; for (const rd = res.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; postMessage({ got: Math.min(1, n / total) }); }
    const all = new Blob(parts); if (!kept) store?.put(data.url, new Response(all)).catch(() => {}); s = await ort.InferenceSession.create(await all.arrayBuffer(), { executionProviders: ["wasm"] }); return postMessage({ ready: true }); }
  const { id, px, w, h } = data, x = new Float32Array(3 * w * h), t = performance.now(); for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) x[c * w * h + i] = (px[i * 4 + c] / 255 - M[c]) / D[c];
  const o = await s.run({ pixel_values: new ort.Tensor("float32", x, [1, 3, h, w]) }), l = o.structure_logits; postMessage({ id, logits: Float32Array.from(l.data), gh: l.dims[2], gw: l.dims[3], ms: performance.now() - t });
} catch (e) { postMessage({ error: String(e?.message ?? e) }); } };`;
let worker, ready = false, got = 0;
function wake() { if (worker) return; worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })), { type: "module" }); worker.onmessage = ({ data }) => { if (data.got !== undefined) got = data.got; if (data.ready) { ready = true; feed(); } if (data.error) fail(data.error); if (data.id !== undefined) read(data); }; worker.onerror = (e) => fail(e.message || "이 브라우저에서는 AI 모델을 돌리지 못해요."); worker.postMessage({ url: MODEL }); }

/** deviceorientation의 각도를 휴대폰의 오른쪽, 위, 앞으로 바꾼다(본 앱의 lib/lay.ts와 같다). */
function rotation(alpha, beta, gamma) { const [sa, sb, sg] = [alpha, beta, gamma].map((d) => Math.sin(d * RAD)), [ca, cb, cg] = [alpha, beta, gamma].map((d) => Math.cos(d * RAD));
  return { right: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], up: [-sa * cb, ca * cb, sb], ahead: [-ca * sg - sa * sb * cg, ca * sb * cg - sa * sg, -cb * cg] }; }

let pose = null, trail = [], first = null, shots = [], frames = [], busy = false, stream = null, loop = 0, tooLong = 0, spent = [], lens = 0.62, live = null, past = [], ending = 0;
const turned = () => { const a = pose.yaw - first; return ((a % 360) + 360) % 360; };
addEventListener("deviceorientation", ({ alpha, beta, gamma }) => { if (beta === null) return; const axes = rotation(alpha ?? 0, beta, gamma), yaw = Math.atan2(axes.ahead[0], axes.ahead[1]) / RAD, pitch = Math.asin(Math.max(-1, Math.min(1, axes.ahead[2]))) / RAD, t = performance.now(); pose = { axes, yaw, pitch, told: [alpha, beta, gamma], t }; past = [...past.filter((q) => t - q.t < 400), pose]; trail = [...trail.filter((q) => t - q.t < 260), { t, yaw }]; });
const speed = () => { if (trail.length < 2) return 0; const a = trail[0], b = trail.at(-1); return Math.abs(((b.yaw - a.yaw + 540) % 360) - 180) / Math.max(0.03, (b.t - a.t) / 1000); };

function fail(why) { stop(); $("trouble").textContent = why; $("go").disabled = false; $("go").textContent = "방 찍기"; at("start"); }
const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; cancelAnimationFrame(loop); };

$("go").onclick = async () => {
  $("trouble").textContent = ""; $("go").disabled = true; $("go").textContent = "카메라를 켜고 있어요";
  try {
    const ask = window.DeviceOrientationEvent?.requestPermission; if (ask && (await DeviceOrientationEvent.requestPermission()) !== "granted") return fail("움직임 센서를 허용해야 도는 방향을 알 수 있어요.");
    wake(); stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1440 }, height: { ideal: 1080 } } });
  } catch (e) { return fail(e.name === "NotAllowedError" ? "카메라를 허용하지 않아서 찍을 수 없어요. 브라우저 설정에서 허용해 주세요." : "카메라를 켜지 못했어요. 카카오톡 안이라면 크롬이나 삼성 인터넷으로 열어 주세요."); }
  $("video").srcObject = stream; await $("video").play().catch(() => {}); shots = []; frames = []; spent = []; ending = 0; floorFrom = 0; first = null; live = null; at("live"); await new Promise((r) => setTimeout(r, 700));
  if (!pose) return fail("이 기기는 움직임 센서를 알려 주지 않아서 찍을 수 없어요. 휴대폰으로 열어 주세요."); watch();
};
$("quit").onclick = () => { stop(); $("go").disabled = false; $("go").textContent = "방 찍기"; at("start"); };

/** 화면은 센서보다 조금 늦게 온다(ms). */
const LATE = window.LATE ?? 80;
/** 한쪽을 다 봤는지. 천장 선이 안 보인 쪽(weak)은 휴대폰을 들고 한 번 더 찍는다. */
const state = (sector) => { const s = shots.filter((q) => q.sector === sector); return !s.length ? "없음" : s.some((q) => !q.weak) || s.length > 1 ? "됨" : "다시"; };
const turnTo = (sector) => ((sector * (360 / SECTORS) - turned() + 540) % 360) - 180; let floorFrom = 0, aim = -1;
/** 도는 동안 20도마다 한 장씩 고른다. 흔들리거나 너무 기울면 기다린다. */
function watch() {
  loop = requestAnimationFrame(watch); const v = $("video"); if (!v.videoWidth || !pose) return;
  if (first === null) first = pose.yaw; const sector = Math.floor(((turned() + 10) % 360) / (360 / SECTORS)), fast = speed(), tip = pose.pitch, here = state(sector), all = Array.from({ length: SECTORS }, (_, i) => state(i)); let say = "그대로 천천히 도세요";
  // 한 장이 양옆 26도(넓은 렌즈는 38도)까지 보므로, 못 본 쪽이 하나(넓으면 둘)씩 떨어져 있으면 이웃 사진으로 충분하다. 다 돌면 문을 천장부터 바닥까지 한 사진에 담아서 벽까지의 거리를 잰다
  const left = all.flatMap((q, i) => (q === "됨" ? [] : [i])), round = ending > 0 || shots.length > 9 && left.length < 6 && left.every((i) => !left.includes((i + 1) % SECTORS) || lens < 0.58 && !left.includes((i + 2) % SECTORS)), up = here === "다시"; tooLong = fast > 55 ? tooLong + 1 : 0;
  floorFrom = round ? floorFrom || performance.now() : 0; const down = shots.filter((q) => q.sector === "문").length, over = ending > 0 || round && (live?.room?.door || down > 5 || performance.now() - floorFrom > 12000);
  // 한번 가리킨 쪽은 찍힐 때까지 바꾸지 않는다
  if (left.length > 5) aim = -1; else if (!left.includes(aim)) aim = left.reduce((a, i) => (a < 0 || Math.abs(turnTo(i)) < Math.abs(turnTo(a)) ? i : a), -1); const gap = aim < 0 ? 0 : turnTo(aim);
  if (over) say = "다 봤어요, 멈춰도 돼요"; else if (round) say = "문을 천장부터 바닥까지 비춰 주세요"; else if (tooLong > 6) say = "조금만 천천히 도세요"; else if (up) say = tip < 12 ? "조금 위로 들어 주세요" : "좋아요, 그대로 도세요"; else if (tip > 38) say = "조금 아래로 숙여 주세요"; else if (tip < -16) say = "조금 세워 주세요"; else if (!shots.length) say = "제자리에서 천천히 도세요"; else if (Math.abs(gap) > 14) say = gap > 0 ? "오른쪽을 더 비춰 주세요" : "왼쪽을 더 비춰 주세요";
  $("say").textContent = say;
  if (!over && fast < 50 && (up ? tip >= 12 && tip <= 40 : here === "없음" && tip >= -16 && tip <= 40)) take(sector); if (round && !over && fast < 20 && tip > -24 && tip < 12 && performance.now() - (shots.at(-1)?.t ?? 0) > 1000) take("문"); paint(over, round);
  if (over && !ending) ending = 1; if (ending === 1 && frames.length === shots.length) { ending = 2; setTimeout(finish, 500); }
}
function take(sector) {
  const v = $("video"), W0 = v.videoWidth, H0 = v.videoHeight, k = LONG / Math.max(W0, H0), w = Math.floor(Math.min(W0, H0 * 0.75) * k / 14) * 14, h = LONG, cw = w / k, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true }), then = performance.now() - LATE, p = past.reduce((a, b) => (Math.abs(b.t - then) < Math.abs(a.t - then) ? b : a));
  g.drawImage(v, (W0 - cw) / 2, 0, cw, H0, 0, 0, w, h); shots.push({ sector, w, h, axes: p.axes, told: p.told, t: Math.round(p.t), px: g.getImageData(0, 0, w, h).data, canvas: c }); navigator.vibrate?.(12); feed();
}
function feed() { if (!ready || busy) return; const id = shots.findIndex((s) => !s.sent); if (id < 0) return; busy = true; const s = shots[id]; s.sent = true; worker.postMessage({ id, px: s.px, w: s.w, h: s.h }); }
function read({ id, logits, gw, gh, ms }) {
  busy = false; const s = shots[id]; if (!s) return; spent.push(Math.round(ms)); frames.push({ p: chances(logits, gw, gh), gw, gh, w: s.w, h: s.h, axes: s.axes, f: lens * LONG, pic: dim(s.px, s.w, s.h), extra: s.sector === "문" }); s.px = null;
  // 화각은 사진이 여섯 장, 열두 장 모였을 때 전체에서 찾고, 그 사이에는 언저리만 본다
  if (frames.length > 5 && frames.length % 3 === 0) { lens = window.LENS ?? lensOf(frames, frames.length % 6 ? lens : undefined).lens; frames.forEach((f) => { f.f = lens * LONG; }); }
  s.weak = linesIn(frames.at(-1)).filter((l) => l.kind === "ceil").length < gw * 0.28; const lines = linesOf(frames), n = frames.length, room = n > 7 ? outline(lines, 2.3, live?.room && ![12, 18].includes(n) ? live.room.shape : undefined) : null; if (room) room.openings = openings(frames, room); live = { lines, room }; feed();
}

/** AI가 찾은 선을 지금 카메라 화면의 제자리에 점으로 찍고, 아래에는 평면도를 키운다. */
function paint(over, round) {
  document.querySelector(".tray").style.visibility = round && !over ? "hidden" : ""; // 문을 바닥까지 볼 수 있게 치운다
  const c = $("marks"), g = c.getContext("2d"), d = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight, v = $("video"); if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  const f = lens * Math.max(v.videoWidth, v.videoHeight) * Math.max(w / v.videoWidth, h / v.videoHeight), { right, up, ahead } = pose.axes, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (live?.room) wire(g, w, h, f, live); else for (const { kind, turn, reach, sure } of live?.lines ?? []) { const q = [Math.sin(turn), Math.cos(turn), (kind === "ceil" ? 1 : -1) / reach], z = dot(ahead, q); if (z <= 0.05) continue; const x = w / 2 + f * dot(right, q) / z, y = h / 2 - f * dot(up, q) / z; if (x < -9 || x > w + 9 || y < -9 || y > h + 9) continue; g.globalAlpha = Math.min(1, sure); g.fillStyle = kind === "ceil" ? "#ffd21f" : "#4ade80"; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); } g.globalAlpha = 1;
  // 도는 동안의 숫자는 고리와 같은 것(둘러본 쪽)을 센다. 다 돌면 남은 사진을 읽은 만큼을 센다
  const n = frames.length, seen = round ? 1 : Array.from({ length: SECTORS }, (_, i) => state(i) === "됨").filter(Boolean).length / SECTORS, [phase, part] = !ready ? ["AI 받는 중", got] : over ? ["평면도 그리는 중", n / shots.length] : ["둘러본 곳", seen];
  $("phase").textContent = phase; $("count").textContent = `${Math.round(part * 100)}%`; $("what").textContent = !ready ? "먼저 돌아도 괜찮아요" : live?.room ? `찾은 벽 ${live.room.walls.length}개` : "벽 찾는 중"; $("what").className = ready && live?.room ? "key" : ""; map();
}
/** 찾은 방의 모서리를 지금 카메라 화면의 제자리에 그린다. 천장이 한 단 낮은 벽은 그 높이에 그린다. */
function wire(g, w, h, f, { room }) {
  const { right, up, ahead } = pose.axes, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], co = Math.cos(room.tilt), si = Math.sin(room.tilt), flat = Math.hypot(ahead[0], ahead[1]) || 1, { held } = room, eye = [REACH * ahead[0] / flat, REACH * ahead[1] / flat, held];
  const put = ([x, y, z]) => { const q = [x * co + y * si - eye[0], y * co - x * si - eye[1], z - eye[2]], d = dot(ahead, q); return d < 0.12 ? null : [w / 2 + f * dot(right, q) / d, h / 2 - f * dot(up, q) / d]; };
  const line = (a, b, wide) => { for (const [color, more] of [["rgb(17 24 39 / .55)", 3], ["#ffd21f", 0]]) { g.beginPath(); let on = false; for (let i = 0; i <= 24; i++) { const q = put(a.map((v, k) => v + (b[k] - v) * i / 24)); if (q) g[on ? "lineTo" : "moveTo"](q[0], q[1]); on = !!q; } g.lineWidth = wide + more; g.strokeStyle = color; g.stroke(); } };
  g.lineCap = "round"; g.lineJoin = "round"; const P = room.corners, top = (a, b) => { const wall = room.walls.find(({ n, at }) => [a, b].every((p) => Math.abs(p[0] * n[0] + p[1] * n[1] - at) < 1e-6)); return held + (2.3 - held) / (wall?.k ?? 1); };
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], z = top(a, b), before = top(P[(i + P.length - 1) % P.length], a); line([...a, 0], [...a, Math.max(z, before)], 3); line([...a, z], [...b, z], 5); line([...a, 0], [...b, 0], 3); });
  P.forEach((a, i) => { const b = P[(i + 1) % P.length], len = Math.hypot(a[0] - b[0], a[1] - b[1]), z = top(a, b); if (len < 0.7) return; const on = Array.from({ length: 41 }, (_, j) => put([a[0] + (b[0] - a[0]) * j / 40, a[1] + (b[1] - a[1]) * j / 40, z])).filter((q) => q && q[0] > 60 && q[0] < w - 60 && q[1] > 104 && q[1] < h - 250); if (on.length < 3 || Math.hypot(on[0][0] - on.at(-1)[0], on[0][1] - on.at(-1)[1]) < 130) return;
    const [x, y] = on[on.length >> 1], text = `벽 ${len.toFixed(1)}m`; g.font = "800 16px Pretendard Variable, Pretendard, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; const half = g.measureText(text).width / 2 + 12; g.fillStyle = "#ffd21f"; g.beginPath(); g.roundRect(x - half, y - 17, half * 2, 34, 17); g.fill(); g.fillStyle = "#111827"; g.fillText(text, x, y + 1); });
  g.font = "700 15px Pretendard Variable, Pretendard, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  for (const { name, from, to } of room.openings ?? []) { const t = (from + to) / 2 + room.tilt, q = [Math.sin(t), Math.cos(t), 0], d = dot(ahead, q); if (d < 0.2) continue; const x = w / 2 + f * dot(right, q) / d, y = h / 2 - f * dot(up, q) / d; if (x < 20 || x > w - 20) continue; g.fillStyle = "#111827"; g.beginPath(); g.roundRect(x - 21, y - 16, 42, 32, 16); g.fill(); g.fillStyle = "#fff"; g.fillText(name, x, y + 1); }
}
function map() {
  const c = $("map"), g = c.getContext("2d"), S = c.width, m = S / 9.5, X = (x) => S / 2 + x * m, Y = (y) => S / 2 - y * m, turn0 = first * RAD, spin = (x, y) => [x * Math.cos(turn0) - y * Math.sin(turn0), x * Math.sin(turn0) + y * Math.cos(turn0)]; g.clearRect(0, 0, S, S);
  for (let i = 0; i < SECTORS; i++) { const a = (i * 20 - 90) * RAD; g.beginPath(); g.lineWidth = 14; g.strokeStyle = state(i) === "됨" ? "#111827" : "#cfd6df"; g.arc(S / 2, S / 2, S / 2 - 16, a - 8 * RAD, a + 8 * RAD); g.stroke(); }
  if (live?.room) { const { corners, tilt } = live.room, co = Math.cos(tilt), si = Math.sin(tilt); g.beginPath(); corners.forEach(([x, y], i) => { const [u, v] = spin(x * co + y * si, y * co - x * si); g[i ? "lineTo" : "moveTo"](X(u), Y(v)); }); g.closePath(); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 12; g.lineJoin = "round"; g.strokeStyle = "#111827"; g.stroke(); }
  const now = turned() * RAD; g.fillStyle = "#2f6df6"; g.beginPath(); g.moveTo(S / 2, S / 2); g.arc(S / 2, S / 2, 92, now - Math.PI / 2 - 0.45, now - Math.PI / 2 + 0.45); g.closePath(); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(S / 2, S / 2, 17, 0, 7); g.fill();
}

const data = await (await fetch(new URL("./data.json", import.meta.url))).json(), k = data.rents.indexOf(35), PY = 3.3058;
let view3, result, picked = null, base, kind;
function finish() {
  stop(); lens = window.LENS ?? lensOf(frames).lens; frames.forEach((f) => { f.f = lens * LONG; }); base = kind = undefined; at("done"); view3 ??= stage($("room")); view3.tick.length = 0; view3.tick.push(tags); picked = data.places.find((p) => p.name === "봉천동")?.name; show();
}
function show() {
  const high = +$("high").value, { room, held, by } = plan(frames, high, base, kind); base ??= room?.shape; $("other").hidden = !room; $("other").textContent = room?.corners.length > 4 ? "모양이 달라요? 네모난 방으로 보기" : "모양이 달라요? 꺾인 방으로 보기"; $("highout").textContent = `${high.toFixed(2).replace(/0$/, "")}m`; result = room; $("done").classList.toggle("none", !room); $("save").textContent = room ? "기록 저장" : "왜 안 됐는지 볼 수 있게 기록 저장";
  if (!room) { $("size").textContent = "벽을 충분히 찾지 못했어요"; $("shape").textContent = "천장과 벽이 만나는 선이 화면 위쪽에 보이게 휴대폰을 세워 들고, 불을 켠 채 한 바퀴 다시 돌아 주세요."; $("facts").textContent = `찍은 장수 ${shots.length}, 화각값 ${lens.toFixed(3)}`; return; }
  const put = (t, w) => { const d = w.at / (Math.sin(t) * w.n[0] + Math.cos(t) * w.n[1]); return [d * Math.sin(t), d * Math.cos(t)]; }, xs = room.corners.map((c) => c[0]), ys = room.corners.map((c) => c[1]);
  const long = `${(Math.max(...xs) - Math.min(...xs)).toFixed(1)}m × ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)}m`, holes = room.openings.flatMap(({ name, from, to }) => { const i = Math.floor(((((from + to) / 2 + room.tilt) / (Math.PI * 2)) % 1 + 1) % 1 * BINS), w = room.walls.find((q) => q.bins.includes(i)); if (!w) return []; const [a, b] = [put(from, w), put(to, w)], ok = Math.hypot(a[0] - b[0], a[1] - b[1]); return ok > 0.3 && ok < 4 ? [{ name, a, b }] : []; });
  Object.assign(room, view3.build({ corners: room.corners, high, openings: holes, person: null, least: 5, label: `${(room.area / PY).toFixed(1)}평` })); room.high = high;
  $("size").textContent = `약 ${(room.area / PY).toFixed(1)}평`; const n = (name) => holes.filter((h) => h.name === name).length;
  $("shape").textContent = `${room.area.toFixed(1)}㎡, ${room.shape.g1 ? `${long}, 비스듬한 벽이 있는 방` : room.corners.length > 4 ? `${long}에서 한쪽이 꺾인 방` : long}${n("창") ? `, 창 ${n("창")}` : ""}${n("문") ? `, 문 ${n("문")}` : ""}${room.known < 0.6 ? ". 벽이 잘 안 보인 곳이 많아 크게 틀릴 수 있어요" : room.door ? "" : ". 문을 위아래로 다 못 봐서 크게 틀릴 수 있어요"}`;
  $("facts").textContent = `든 높이 ${held.toFixed(2)}m(${by}곳), 화각값 ${lens.toFixed(3)}, 벽에서 벗어난 정도 ${(room.off * 100).toFixed(0)}%, 맞은 점 ${(room.known * 100).toFixed(0)}%, 낮은 천장 ${room.walls.map((q) => q.k.toFixed(2)).join("/")}, 한 장 ${Math.round(spent.reduce((a, b) => a + b, 0) / spent.length)}ms, 찍은 장수 ${shots.length}`; near();
}
function near() {
  $("near").replaceChildren(...data.places.filter((p) => p.by[k]).map((p) => { const b = document.createElement("button"); b.textContent = `${p.name} ${p.by[k].pyeong}평`; b.setAttribute("aria-pressed", String(p.name === picked)); b.onclick = () => { picked = p.name === picked ? null : p.name; near(); }; return b; }));
  const p = data.places.find((q) => q.name === picked), d = p && result.area / PY - p.by[k].pyeong; result.there = view3.over(p?.by[k].area, result.corners, result.area); $("versus").classList.toggle("marked", Math.abs(d) >= 0.15); $("versus").textContent = p ? (Math.abs(d) < 0.15 ? `${p.name} 방과 크기가 같아요` : `${p.name}으로 가면 ${Math.abs(d).toFixed(1)}평 ${d > 0 ? "좁아져요" : "넓어져요"}`) : "";
}
/** 길이는 보이는 벽이면 윗선, 앞쪽이라 숨은 벽이면 바닥 선의 바깥쪽에 적는다. 안으로 꺾인 벽은 다른 벽 위에 떠 보여서 적지 않는다. 서로 겹치면 짧은 벽의 길이를 뺀다. 내 방의 이름은 바닥에 적혀 있다. */
function tags() {
  if (!result) return; const H = result.high, left = (list) => list.map((q) => [q, view3.toScreen(q)]);
  const outer = ([x, y], [u, v]) => { const off = result.corners.map(([p, q]) => (p - x) * (v - y) - (q - y) * (u - x)); return Math.max(...off) < 0.01 || Math.min(...off) > -0.01; };
  const mid = [0, 1].map((i) => result.corners.reduce((s, p) => s + p[i], 0) / result.corners.length);
  const list = result.sides.flatMap(({ mesh, from: [x, y], to: [u, v], len }) => { if (len < 0.7 || !outer([x, y], [u, v])) return []; const z = mesh.visible ? H : 0, [p, q, m, c] = [[x, y, z], [u, v, z], [(x + u) / 2, (y + v) / 2, z], [...mid, z]].map(view3.toScreen), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let nx = (q[1] - p[1]) / l, ny = (p[0] - q[0]) / l; if (nx * (m[0] - c[0]) + ny * (m[1] - c[1]) < 0) { nx = -nx; ny = -ny; } return [[`${len.toFixed(1)}m`, [m[0] + nx * 32, m[1] + ny * 20], "", len]]; }).sort((a, b) => b[3] - a[3]).reduce((kept, q) => (kept.some((k) => Math.abs(k[1][0] - q[1][0]) < 58 && Math.abs(k[1][1] - q[1][1]) < 34) ? kept : [...kept, q]), []);
  if (picked) { const top = left(result.there.map(([x, y]) => [x, y, 0])).sort((a, b) => b[1][1] - a[1][1])[0][1]; list.push([`${picked} 방 ${data.places.find((q) => q.name === picked).by[k].pyeong}평`, [top[0], top[1] + 34], "there"]); }
  const box = $("tags"), W = box.clientWidth; while (box.children.length < list.length) box.append(document.createElement("span")); while (box.children.length > list.length) box.lastChild.remove(); list.forEach(([t, [x, y], cls], i) => { const s = box.children[i]; s.textContent = t; s.className = cls; const half = s.offsetWidth / 2 + 6; s.style.left = `${Math.max(half, Math.min(W - half, x))}px`; s.style.top = `${Math.max(20, y)}px`; });
}
$("other").onclick = () => { kind = result.corners.length > 4 ? "네모" : "꺾임"; base = undefined; show(); };
$("high").oninput = () => frames.length && show();
// 카카오톡 안에서는 기록 파일이 저장되지 않아서 휴대폰의 기본 브라우저로 연다
if (/KAKAOTALK/i.test(navigator.userAgent)) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}`;
$("again").onclick = () => { $("go").disabled = false; $("go").click(); };
$("save").onclick = async () => {
  const body = JSON.stringify({ at: new Date().toISOString(), ua: navigator.userAgent, video: [$("video").videoWidth, $("video").videoHeight], lens, high: +$("high").value, area: result?.area, spent, shots: shots.map((s) => ({ sector: s.sector, w: s.w, h: s.h, told: s.told, t: s.t, jpg: s.canvas.toDataURL("image/jpeg", 0.85) })) }), file = new File([body], "room-scan.txt", { type: "text/plain" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {}); Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name }).click();
};
