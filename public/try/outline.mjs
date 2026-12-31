// AI가 가른 벽, 바닥, 천장으로 방의 평면도를 낸다. 벽끼리 직각이라고만 보고 벽의 수는 정하지 않아서 ㄱ자 방도 그려진다.
// 땅은 x가 동쪽, y가 북쪽, z가 위(m). 방향(turn)은 북쪽에서 오른쪽으로 돈 라디안. axes는 lib/lay.ts의 rotation()과 같다.
const [OTHER, WALL, FLOOR, CEIL, WINDOW, DOOR] = [0, 1, 2, 3, 4, 5];
export const REACH = 0.2, BINS = 120;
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

/** 한 장에서 천장과 벽, 벽과 바닥이 맞닿은 선을 찾는다. 바닥 쪽은 가구가 끼면 벽 자리를 알 수 없어서 버리고, 천장 쪽은 커튼이나 붙박이장이 천장까지 닿은 것으로 본다. */
export function linesIn({ p, gw, gh, w, h, axes, f, extra }) {
  const at = (k, r, c) => p[(k * gh + r) * gw + c], side = (r, c) => at(WALL, r, c) + at(WINDOW, r, c) + at(DOOR, r, c), px = w / gw, py = h / gh, front = Math.atan2(axes.ahead[0], axes.ahead[1]), out = [];
  /** 모델은 커튼과 장을 벽이 아니라 그 밖의 것으로 부르고, 어두운 천장도 확신하지 못한다. 그래서 천장일 확률이 조금(0.1)이라도 남은 가장 아래 칸까지 천장으로 보고, 확률이 반으로 떨어지는 곳을 선으로 삼는다. 천장에 달린 등은 아래에 천장이 또 나와서 걸러진다. 천장 사이에 벽이 끼어 있으면 유리 너머로 보이는 다른 방의 천장이라 버린다. */
  const edge = (c) => {
    let r = gh - 2; while (r >= 0 && at(CEIL, r, c) <= 0.1) r--; if (r < 1) return null; for (let q = 0; q < r; q++) if (side(q, c) > 0.5) return null;
    const a = at(CEIL, r, c), over = at(CEIL, r - 1, c), full = Math.max(a, over), half = full / 2, b = at(CEIL, r + 1, c);
    return { sure: Math.sqrt(full), row: a > half ? r + (a - half) / (a - b) : r - 1 + (over - half) / (over - a) };
  };
  for (let c = 0; c < gw; c++) for (const [kind, k] of [["ceil", CEIL], ["floor", FLOOR]]) {
    const step = kind === "ceil" ? 1 : -1; let best = null;
    for (let r = kind === "ceil" ? 0 : gh - 1; r + step >= 0 && r + step < gh; r += step) {
      const a = at(k, r, c) - side(r, c), b = at(k, r + step, c) - side(r + step, c);
      if (a <= 0 || b > 0) continue;
      const mean = (get, from, dir) => { let s = 0, n = 0; for (let i = 0; i < 3; i++) { const q = from + dir * i; if (q >= 0 && q < gh) { s += get(q); n++; } } return s / n; };
      const sure = Math.min(mean((q) => at(k, q, c), r, -step), mean((q) => side(q, c), r + step, step));
      if (sure > 0.5 && (!best || sure > best.sure)) best = { sure, row: r + step * (a / (a - b)) };
    }
    if (!best && kind === "ceil") best = edge(c);
    if (!best) continue;
    const { turn, slope } = ray(axes, (c + 0.5) * px, (best.row + 0.5) * py, w, h, f);
    if (kind === "ceil" ? slope > 0.08 : slope < -0.12) out.push({ kind, turn, reach: 1 / Math.abs(slope), sure: best.sure, door: kind === "floor" && at(DOOR, Math.floor(best.row), c) > at(WALL, Math.floor(best.row), c), across: 0, tall: 0, front });
  }
  const apart = (a, b) => Math.abs(2 * Math.sin((a.turn - b.turn) / 2)), tops = out.filter((q) => q.kind === "ceil");
  return out.map((q) => { const t = q.kind === "floor" && tops.length ? tops.reduce((a, b) => (apart(b, q) < apart(a, q) ? b : a)) : null; return t && apart(t, q) < 0.05 ? { ...q, across: 1 / (1 / q.reach + 1 / t.reach), tall: extra ? 0 : t.reach / (q.reach + t.reach) } : q; });
}

