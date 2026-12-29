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

// 점이 벽에서 이만큼(로그 거리) 벗어나면 반쯤 틀린 것으로 본다. 한 번 꺾거나 천장이 낮은 벽을 인정하려면 설명되는 점이 그 값(비율)보다 더 늘어야 한다.
const SOFT = 0.09, BEND = 0.06, STEP = 0.05, SIDES = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
const badness = (e) => (e * e) / (e * e + SOFT * SOFT);

/** 방 s에서 (ux, uy) 쪽을 보면 닿는 벽과 거리. 벽 번호: 0 오른쪽, 1 위, 2 왼쪽, 3 아래, 4와 5는 안으로 들어온 모서리의 두 벽 */
function look(s, ux, uy) {
  const a = ux > 0 ? s.R / ux : -s.L / ux, b = uy > 0 ? s.T / uy : -s.B / uy; let d = a < b ? a : b, wall = a < b ? (ux > 0 ? 0 : 2) : uy > 0 ? 1 : 3;
  if (s.c >= 0) { const [sx, sy] = SIDES[s.c], vx = sx * ux, vy = sy * uy, px = (sx > 0 ? s.R : s.L) - s.nx, py = (sy > 0 ? s.T : s.B) - s.ny, p = px <= 0 ? 0 : vx > 0 ? px / vx : Infinity, q = py <= 0 ? 0 : vy > 0 ? py / vy : Infinity, t = Math.max(p, q); if (t > 0 && t < d && t * vx >= px - 1e-9 && t * vy >= py - 1e-9) { d = t; wall = p > q ? 4 : 5; } }
  return [d, wall];
}
const fits = (s) => { if (Math.min(s.L, s.R, s.B, s.T) < 0.3 || Math.max(s.L, s.R, s.B, s.T) > 9) return false; if (s.c < 0) return true; const [sx, sy] = SIDES[s.c], X = sx > 0 ? s.R : s.L, Y = sy > 0 ? s.T : s.B; return s.nx > 0.5 && s.ny > 0.5 && s.nx < s.L + s.R - 0.6 && s.ny < s.B + s.T - 0.6 && Math.max(X - s.nx, Y - s.ny) > 0.2; };

/** 설명하지 못한 점의 비율에 모양의 값을 더한 것. 천장이 한 단 낮으면 그 벽만 같은 비율로 멀어 보이므로 벽마다 비율(ks)을 둘까지 인정한다. */
function judge(s, seen) {
  if (s.low) return judgeLow(s, seen);
  const co = Math.cos(s.tilt), si = Math.sin(s.tilt), by = [[], [], [], [], [], []]; let sum = 0;
  for (const { x, y, far } of seen) { const [d, w] = look(s, x * co - y * si, y * co + x * si), e = far - Math.log(d); by[w].push(e); sum += badness(e); }
  const ks = [1, 1, 1, 1, 1, 1], gains = by.map((v, w) => { if (v.length < 5) return null; const m = median(v); if (m < 0.1 || m > 0.8) return null; return { w, m, gain: v.reduce((t, e) => t + badness(e) - badness(e - m), 0) / seen.length - STEP }; }).filter((q) => q && q.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 2);
  let cost = sum / seen.length + (s.c >= 0 ? BEND : 0); for (const { w, m, gain } of gains) { ks[w] = Math.exp(m); cost -= gain; }
  return { cost, ks };
}
/** 천장 한쪽이 낮은 네모 방(s.low). 벽 가운데서 천장이 낮아져도 되게, 점마다 보통 천장과 한 단 낮은 천장 중 맞는 쪽으로 잰다. */
function judgeLow(s, seen) {
  const co = Math.cos(s.tilt), si = Math.sin(s.tilt), off = seen.map(({ x, y, far }) => { const [d, w] = look(s, x * co - y * si, y * co + x * si); return [far - Math.log(d), w]; }); let best = { cost: Infinity };
  for (const low of [0, 0.15, 0.25, 0.35, 0.45, 0.6]) { let sum = 0; const votes = [0, 0, 0, 0]; for (const [e, w] of off) { const a = badness(e), b = low ? badness(e - low) + 0.12 : 9; sum += Math.min(a, b); votes[w] += b < a ? 1 : -1; } const cost = sum / seen.length + (low ? 0.04 : 0); if (cost < best.cost) best = { cost, ks: [...votes.map((v) => (v > 0 ? Math.exp(low) : 1)), 1, 1] }; }
  return best;
}
function settle(s, seen, sizes) {
  let best = { s, ...judge(s, seen) }; const keys = s.c < 0 ? ["R", "T", "L", "B", "tilt"] : ["R", "T", "L", "B", "tilt", "nx", "ny"];
  for (const size of sizes) for (let round = 0, moved = true; moved && round < 8; round++) { moved = false; for (const k of keys) for (const sign of [1, -1]) { const q = { ...best.s, [k]: k === "tilt" ? best.s.tilt + sign * size * 0.35 : best.s[k] * Math.exp(sign * size) }; if (!fits(q)) continue; const r = judge(q, seen); if (r.cost < best.cost - 1e-6) { best = { s: q, ...r }; moved = true; } } }
  return best;
}
/** 네모에서 시작해, 뚜렷하게 더 잘 맞을 때만 한 모서리가 들어온 ㄱ자 방으로 본다. 천장만 한쪽이 낮은 네모 방이 ㄱ자처럼 보이므로 그쪽이 더 잘 맞는지도 견준다.
 *  from을 주면 그 모양 근처에서만 찾고, as로 "네모"나 "꺾임"을 주면 그 가운데서만 고른다. */
