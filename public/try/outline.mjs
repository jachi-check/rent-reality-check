// AI가 가른 벽, 바닥, 천장으로 방의 평면도를 낸다. 벽끼리 직각이라고만 보고 벽의 수는 정하지 않아서 ㄱ자 방도 그려진다.
// 땅은 x가 동쪽, y가 북쪽, z가 위(m). 방향(turn)은 북쪽에서 오른쪽으로 돈 라디안. axes는 lib/lay.ts의 rotation()과 같다.
const [OTHER, WALL, FLOOR, CEIL, WINDOW, DOOR] = [0, 1, 2, 3, 4, 5];
export const REACH = 0.4, BINS = 120;
const TAU = Math.PI * 2, wrap = (a) => ((a % TAU) + TAU) % TAU, median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };

/** 조각마다 여섯 가지일 확률 [6][행][열] */
export function chances(logits, gw, gh) {
  const p = new Float32Array(6 * gw * gh);
  for (let i = 0; i < gw * gh; i++) { let top = -Infinity, sum = 0; for (let k = 0; k < 6; k++) top = Math.max(top, logits[k * gw * gh + i]); for (let k = 0; k < 6; k++) sum += p[k * gw * gh + i] = Math.exp(logits[k * gw * gh + i] - top); for (let k = 0; k < 6; k++) p[k * gw * gh + i] /= sum; }
  return p;
}
/** 화면의 점이 땅에서 가리키는 쪽. f는 초점 거리(px) */
export function ray({ right, up, ahead }, x, y, w, h, f) {
  const a = (x - w / 2) / f, b = (h / 2 - y) / f, v = [0, 1, 2].map((i) => right[i] * a + up[i] * b + ahead[i]), flat = Math.hypot(v[0], v[1]);
  return { turn: Math.atan2(v[0], v[1]), slope: v[2] / flat };
}

/** 한 장에서 천장과 벽, 벽과 바닥이 맞닿은 선을 찾는다. 가구가 사이에 끼면 벽 자리를 알 수 없어서 버린다. */
export function linesIn({ p, gw, gh, w, h, axes, f }) {
  const at = (k, r, c) => p[(k * gh + r) * gw + c], side = (r, c) => at(WALL, r, c) + at(WINDOW, r, c) + at(DOOR, r, c), px = w / gw, py = h / gh, front = Math.atan2(axes.ahead[0], axes.ahead[1]), out = [];
  for (let c = 0; c < gw; c++) for (const [kind, k] of [["ceil", CEIL], ["floor", FLOOR]]) {
    const step = kind === "ceil" ? 1 : -1; let best = null;
    for (let r = kind === "ceil" ? 0 : gh - 1; r + step >= 0 && r + step < gh; r += step) {
      const a = at(k, r, c) - side(r, c), b = at(k, r + step, c) - side(r + step, c);
      if (a <= 0 || b > 0) continue;
      const mean = (get, from, dir) => { let s = 0, n = 0; for (let i = 0; i < 3; i++) { const q = from + dir * i; if (q >= 0 && q < gh) { s += get(q); n++; } } return s / n; };
      const sure = Math.min(mean((q) => at(k, q, c), r, -step), mean((q) => side(q, c), r + step, step));
      if (sure > 0.5 && (!best || sure > best.sure)) best = { sure, row: r + step * (a / (a - b)) };
    }
    if (!best) continue;
    const { turn, slope } = ray(axes, (c + 0.5) * px, (best.row + 0.5) * py, w, h, f);
    if (kind === "ceil" ? slope > 0.08 : slope < -0.12) out.push({ kind, turn, reach: 1 / Math.abs(slope), sure: best.sure, front });
  }
  return out;
}

/** 같은 쪽의 바닥 선과 천장 선으로 휴대폰을 든 높이(m)를 낸다. 겹치는 곳이 적으면 눈높이로 어림한다. */
export function heldAt(lines, high) {
  const bins = Array.from({ length: 180 }, () => ({ ceil: [], floor: [] }));
  for (const l of lines) bins[Math.floor(wrap(l.turn) / TAU * 180) % 180][l.kind].push(l.reach);
  const both = bins.filter((b) => b.ceil.length && b.floor.length).map((b) => { const u = median(b.ceil), v = median(b.floor); return (high * u) / (u + v); }).filter((x) => x > 0.9 && x < high - 0.25);
  return { held: both.length >= 3 ? median(both) : Math.min(1.5, high - 0.5), by: both.length };
}