/** 사진들의 선. 한 바퀴를 돈 뒤 문을 보려고 더 찍은 사진(extra)은 그동안 휴대폰을 내렸거나 올렸을 수 있어서 천장 선도, 바닥만 보인 선도 쓰지 않는다. */
export const linesOf = (frames) => frames.flatMap((q) => linesIn(q).filter((l) => !q.extra || (l.kind === "floor" && l.across > 0)));
/** 방향마다 하나씩, 천장 선과 바닥 선을 따로 모은 점. 휴대폰은 몸보다 REACH만큼 앞(ox, oy)에 있고, far는 천장이나 바닥까지의 높이를 1로 본 거리의 로그다.
 *  AI 선은 각도로 1.5도쯤 흔들리므로, 눈높이에 가까운 선일수록 거리의 오차(soft)가 크다. */
const point = ({ kind, door, across, tall, turn, reach, front }) => ({ ceil: kind === "ceil", door, across, tall, x: Math.sin(turn), y: Math.cos(turn), ox: REACH * Math.sin(front), oy: REACH * Math.cos(front), far: Math.log(reach), soft: 0.05 + 0.026 * (reach + 1 / reach) });
function points(lines) {
  const bins = Array.from({ length: BINS * 2 }, () => []);
  for (const l of lines) bins[(l.kind === "ceil" ? 0 : BINS) + Math.floor(wrap(l.turn) / TAU * BINS) % BINS].push(l);
  return bins.filter((b) => b.length).map((b) => { const d = b.filter((l) => l.door), e = d.filter((l) => l.across), s = (e.length ? e : d.length ? d : b).sort((a, c) => a.reach - c.reach), half = s.reduce((n, q) => n + q.sure, 0) / 2; let n = 0; return point(s.find((q) => (n += q.sure) >= half) ?? s.at(-1)); });
}

// 한 번 꺾거나, 비스듬한 벽이 하나 있거나(SLANT), 벽 하나의 천장이 낮거나(STEP), 한쪽 구역의 천장이 낮은 것(ZONE)을 인정하려면 설명되는 점이 그 값(비율)보다 더 늘어야 한다. EYE는 보통 휴대폰을 드는 높이(m)
const BEND = 0.06, STEP = 0.05, ZONE = 0.05, SLANT = 0.05, SIDES = [[1, 1], [1, -1], [-1, -1], [-1, 1]], WALLS = ["R", "T", "L", "B"], EYE = 1.45;
/** 점이 벽에서 soft만큼 벗어나면 반쯤 틀린 것으로 본다. */
const badness = (e, soft) => (e * e) / (e * e + soft * soft);