function shapeOf(prof, from, as) {
  const seen = prof.flatMap((b, i) => { if (!b) return []; const a = (i + 0.5) / BINS * TAU; return [{ x: Math.sin(a), y: Math.cos(a), far: Math.log(b.away), away: b.away }]; }); if (from) return settle(from, seen, [0.07, 0.03, 0.012]);
  const boxes = [], lows = [], fine = [0.03, 0.012], first = (list) => list.sort((a, b) => a.cost - b.cost)[0].s; for (let d = 0; d < 90; d += 6) { const tilt = d * RAD, co = Math.cos(tilt), si = Math.sin(tilt), side = (sx, sy) => { const v = seen.map((q) => [q.x * co - q.y * si, q.y * co + q.x * si, q.away]).map(([x, y, w]) => [x * sx + y * sy, w]).filter(([c]) => c > 0.93).map(([c, w]) => c * w).sort((a, b) => a - b); return v.length ? Math.min(6, Math.max(0.4, v[Math.floor(v.length * 0.4)])) : 1.8; };
    const s = { tilt, c: -1, nx: 0, ny: 0, R: side(1, 0), T: side(0, 1), L: side(-1, 0), B: side(0, -1) }; boxes.push(settle(s, seen, [0.16, 0.07])); lows.push(settle({ ...s, low: true }, seen, [0.16, 0.07])); }
  const box = settle(first(boxes), seen, fine), low = settle(first(lows), seen, fine), four = low.cost < box.cost ? low : box; if (as === "네모") return four; let best = as ? { cost: Infinity } : box;
  for (const { s } of [box, boxes[1], boxes[2]]) for (let c = 0; c < 4; c++) { const [sx, sy] = SIDES[c], kx = sx > 0 ? "R" : "L", ky = sy > 0 ? "T" : "B", W = s.L + s.R, D = s.B + s.T;
    for (const q of [{ nx: W * 0.35, ny: D * 0.35 }, { [kx]: s[kx] * 1.5, nx: s[kx] * 0.5, ny: D * 0.4 }, { [ky]: s[ky] * 1.5, ny: s[ky] * 0.5, nx: W * 0.4 }]) { const n = { ...s, c, ...q }; if (!fits(n)) continue; const r = settle(n, seen, [0.16, 0.07]); if (r.cost < best.cost + 0.02) { const z = settle(r.s, seen, fine); if (z.cost < best.cost) best = z; } } }
  return as && best.s ? best : four.cost < best.cost ? four : best;
}
const RAD = Math.PI / 180;