/** 몸 가운데에서 본 방향마다 벽까지의 거리. 휴대폰은 몸보다 REACH만큼 앞에 있다. */
export function profile(lines, high, held) {
  const bins = Array.from({ length: BINS }, () => []);
  for (const { kind, turn, reach, sure, front } of lines) {
    const d = (kind === "ceil" ? high - held : held) * reach; if (d < 0.3 || d > 9) continue;
    const x = REACH * Math.sin(front) + d * Math.sin(turn), y = REACH * Math.cos(front) + d * Math.cos(turn);
    bins[Math.floor(wrap(Math.atan2(x, y)) / TAU * BINS) % BINS].push({ away: Math.hypot(x, y), w: kind === "ceil" ? sure : sure * 0.7 });
  }
  return bins.map((b) => { if (!b.length) return null; const s = b.sort((a, c) => a.away - c.away), half = s.reduce((t, q) => t + q.w, 0) / 2; let t = 0; for (const q of s) if ((t += q.w) >= half) return { away: q.away, n: b.length }; });
}

const CAP = 0.2, SWITCH = 0.55;
/** 방향마다 어느 벽을 보고 있는지 정한다. 벽을 바꿀 때마다 값을 치르게 해서, 튀는 점 때문에 벽이 늘지 않는다. */
function follow(prof, tilt, step) {
  const dirs = prof.map((_, i) => (i + 0.5) / BINS * TAU - tilt), walls = new Map();
  prof.forEach((b, i) => { if (!b) return; for (const [axis, v] of [["x", b.away * Math.sin(dirs[i])], ["y", b.away * Math.cos(dirs[i])]]) if (Math.abs(v) > 0.3) { const q = Math.round(v / step) * step; walls.set(axis + q.toFixed(2), { axis, at: q }); } });
  const list = [...walls.values()]; if (!list.length) return null;
  const miss = (l, i) => { const s = l.axis === "x" ? Math.sin(dirs[i]) : Math.cos(dirs[i]), d = l.at / s; if (!(d > 0) || d > 12) return 1.5; return prof[i] ? Math.min(CAP, Math.abs(Math.log(d / prof[i].away))) : 0; };
  let cost = list.map(() => 0); const from = [];
  for (let n = 0; n < BINS * 2; n++) { const i = n % BINS; let k = 0; cost.forEach((c, j) => { if (c < cost[k]) k = j; }); const jump = cost[k] + SWITCH, back = new Int16Array(list.length);
    cost = cost.map((c, j) => { const stay = c <= jump; back[j] = stay ? j : k; return (stay ? c : jump) + miss(list[j], i); }); from.push(back); }
  let j = cost.indexOf(Math.min(...cost)); const total = Math.min(...cost), path = Array(BINS);
  for (let n = BINS * 2 - 1; n >= 0; n--) { if (n < BINS * 1.5 && n >= BINS * 0.5) path[n % BINS] = list[j]; j = from[n][j]; }
  return { total, path, dirs };
}

/** 벽의 차례와 모서리, 넓이. tilt는 방의 벽이 북쪽에서 돌아간 각도 */
export function outline(prof) {
  if (prof.filter(Boolean).length < BINS * 0.5) return null;
  let best = null; const tryAt = (tilt, step) => { const r = follow(prof, tilt, step); if (r && (!best || r.total < best.total)) best = { ...r, tilt }; };
  for (let d = 0; d < 90; d += 3) tryAt(d * Math.PI / 180, 0.1);
  const around = best.tilt; best = null; for (let d = -2; d <= 2; d += 0.5) tryAt(around + d * Math.PI / 180, 0.05);
  const { path, dirs, tilt } = best, runs = [];
  const start = path.findIndex((l, i) => l !== path[(i + BINS - 1) % BINS]); if (start < 0) return null;
  for (let n = 0; n < BINS; n++) { const i = (start + n) % BINS, last = runs.at(-1); last && last.wall === path[i] ? last.bins.push(i) : runs.push({ wall: path[i], bins: [i] }); }
  // 잰 점의 가운데 값으로 벽 자리를 다듬고, 거의 같은 자리의 이웃한 벽은 하나로 합친다
  const fit = (r) => { const v = r.bins.filter((i) => prof[i]).map((i) => prof[i].away * (r.wall.axis === "x" ? Math.sin(dirs[i]) : Math.cos(dirs[i]))).filter((q) => Math.abs(q - r.wall.at) < 0.35); return v.length ? median(v) : r.wall.at; };
  let walls = runs.map((r) => ({ axis: r.wall.axis, at: fit(r), bins: r.bins, wall: r.wall }));
  for (let i = 0; walls.length > 4 && i < walls.length;) { const a = walls[i], b = walls[(i + 1) % walls.length]; if (a.axis === b.axis && Math.abs(a.at - b.at) < 0.25) { const m = { ...a, bins: [...a.bins, ...b.bins] }; m.at = (a.at * a.bins.length + b.at * b.bins.length) / m.bins.length; walls = walls.filter((q) => q !== b); walls[walls.indexOf(a)] = m; i = 0; } else i++; }
  const corners = [];
  walls.forEach((a, i) => { const b = walls[(i + 1) % walls.length], t = dirs[a.bins.at(-1)] + Math.PI / BINS;
    if (a.axis !== b.axis) corners.push(a.axis === "x" ? [a.at, b.at] : [b.at, a.at]);
    // 같은 쪽 벽이 두 번 이어지면 앞의 벽이 뒤의 벽을 가린 자리다. 가까운 벽이 끝나는 곳에서 꺾는다
    else { const near = Math.abs(a.at) < Math.abs(b.at) ? a : b, along = near.axis === "x" ? near.at * Math.cos(t) / Math.sin(t) : near.at * Math.sin(t) / Math.cos(t); corners.push(...[a, b].map((q) => (q.axis === "x" ? [q.at, along] : [along, q.at]))); } });
  const area = Math.abs(corners.reduce((s, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]; return s + x * v - u * y; }, 0)) / 2;
  const off = prof.flatMap((b, i) => { if (!b) return []; const w = path[i], d = w.at / (w.axis === "x" ? Math.sin(dirs[i]) : Math.cos(dirs[i])); return [Math.abs(d / b.away - 1)]; });
  return { corners, walls, area, tilt, cost: best.total, seen: prof.filter(Boolean).length / BINS, off: median(off) };
}