/** 방 s에서 몸에서 (ox, oy)만큼 떨어진 곳에서 (ux, uy) 쪽을 보면 닿는 벽과 거리. 벽 번호: 0 오른쪽, 1 위, 2 왼쪽, 3 아래, 4와 5는 안으로 들어온 모서리의 두 벽, 6과 7은 모서리를 비스듬히 자른 벽(a 쪽으로 g만큼 떨어진 곳) */
function look(s, ux, uy, ox = 0, oy = 0) {
  const a = ux > 0 ? (s.R - ox) / ux : -(s.L + ox) / ux, b = uy > 0 ? (s.T - oy) / uy : -(s.B + oy) / uy; let d = a < b ? a : b, wall = a < b ? (ux > 0 ? 0 : 2) : uy > 0 ? 1 : 3;
  if (s.c >= 0) { const [sx, sy] = SIDES[s.c], vx = sx * ux, vy = sy * uy, px = (sx > 0 ? s.R : s.L) - s.nx - sx * ox, py = (sy > 0 ? s.T : s.B) - s.ny - sy * oy, p = px <= 0 ? 0 : vx > 0 ? px / vx : Infinity, q = py <= 0 ? 0 : vy > 0 ? py / vy : Infinity, t = Math.max(p, q); if (t > 0 && t < d && t * vx >= px - 1e-9 && t * vy >= py - 1e-9) { d = t; wall = p > q ? 4 : 5; } }
  if (s.g1) { const c = Math.sin(s.a1), e = Math.cos(s.a1), v = c * ux + e * uy, t = (s.g1 - c * ox - e * oy) / v; if (v > 0 && t < d) { d = t; wall = 6; } }
  if (s.g2) { const c = Math.sin(s.a2), e = Math.cos(s.a2), v = c * ux + e * uy, t = (s.g2 - c * ox - e * oy) / v; if (v > 0 && t < d) { d = t; wall = 7; } }
  return [Math.max(0.05, d), wall];
}
/** 비스듬한 벽이 네모의 모서리를 0.15m 넘게 자르고, 네모의 벽과 12도 넘게 기울었는지 */
const cuts = (s, a, g) => g > 0.3 && Math.abs(Math.sin(2 * a)) > 0.4 && Math.abs(Math.sin(a)) * (Math.sin(a) > 0 ? s.R : s.L) + Math.abs(Math.cos(a)) * (Math.cos(a) > 0 ? s.T : s.B) - g > 0.15;
const fits = (s) => { if ((s.g1 && !cuts(s, s.a1, s.g1)) || (s.g2 && (!cuts(s, s.a2, s.g2) || Math.cos(s.a1 - s.a2) > 0.9))) return false; if (Math.min(s.L, s.R, s.B, s.T) < 0.3 || Math.max(s.L, s.R, s.B, s.T) > 9 || s.h < 1 || s.h > s.H - 0.3) return false; if (s.low && (s.low < 0.1 || s.low > 0.9 || s.deep < 0.05 || s.deep > 0.75 * (s[WALLS[s.side]] + s[WALLS[(s.side + 2) % 4]]))) return false; if (s.c < 0) return true; const [sx, sy] = SIDES[s.c], X = sx > 0 ? s.R : s.L, Y = sy > 0 ? s.T : s.B; return s.nx > 0.5 && s.ny > 0.5 && s.nx < s.L + s.R - 0.6 && s.ny < s.B + s.T - 0.6 && Math.max(X - s.nx, Y - s.ny) > 0.2; };

/** 점마다 방 s의 벽에서 벗어난 정도 [로그 거리, 벽 번호, 점]. s.h는 휴대폰을 든 높이, s.H는 천장 높이(m).
 *  s.low가 있으면 side쪽 벽에서 deep(m)까지는 천장이 한 단 낮아서, 그 안의 천장 선만 같은 비율(low)로 멀어 보인다. 바닥 선은 천장과 상관없이 맞아야 한다. */