/** 벽의 차례와 모서리, 넓이. tilt는 방의 벽이 북쪽에서 돌아간 각도, 벽의 k는 그 벽의 천장이 낮아서 멀어 보인 비율 */
export function outline(prof, from, as) {
  if (prof.filter(Boolean).length < BINS * 0.5) return null;
  const { s, cost, ks } = shapeOf(prof, from, as), co = Math.cos(s.tilt), si = Math.sin(s.tilt), at = [s.R, s.T, -s.L, -s.B], axis = ["x", "y", "x", "y", "x", "y"], corners = [];
  if (s.c >= 0) { const [sx, sy] = SIDES[s.c]; at.push((sx > 0 ? s.R : -s.L) - sx * s.nx, (sy > 0 ? s.T : -s.B) - sy * s.ny); }
  SIDES.forEach(([sx, sy], c) => { const X = sx > 0 ? s.R : -s.L, Y = sy > 0 ? s.T : -s.B; if (c !== s.c) return corners.push([X, Y]); const three = [[at[4], Y], [at[4], at[5]], [X, at[5]]]; corners.push(...(sx * sy > 0 ? three : three.reverse())); });
  const walls = at.map((v, w) => ({ axis: axis[w], at: v, k: ks[w], bins: [] })), off = [];
  for (let i = 0; i < BINS; i++) { const a = (i + 0.5) / BINS * TAU, x = Math.sin(a), y = Math.cos(a), [d, w] = look(s, x * co - y * si, y * co + x * si); walls[w].bins.push(i); if (prof[i]) off.push(Math.abs(d * ks[w] / prof[i].away - 1)); }
  const area = Math.abs(corners.reduce((sum, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]; return sum + x * v - u * y; }, 0)) / 2;
  return { corners, walls, area, tilt: s.tilt, cost, shape: s, seen: prof.filter(Boolean).length / BINS, off: median(off), known: off.filter((e) => e < 0.15).length / off.length };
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
function bent(frames, high, from) {
  const lines = frames.flatMap(linesIn), { held } = heldAt(lines, high), room = outline(profile(lines, high, held), from); if (!room) return Infinity;
  let sum = 0, n = 0;
  for (const { kind, turn, reach, front } of lines) { const d = (kind === "ceil" ? high - held : held) * reach, x = REACH * Math.sin(front) + d * Math.sin(turn), y = REACH * Math.cos(front) + d * Math.cos(turn), away = Math.hypot(x, y), t = Math.atan2(x, y) - room.tilt, i = Math.floor(wrap(Math.atan2(x, y)) / TAU * BINS) % BINS;
    const w = room.walls.find((q) => q.bins.includes(i)); if (!w) continue; const s = w.axis === "x" ? Math.sin(t) : Math.cos(t), want = w.k * w.at / s; if (!(want > 0)) { sum += 0.15; n++; continue; } sum += Math.min(0.15, Math.abs(Math.log(away / want))); n++; }
  return n < 40 ? Infinity : sum / n;
}
export function lensOf(frames, high = 2.3) {
  const framed = (k) => frames.map((q) => ({ ...q, f: k * Math.max(q.w, q.h) })), from = plan(framed(0.65), high).room?.shape; if (!from) return { lens: 0.65, at: [] };
  const at = LENSES.map((k) => bent(framed(k), high, from)), i = at.indexOf(Math.min(...at));
  if (!Number.isFinite(at[i])) return { lens: 0.65, at };
  const [a, b, c] = [at[i - 1], at[i], at[i + 1]], off = Number.isFinite(a) && Number.isFinite(c) && a + c > 2 * b ? (a - c) / (2 * (a + c - 2 * b)) : 0;
  return { lens: LENSES[i] + off * 0.025, at };
}

export function plan(frames, high = 2.3, from, as) {
  const lines = frames.flatMap(linesIn), { held, by } = heldAt(lines, high), prof = profile(lines, high, held), room = outline(prof, from, as);
  return { lines, held, by, prof, room: room && { ...room, openings: openings(frames, room) } };
}