/** 창과 문이 보인 방향들. 벽 위의 구간으로 묶는다. */
export function openings(frames, { tilt }) {
  const near = { [WINDOW]: Array(BINS).fill(0), [DOOR]: Array(BINS).fill(0) }, seen = Array(BINS).fill(0);
  for (const { p, gw, gh, w, h, axes, f } of frames) for (let c = 0; c < gw; c++) { const i = Math.floor(wrap(ray(axes, (c + 0.5) * w / gw, h / 2, w, h, f).turn) / TAU * BINS) % BINS; seen[i]++; for (const k of [WINDOW, DOOR]) { let n = 0; for (let r = 0; r < gh; r++) if (p[(k * gh + r) * gw + c] > 0.5) n++; if (n >= gh * 0.18) near[k][i]++; } }
  const out = [];
  for (const [k, name] of [[WINDOW, "창"], [DOOR, "문"]]) { const on = near[k].map((n, i) => seen[i] > 0 && n / seen[i] >= 0.5); if (on.every(Boolean)) continue; const s = on.findIndex((v, i) => v && !on[(i + BINS - 1) % BINS]); if (s < 0) continue; let run = null; for (let n = 0; n <= BINS; n++) { const i = (s + n) % BINS; if (n < BINS && on[i]) run = run ? { ...run, n: run.n + 1 } : { i, n: 1 }; else if (run) { if (run.n >= 3) out.push({ name, from: run.i / BINS * TAU - tilt, to: (run.i + run.n) / BINS * TAU - tilt }); run = null; } } }
  return out;
}

/** 긴 쪽의 몇 배가 초점 거리인지. 기기가 알려 주지 않아서, 여러 장에서 본 같은 벽이 가장 곧게 이어지는 값을 찾는다. */
const LENSES = Array.from({ length: 13 }, (_, i) => 0.5 + i * 0.025);
/** 같은 벽의 점들이 한 줄에서 벗어난 정도. 화각이 틀리면 화면 가장자리에서 본 벽이 휜다. */
function bent(frames, high) {
  const lines = frames.flatMap(linesIn), { held } = heldAt(lines, high), room = outline(profile(lines, high, held)); if (!room) return Infinity;
  let sum = 0, n = 0;
  for (const { kind, turn, reach, front } of lines) { const d = (kind === "ceil" ? high - held : held) * reach, x = REACH * Math.sin(front) + d * Math.sin(turn), y = REACH * Math.cos(front) + d * Math.cos(turn), away = Math.hypot(x, y), t = Math.atan2(x, y) - room.tilt, i = Math.floor(wrap(Math.atan2(x, y)) / TAU * BINS) % BINS;
    const w = room.walls.find((q) => q.bins.includes(i)); if (!w) continue; const s = w.axis === "x" ? Math.sin(t) : Math.cos(t), want = w.at / s; if (!(want > 0)) { sum += 0.15; n++; continue; } sum += Math.min(0.15, Math.abs(Math.log(away / want))); n++; }
  return n < 40 ? Infinity : sum / n;
}
export function lensOf(frames, high = 2.3) {
  const at = LENSES.map((k) => bent(frames.map((q) => ({ ...q, f: k * Math.max(q.w, q.h) })), high)), i = at.indexOf(Math.min(...at));
  if (!Number.isFinite(at[i])) return { lens: 0.62, at };
  const [a, b, c] = [at[i - 1], at[i], at[i + 1]], off = Number.isFinite(a) && Number.isFinite(c) && a + c > 2 * b ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return { lens: LENSES[i] + off * 0.025, at };
}

export function plan(frames, high = 2.3) {
  const lines = frames.flatMap(linesIn), { held, by } = heldAt(lines, high), prof = profile(lines, high, held), room = outline(prof);
  return { lines, held, by, prof, room: room && { ...room, openings: openings(frames, room) } };
}