function gaps(s, pts) {
  const co = Math.cos(s.tilt), si = Math.sin(s.tilt), up = Math.log(s.H - s.h), down = Math.log(s.h), edge = s.low ? s[WALLS[s.side]] - s.deep : 0, sign = s.side < 2 ? 1 : -1;
  return pts.map((p) => { const x = p.x * co - p.y * si, y = p.y * co + p.x * si, ox = p.ox * co - p.oy * si, oy = p.oy * co + p.ox * si, [d, w] = look(s, x, y, ox, oy), under = s.low && p.ceil && (s.side % 2 ? oy + d * y : ox + d * x) * sign > edge; return [p.far + (p.ceil ? up : down) - Math.log(d) - (under ? s.low : 0), w, p]; });
}
/** 설명하지 못한 점의 비율에 모양의 값을 더한 것. 낮은 구역이 없는 모양에서도 벽 하나가 통째로 낮은 것(ks)은 둘까지 인정한다. */
function judge(s, pts) {
  const off = gaps(s, pts), n = pts.length, ks = Array(8).fill(1); let cost = (s.c >= 0 ? BEND : 0) + (s.low ? ZONE : 0) + (s.g1 ? SLANT : 0) + (s.g2 ? SLANT : 0); for (const [e, , p] of off) cost += badness(e, p.soft) / n;
  if (s.low) { ks[s.side] = Math.exp(s.low); return { cost, ks }; }
  const by = ks.map(() => []); for (const [e, w, p] of off) if (p.ceil) by[w].push([e, p.soft]);
  const gains = by.map((v, w) => { if (v.length < 5) return null; const m = median(v.map(([e]) => e)); if (m < 0.1 || m > 0.8) return null; return { w, m, gain: v.reduce((t, [e, soft]) => t + badness(e, soft) - badness(e - m, soft), 0) / n - STEP }; }).filter((q) => q && q.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 2);
  for (const { w, m, gain } of gains) { ks[w] = Math.exp(m); cost -= gain; }
  return { cost, ks };
}
const sized = (s, g, more) => ({ ...s, ...Object.fromEntries([...WALLS, "nx", "ny", "deep", "g1", "g2"].map((k) => [k, s[k] * g])), ...more });
/** 천장 선만으로는 높이 들고 작은 방에 선 것과 낮게 들고 큰 방에 선 것을 가를 수 없으므로, 든 높이(h)는 바닥 선이 있을 때만 움직인다. */
function settle(s, pts, steps) {
  let best = { s, ...judge(s, pts) }; const keys = [...WALLS, "tilt", ...(pts.every((p) => p.ceil) ? [] : ["h"]), ...(s.c < 0 ? [] : ["nx", "ny"]), ...(s.low ? ["low", "deep"] : []), ...(s.g1 ? ["g1", "a1"] : []), ...(s.g2 ? ["g2", "a2"] : [])];
  for (const size of steps) for (let round = 0, moved = true; moved && round < 8; round++) { moved = false; for (const k of keys) for (const sign of [1, -1]) {
    // 든 높이를 바꾸면 천장 선이 계속 맞도록 방의 크기도 같이 바꾼다
    const b = best.s, h = b.h * Math.exp(sign * size * 0.5), q = k === "tilt" || k === "a1" || k === "a2" ? { ...b, [k]: b[k] + sign * size * 0.35 } : k === "h" ? sized(b, (b.H - h) / (b.H - b.h), { h }) : { ...b, [k]: b[k] * Math.exp(sign * size) };
    if (!fits(q)) continue; const r = judge(q, pts); if (r.cost < best.cost - 1e-6) { best = { s: q, ...r }; moved = true; } } }
  return best;
}
/** 천장 선만으로 찾는다. 네모에서 시작해, 뚜렷하게 더 잘 맞을 때만 한 모서리가 들어온 ㄱ자 방으로 본다. 천장만 한쪽이 낮은 네모 방이 ㄱ자처럼 보이므로 그쪽이 더 잘 맞는지도 견준다.
 *  from을 주면 그 모양 근처에서만 찾고, as로 "네모"나 "꺾임"을 주면 그 가운데서만 고른다. */
function shapeOf(pts, H, from, as) {
  const fine = [0.03, 0.012], rough = [0.16, 0.07], order = (list) => list.sort((a, b) => a.cost - b.cost); if (from) return settle(sized(from, (H - EYE) / (from.H - from.h), { H, h: EYE }), pts, [0.07, 0.03, 0.012]);
  const side = (tilt, sx, sy) => { const co = Math.cos(tilt), si = Math.sin(tilt), v = pts.map((p) => { const x = p.x * co - p.y * si, y = p.y * co + p.x * si; return [x * sx + y * sy, (p.ox * co - p.oy * si) * sx + (p.oy * co + p.ox * si) * sy, Math.exp(p.far) * (H - EYE)]; }).filter(([c]) => c > 0.93).map(([c, o, d]) => o + c * d).sort((a, b) => a - b); return v.length ? Math.min(6, Math.max(0.4, v[Math.floor(v.length * 0.4)])) : 1.8; };
  const start = (tilt) => ({ H, h: EYE, tilt, c: -1, nx: 0, ny: 0, low: 0, side: 0, deep: 0, a1: 0, g1: 0, a2: 0, g2: 0, R: side(tilt, 1, 0), T: side(tilt, 0, 1), L: side(tilt, -1, 0), B: side(tilt, 0, -1) }), boxes = order(Array.from({ length: 15 }, (_, i) => settle(start(i * 6 * RAD), pts, rough))), box = settle(boxes[0].s, pts, fine);
  // 낮은 천장 쪽 벽은 그만큼 멀어 보이므로 당겨 놓고 찾기 시작한다
  const lows = order(boxes.slice(0, 3).flatMap(({ s: { tilt } }) => WALLS.map((k, side) => { const s = start(tilt), at = s[k] / 1.5; return settle({ ...s, [k]: at, low: 0.4, side, deep: at * 0.6 }, pts, rough); }))), low = settle(lows[0].s, pts, fine), four = low.cost < box.cost ? low : box; if (as === "네모") return four; let best = as ? { cost: Infinity } : box;
  for (const { s } of [box, boxes[1], boxes[2]]) for (let c = 0; c < 4; c++) { const [sx, sy] = SIDES[c], kx = sx > 0 ? "R" : "L", ky = sy > 0 ? "T" : "B", W = s.L + s.R, D = s.B + s.T;
    for (const q of [{ nx: W * 0.35, ny: D * 0.35 }, { [kx]: s[kx] * 1.5, nx: s[kx] * 0.5, ny: D * 0.4 }, { [ky]: s[ky] * 1.5, ny: s[ky] * 0.5, nx: W * 0.4 }]) { const n = { ...s, c, ...q }; if (!fits(n)) continue; const r = settle(n, pts, rough); if (r.cost < best.cost + 0.02) { const z = settle(r.s, pts, fine); if (z.cost < best.cost) best = z; } } }
  // 모서리를 비스듬히 자른 방(오각형, 육각형). 네모에서 한 번, 거기서 한 번 더 잘라 본다
  const cut = (s, n) => { const tries = order(Array.from({ length: 12 }, (_, i) => { const a = i * 30 * RAD + 15 * RAD, x = Math.sin(a), y = Math.cos(a), g = side(s.tilt, x, y); return { ...s, [`a${n}`]: a, [`g${n}`]: g }; }).filter(fits).map((q) => settle(q, pts, rough))); return tries.length ? settle(tries[0].s, pts, fine) : null; };
  let slant = as ? { cost: Infinity } : four; for (const { s } of [four, boxes[1]]) { const one = cut(s, 1), two = one && cut(one.s, 2); for (const q of [one, two]) if (q && q.cost < slant.cost) slant = q; }
  return order([slant, best, ...(as ? [] : [four])].filter((q) => q.s))[0] ?? four;
}
const RAD = Math.PI / 180;
/** 점마다 고른 모양에서 벗어난 정도(로그 거리, 부호 있음). 낮은 천장으로 설명되는 만큼은 뺀다. */
const leans = ({ s, ks }, pts) => gaps(s, pts).map(([e, w, p]) => (p.ceil && !s.low ? e - Math.log(ks[w]) : e)), misses = (found, pts) => leans(found, pts).map(Math.abs);
/** 천장 선으로 찾은 방에 바닥 선을 대어 든 높이를 잰다. 바닥 선이 같은 쪽의 천장 선보다 가까우면 높이 든 것이고 멀면 낮게 든 것이다. AI는 가구 윗면을 바닥으로 잘못 볼 때가 있어서, 가구가 못 가리는 문 아래의 선이 세 칸(9도) 있으면 그것만 쓴다. 문과, 값이 문과 맞는 옆 벽에서 천장 선까지 한 사진에 보인 것이 세 칸이면 든 높이가 그사이 달라졌어도 맞는다. 없으면 천장 선이 찾은 벽과 맞는 쪽의 바닥 선이 열두 칸(36도) 이상일 때만 쓴다. 몇 칸만 보인 것은 가구 윗면일 때가 많다. 사람이 들 수 없는 높이가 나오면 재지 않는다. */
function measured(plain, pts) {
  const side = ({ x, y }) => Math.floor(wrap(Math.atan2(x, y)) / TAU * BINS) % BINS, by = leans(plain, pts), over = new Map(pts.flatMap((p, i) => (p.ceil ? [[side(p), by[i]]] : []))), { s } = plain;
  const floors = pts.flatMap((p, i) => { const c = p.ceil ? undefined : over.get(side(p)); return c === undefined ? [] : [{ p, by: by[i] - c, ok: Math.abs(c) < 0.15 }]; }), above = s.H - s.h,
    // 방을 몇 배로 늘려야 바닥 선과 맞는지. 천장 선까지 한 사진에 보였으면 그 거리로, 아니면 한 바퀴 돌 때와 같은 높이에서 찍은 것으로 보고 잰다
    growth = ({ p, by }) => (p.across ? s.H * p.across * Math.exp(by - p.far) / s.h : (s.H - s.H / (1 + Math.exp(by) * above / s.h)) / above), alone = (q) => (q.p.tall ? (s.H - s.H * q.p.tall) / above : growth(q)), under = floors.filter(({ p }) => p.door), sure = under.filter(({ p }) => p.across), middle = sure.length ? median(sure.map(alone)) : 0,
    whole = middle ? floors.filter((q) => q.p.across && Math.abs(Math.log(alone(q) / middle)) < 0.12) : [], door = whole.length >= 3, doors = door ? whole : under.length >= 3 ? under : null, used = doors ?? floors.filter(({ ok }) => ok);
  if (!doors && used.length < 12) return { found: plain, by: 0, door };
  const grown = median(used.map(doors ? alone : growth)), start = sized(s, grown, { h: s.H - grown * above });
  if (!fits(start)) return { found: plain, by: 0, door: false };
  // 문은 찾은 벽 너머의 현관에 있을 수 있으므로, 문에서 잰 높이는 벽에 맞춰 고치지 않는다
  const kept = new Set(doors ? [] : used.map(({ p }) => p).filter((p) => !p.across)); return { found: settle(start, pts.filter((p) => p.ceil || kept.has(p)), [0.07, 0.03, 0.012]), by: used.length, door };
}

/** 벽의 차례와 모서리, 넓이. tilt는 방의 벽이 북쪽에서 돌아간 각도, 벽의 k는 그 벽의 천장이 낮아서 멀어 보인 비율, held는 휴대폰을 든 높이, by는 그것을 잰 바닥 선이 보인 방향의 수(0이면 재지 못해서 보통 높이로 본 것) */
export function outline(lines, high, from, as) {
  const pts = points(lines), tops = pts.filter((p) => p.ceil), seen = tops.length / BINS; if (seen < 0.45) return null;
  const { found, by, door } = measured(shapeOf(tops, high, from, as), pts), { s, cost, ks } = found, at = [s.R, s.T, s.L, s.B], out = [[1, 0], [0, 1], [-1, 0], [0, -1]], co = Math.cos(s.tilt), si = Math.sin(s.tilt); let corners = [];
  if (s.c >= 0) { const [sx, sy] = SIDES[s.c]; out.push([sx, 0], [0, sy]); at.push((sx > 0 ? s.R : s.L) - s.nx, (sy > 0 ? s.T : s.B) - s.ny); }
  SIDES.forEach(([sx, sy], c) => { const X = sx > 0 ? s.R : -s.L, Y = sy > 0 ? s.T : -s.B; if (c !== s.c) return corners.push([X, Y]); const u = sx * at[4], v = sy * at[5], three = [[u, Y], [u, v], [X, v]]; corners.push(...(sx * sy > 0 ? three : three.reverse())); });
  for (const w of [1, 2]) if (s[`g${w}`]) { const n = [Math.sin(s[`a${w}`]), Math.cos(s[`a${w}`])], g = s[`g${w}`], over = ([x, y]) => x * n[0] + y * n[1] - g; out[5 + w] = n; at[5 + w] = g; corners = corners.flatMap((p, i) => { const q = corners[(i + 1) % corners.length], a = over(p), b = over(q), r = a / (a - b), mid = [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r]; return [...(a <= 0 ? [p] : []), ...(a * b < 0 ? [mid] : [])]; }); }
  const all = Array.from({ length: 8 }, (_, w) => out[w] && { n: out[w], at: at[w], k: ks[w], bins: [] });
  for (let i = 0; i < BINS; i++) { const a = (i + 0.5) / BINS * TAU, x = Math.sin(a), y = Math.cos(a); all[look(s, x * co - y * si, y * co + x * si)[1]].bins.push(i); }
  const on = ({ n, at }, [x, y]) => Math.abs(x * n[0] + y * n[1] - at) < 1e-6, walls = all.filter((w) => w && corners.some((p, i) => on(w, p) && on(w, corners[(i + 1) % corners.length])));
  const area = Math.abs(corners.reduce((sum, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]; return sum + x * v - u * y; }, 0)) / 2, off = misses(found, pts);
  return { corners, walls, area, tilt: s.tilt, cost, shape: s, found, held: s.h, by, door, seen, off: median(off), known: off.filter((e) => e < 0.15).length / off.length };
}

/** 창과 문이 보인 방향들. 벽 위의 구간으로 묶는다. */
export function openings(frames, { tilt }) {
  const near = { [WINDOW]: Array(BINS).fill(0), [DOOR]: Array(BINS).fill(0) }, seen = Array(BINS).fill(0);
  for (const { p, gw, gh, w, h, axes, f } of frames) for (let c = 0; c < gw; c++) { const i = Math.floor(wrap(ray(axes, (c + 0.5) * w / gw, h / 2, w, h, f).turn) / TAU * BINS) % BINS; seen[i]++; for (const k of [WINDOW, DOOR]) { let n = 0; for (let r = 0; r < gh; r++) if (p[(k * gh + r) * gw + c] > 0.5) n++; if (n >= gh * 0.18) near[k][i]++; } }
  const out = [];
  for (const [k, name] of [[WINDOW, "창"], [DOOR, "문"]]) { const on = near[k].map((n, i) => seen[i] > 0 && n / seen[i] >= 0.5); if (on.every(Boolean)) continue; const s = on.findIndex((v, i) => v && !on[(i + BINS - 1) % BINS]); if (s < 0) continue; let run = null; for (let n = 0; n <= BINS; n++) { const i = (s + n) % BINS; if (n < BINS && on[i]) run = run ? { ...run, n: run.n + 1 } : { i, n: 1 }; else if (run) { if (run.n >= 3) out.push({ name, from: run.i / BINS * TAU - tilt, to: (run.i + run.n) / BINS * TAU - tilt }); run = null; } } }
  return out;
}

const PW = 73, PH = 98, LENSES = Array.from({ length: 19 }, (_, i) => 0.35 + i * 0.025);
/** 화각을 재려고 줄여 둔 밝기 그림. px는 RGBA */
export function dim(px, w, h) {
  const out = new Float32Array(PW * PH); for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { let s = 0; const X = Math.floor(x * w / PW), Y = Math.floor(y * h / PH); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const o = ((Math.min(h - 1, Y + j)) * w + Math.min(w - 1, X + i)) * 4; s += 0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2]; } out[y * PW + x] = Math.log(s / 16 + 8); } return out;
}
/** 초점 거리가 긴 쪽의 몇 배인지(lens). 기기가 알려 주지 않으므로, 이웃한 사진 두 장을 방향 센서대로 겹쳤을 때 가장 잘 포개지는 값을 찾는다. 길이는 휴대폰에서 천장까지가 1이고, 벽은 몸을 둘러싼 둥근 벽으로 어림한다(far). near를 주면 그 언저리만 본다. */
export function lensOf(frames, near) {
  const far = 1.9, reach = REACH / 0.87, ks = near ? LENSES.filter((k) => Math.abs(k - near) < 0.06) : LENSES;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], S = frames.filter((q) => q.pic && !q.extra && q.axes.ahead[2] > -0.2).map(({ axes, pic }) => { const n = Math.hypot(axes.ahead[0], axes.ahead[1]); return { ...axes, pic, ox: reach * axes.ahead[0] / n, oy: reach * axes.ahead[1] / n }; }), pairs = [];
  for (const A of S) for (const B of S) { const c = dot(A.ahead, B.ahead); if (A !== B && c > 0.83 && c < 0.99) pairs.push([A, B]); }
  const at = ks.map((k) => { const f = k * PH; let sum = 0, n = 0;
    for (const [A, B] of pairs) { let m = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
      for (let y = 0; y < PH; y += 2) for (let x = 0; x < PW; x += 2) {
        const p = (x + 0.5 - PW / 2) / f, q = (PH / 2 - y - 0.5) / f, vx = A.right[0] * p + A.up[0] * q + A.ahead[0], vy = A.right[1] * p + A.up[1] * q + A.ahead[1], vz = A.right[2] * p + A.up[2] * q + A.ahead[2], fl = Math.hypot(vx, vy), ux = vx / fl, uy = vy / fl, o = ux * A.ox + uy * A.oy;
        let t = -o + Math.sqrt(o * o + far * far - reach * reach); if (vz / fl * t > 1) t = fl / vz;
        const X = A.ox + ux * t - B.ox, Y = A.oy + uy * t - B.oy, Z = vz / fl * t, z = X * B.ahead[0] + Y * B.ahead[1] + Z * B.ahead[2]; if (z < 0.1) continue;
        const u = PW / 2 - 0.5 + f * (X * B.right[0] + Y * B.right[1] + Z * B.right[2]) / z, v = PH / 2 - 0.5 - f * (X * B.up[0] + Y * B.up[1] + Z * B.up[2]) / z; if (!(u >= 0 && u < PW - 1.01 && v >= 0 && v < PH - 1.01)) continue;
        const i = Math.floor(u), j = Math.floor(v), s = u - i, r = v - j, w = B.pic, e = (w[j * PW + i] * (1 - s) + w[j * PW + i + 1] * s) * (1 - r) + (w[(j + 1) * PW + i] * (1 - s) + w[(j + 1) * PW + i + 1] * s) * r, d = A.pic[y * PW + x];
        m++; a += d; b += e; aa += d * d; bb += e * e; ab += d * e; }
      if (m < 210) continue; const va = aa - a * a / m, vb = bb - b * b / m; if (va < 1 || vb < 1) continue; sum += (ab - a * b / m) / Math.sqrt(va * vb); n++; }
    return n > 3 ? sum / n : -1; });
  const top = Math.max(...at), i = at.indexOf(top); if (top < 0.3) return { lens: near ?? 0.62, at }; const l = at[i - 1], r = at[i + 1], off = l > -1 && r > -1 ? (l - r) / (2 * (l + r - 2 * top)) : 0; return { lens: ks[i] + off * 0.025, at };
}

export function plan(frames, high = 2.3, from, as) {
  const lines = linesOf(frames), room = outline(lines, high, from, as);
  return { lines, held: room?.held, by: room?.by, door: room?.door, room: room && { ...room, openings: openings(frames, room) } };
}
