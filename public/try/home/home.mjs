import { inside, still, studio } from "./rooms.mjs";
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], PY = 3.3058, FIRST = "봉천동";
const data = await (await fetch(new URL("./data.json", import.meta.url))).json(), MOST = Math.sqrt(Math.max(...data.places.flatMap((p) => p.by.map((b) => b?.area ?? 0))));
await Promise.all([700, 800].map((w) => document.fonts.load(`${w} 40px "Pretendard Variable"`, data.places.map((p) => p.name).join("") + "0123456789.평아직몰라요"))).catch(() => {});

const at = (name, rent) => data.places.find((p) => p.name === name).by[data.rents.indexOf(rent)], round = (n) => Math.round(n * 10) / 10;
/** 봉천동과 견준다. 봉천동을 보고 있으면 같은 돈에 가장 넓은 동네와 견준다. */
const rival = (name, rent) => (name !== FIRST ? FIRST : data.places.filter((p) => p.name !== FIRST && at(p.name, rent)).reduce((a, b) => (at(b.name, rent).area > at(a.name, rent).area ? b : a)).name);
const basis = (name, rent) => { const b = at(name, rent); return b ? `보증금 1,000만 원에 월세 ${rent}만 원쯤으로 신고된 ${name} 단독, 다가구 계약 ${b.n}건의 가운데 크기예요. 부엌과 화장실도 들어간 넓이예요.` : `보증금 1,000만 원에 월세 ${rent}만 원쯤으로 신고된 단독, 다가구 계약이 30건보다 적으면 크기를 말하지 않아요.`; };
const versus = (name, rent) => { const b = at(name, rent), o = rival(name, rent), d = b && round(b.pyeong - at(o, rent).pyeong); return !b ? `${name}은 이 월세로 신고된 계약이 적어요` : d === 0 ? `${name}과 ${o}은 방 크기가 같아요` : name === FIRST ? `같은 돈이면 ${o} 방이 ${Math.abs(d)}평 ${d < 0 ? "넓어요" : "좁아요"}` : `같은 돈이면 ${o}보다 ${Math.abs(d)}평 ${d > 0 ? "넓어요" : "좁아요"}`; };
const press = (box, picked) => $$("button", box).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.name === picked)));
function names(box, pick) { box.replaceChildren(...data.places.map((p) => { const b = document.createElement("button"); b.textContent = b.dataset.name = p.name; b.onclick = () => pick(p.name); return b; })); }
function stepper(box, get, set) { box.innerHTML = '<button aria-label="월세 5만 원 내리기">−</button><p>월세 <b></b></p><button aria-label="월세 5만 원 올리기">+</button>'; const [a, b] = $$("button", box), show = () => { $("b", box).textContent = `${get()}만 원`; a.disabled = get() <= 30; b.disabled = get() >= 70; }; a.onclick = () => { set(get() - 5); show(); }; b.onclick = () => { set(get() + 5); show(); }; show(); }
const svg = (html) => html.replace(/\s+/g, " ");

const make = {
  1() {
    const root = $(".v1"), s = { name: FIRST, rent: 35 }, tag = $(".tag", root), wide = () => innerWidth >= 900;
    const room = studio($(".stage", root), { ink: "#17150f", quilt: 0xff5a36, seat: 0xff5a36, wood: ["#efe3cf", "#e8dac3", "#f4eada"], most: MOST, pad: (w, h) => (wide() ? { l: w * .38, r: 70, t: 64, b: 170 } : { l: 16, r: 16, t: 30, b: 4 }), tag: (x, y, w) => { const half = tag.offsetWidth / 2 + 8; tag.style.left = `${Math.max(half, Math.min(w - half, x))}px`; tag.style.top = `${$(".stage", root).offsetTop + Math.max(18, y - 20)}px`; } });
    window.room1 = room; names($(".names", root), (name) => { s.name = name; show(); }); $("#rent1").oninput = (e) => { s.rent = +e.target.value; show(); };
    function show() {
      const b = at(s.name, s.rent), o = rival(s.name, s.rent), other = at(o, s.rent); room.set(b?.area ?? other.area, other.area, s.name, b ? `${b.pyeong}평` : "아직 몰라요", !!b); tag.textContent = `${o} ${other.pyeong}평`; press($(".names", root), s.name); $("output", root).textContent = `${s.rent}만 원`; $("#rent1").style.setProperty("--at", (s.rent - 30) / 40);
      $$(".names button", root).forEach((q) => q.classList.toggle("none", !at(q.dataset.name, s.rent))); $(".line", root).textContent = versus(s.name, s.rent); $(".basis", root).textContent = basis(s.name, s.rent) + " 모양은 계약에 없어서 네모로 그렸어요."; more();
    }
    function more() {
      const by = data.places.find((p) => p.name === s.name).by.filter(Boolean), [a, z] = [by[0], by.at(-1)], d = round(z.pyeong - a.pyeong), M = 5.55; $("h2", root).textContent = `${s.name}은 월세를 ${z.rent - a.rent}만 원 더 내도 방이 ${d === 0 ? "그대로예요" : `${Math.abs(d)}평 ${d > 0 ? "넓어져요" : "좁아져요"}`}`;
      $(".built", root).textContent = `보증금 1,000만 원에 월세 ${a.rent}만 원인 방은 ${a.pyeong}평이고 ${a.built}년쯤 지었어요. ${z.rent}만 원인 방은 ${z.pyeong}평이고 ${z.built}년쯤 지었어요. 신고된 단독, 다가구 계약의 가운데 값이에요.`;
      const sq = (b, c) => { const q = Math.sqrt(b.area); return `<rect class="${c}" x="0" y="${M - q}" width="${q}" height="${q}"/>`; }, [A, Z] = [a, z].map((b) => Math.sqrt(b.area)), low = Math.min(A, Z), high = Math.max(A, Z), [L, B] = A <= Z ? [a, z] : [z, a];
      $(".nest", root).setAttribute("viewBox", `-.05 ${M - high - .5} 5.6 ${high + .55}`); $(".nest", root).setAttribute("aria-label", `${a.rent}만 원 방 ${a.pyeong}평, ${z.rent}만 원 방 ${z.pyeong}평`); $(".nest", root).innerHTML = svg(sq(B, "out") + sq(L, "in") + `<text x="${low - .2}" y="${M - .25}" text-anchor="end" class="n">${L.pyeong}평</text><text x="${low - .2}" y="${M - 1.12}" text-anchor="end">월세 ${L.rent}만 원</text><text x="0" y="${M - high - .16}">월세 ${B.rent}만 원 ${B.pyeong}평</text>`);
    }
    show();
  },
  2() {
    const root = $(".v2"), P = [[-2, -2.1], [2, -2.1], [2, 1], [.9, 1], [.9, 2.1], [-2, 2.1]], eye = [.05, .1], RAD = Math.PI / 180, mine = Math.abs(P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return s + x * v - u * y; }, 0)) / 2, minePy = round(mine / PY), Y = (p) => `${p[0].toFixed(3)},${(-p[1]).toFixed(3)}`;
    const cam = inside($(".phone canvas", root), P, eye, true), plan = $(".plan", root), START = -40;
    /** 선 자리에서 deg 쪽으로 본 벽의 점. 0도는 앞, 오른쪽으로 돈다. */
    const hit = (deg) => { const d = [Math.sin(deg * RAD), Math.cos(deg * RAD)]; let best = 9; P.forEach((a, i) => { const b = P[(i + 1) % P.length], e = [b[0] - a[0], b[1] - a[1]], den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-9) return; const q = [a[0] - eye[0], a[1] - eye[1]], t = (q[0] * e[1] - q[1] * e[0]) / den, u = (q[0] * d[1] - q[1] * d[0]) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t; }); return [eye[0] + d[0] * best, eye[1] + d[1] * best]; };
    const turnOf = (p) => (((Math.atan2(p[0] - eye[0], p[1] - eye[1]) / RAD - START) % 360) + 360) % 360, corners = P.map((p) => ({ p, a: turnOf(p) })), walls = P.map((p, i) => { const q = P[(i + 1) % P.length], a = turnOf(p), b = turnOf(q); return { mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], len: Math.hypot(q[0] - p[0], q[1] - p[1]), flat: p[1] === q[1], done: Math.abs(a - b) > 180 ? 360 : Math.max(a, b) }; });
    const seen = (to, from = 0) => [...Array.from({ length: Math.max(1, Math.ceil((to - from) / 2)) + 1 }, (_, i) => Math.min(to, from + i * 2)).map((a) => ({ p: hit(a + START), a })), ...corners.filter((c) => c.a > from && c.a < to)].sort((a, b) => a.a - b.a).map((q) => Y(q.p)).join(" ");
    const label = ({ mid: [x, y], len, flat }, o = .3) => { const out = flat ? [0, Math.sign(y) * o] : [Math.sign(x) * o, 0], X = x + out[0], Z = flat ? -(y + out[1]) : x < 0 ? -.95 : .3; return `<text class="len" x="${X}" y="${Z}" ${flat ? "" : `transform="rotate(${x > 0 ? 90 : -90} ${X} ${Z})"`} dominant-baseline="central" text-anchor="middle">${len.toFixed(1)}m</text>`; };
    const holes = '<path class="win" d="M-1.5 -2.1H.1"/><path class="door" d="M2 1.8V.9M2 .9L1.1 .9A.9 .9 0 0 0 2 1.8"/>', things = '<path class="thing" d="M-1.9 .02h1.1v2h-1.1zM-1.67 .14h.64v.34h-.64z"/>';
    const box = (area) => { const s = Math.sqrt(area), mid = [0, 0]; return `<rect class="there" x="${mid[0] - s / 2}" y="${mid[1] - s / 2}" width="${s}" height="${s}"/>`; }, whole = `<polygon class="floor" points="${P.map(Y).join(" ")}"/>${things}<polygon class="wall" points="${P.map(Y).join(" ")}"/>${holes}`;
    const near = at(FIRST, 35); let turn = 0, auto = !still, held = null, prev = 0, wait = 0;
    function draw() {
      const over = turn >= 360, t = turn; root.classList.toggle("over", over); cam.look(turn + START);
      plan.innerHTML = svg(over ? box(near.area) + whole + walls.filter((w) => w.len > 1.5).map((w) => label(w, -.32)).join("") + `<text class="on" x="1.54" y="-1.72" text-anchor="middle">${FIRST}</text><text class="on" x="1.54" y="-1.36" text-anchor="middle">${near.pyeong}평</text>` : `<polygon class="floor" points="${Y(eye)} ${seen(t)}"/><polygon class="cone" points="${Y(eye)} ${seen(t, Math.max(0, t - 48))}"/><polyline class="wall" points="${seen(t)}"/>${walls.filter((w) => w.done < t && w.len > 1.5).map((w) => label(w)).join("")}`);
      const n = walls.filter((w) => w.done <= t).length; $(".now b", root).textContent = over ? `${FIRST}으로 가면 ${round(near.pyeong - minePy)}평 넓어져요` : n ? `벽 ${n}개를 찾았어요` : "벽을 찾고 있어요"; $(".now span", root).textContent = over ? `${FIRST} ${near.pyeong}평. 보증금 1,000만 원에 월세 35만 원쯤으로 신고된 단독, 다가구 ${near.n}건의 가운데 크기예요. 부엌과 화장실도 들어간 넓이예요.` : "좌우로 밀면 직접 돌려 볼 수 있어요. 예시 방이에요."; $(".big b", root).textContent = `${minePy}평`;
    }
    const pad = $(".turn", root); pad.onpointerdown = (e) => { held = [e.clientX, turn >= 360 ? 0 : turn]; auto = false; pad.setPointerCapture(e.pointerId); }; pad.onpointermove = (e) => { if (!held) return; turn = Math.max(0, Math.min(360, held[1] + (e.clientX - held[0]) * 1.1)); draw(); }; pad.onpointerup = pad.onpointercancel = () => { held = null; if (turn < 360) auto = !still; };
    window.turn2 = (deg) => { auto = false; turn = deg; draw(); }; if (still) turn = 360; draw();
    if (!still) requestAnimationFrame(function go(now) { const dt = Math.min(60, now - prev); prev = now; if (auto && root.offsetParent !== null && (wait += dt) > 500 && turn < 360) { turn = Math.min(360, turn + dt * .045); draw(); } requestAnimationFrame(go); });
    const s = { name: "화곡동", rent: 35 }; names($(".names", root), (name) => { s.name = name; show(); }); stepper($(".step", root), () => s.rent, (r) => { s.rent = r; show(); });
    function show() { const b = at(s.name, s.rent), d = b && round(b.pyeong - minePy), q = b ? Math.sqrt(b.area) : 0; press($(".names", root), s.name); $$(".names button", root).forEach((e) => e.classList.toggle("none", !at(e.dataset.name, s.rent))); $(".after h2", root).textContent = b ? `예시 방에서 ${s.name}으로 가면 ${d === 0 ? "크기가 같아요" : `${Math.abs(d)}평 ${d > 0 ? "넓어져요" : "좁아져요"}`}` : `${s.name}은 이 월세로 신고된 계약이 적어요`; $(".after .basis", root).textContent = basis(s.name, s.rent);
      $(".lap", root).setAttribute("aria-label", `예시 방 ${minePy}평${b ? `, ${s.name} ${b.pyeong}평` : ""}`); $(".lap", root).innerHTML = svg(`${b ? `<g style="transform:scale(${q / 4})" class="grow"><rect class="there" x="-2" y="-2" width="4" height="4"/></g>` : ""}${whole}<text class="mine" x=".55" y=".35" text-anchor="middle">${minePy}평</text>${b ? `<text class="far" x="${-q / 2}" y="${-q / 2 - .1}">${s.name} ${b.pyeong}평</text>` : ""}`); }
    show();
  },
  3() {
    const root = $(".v3"), s = { name: FIRST, rent: 45 }, floors = $(".floors", root), mq = matchMedia("(min-width: 900px)");
    // 한 층에 넓은 방과 좁은 방을 섞어 층마다 폭이 넘치지 않게 한다
    const PLAN = { 2: ["수유동 화곡동", "면목동 신길동", "화양동 구로동", "독산동 대림동", "사당동 자양동", "봉천동 신림동"], 3: ["수유동 화곡동 화양동", "면목동 신길동 자양동", "사당동 독산동 구로동", "봉천동 신림동 대림동"] };
    const W = "#fff", K = "#2a2320", R = "#d9472b", G = "#2f8f63", B = "#3f7fbf", O = "#e9b949", D = "#b98a5a";
    // 가구는 m 단위로 그린다. 바닥이 y=0, 위가 -
    const person = (c) => `<g transform="translate(0 0)"><circle cx=".25" cy="-1.55" r=".14" fill="#e8b892"/><path d="M.11 -1.58a.14.14 0 0 1 .28 0l-.02 -.02q-.12-.06-.24 0z" fill="${K}"/><path d="M.06 -.78v-.42q0-.17.19-.17t.19.17v.42z" fill="${c}"/><path d="M.09 -.78h.32l-.02.78h-.11l-.03-.6-.03.6h-.11z" fill="${K}"/></g>`;
    const bedOf = (c) => `<path d="M0 0v-.62h.07v.24h1.93v.38h-.07v-.12H.07V0z" fill="${D}"/><path d="M.09 -.38h1.88v-.14q0-.04-.05-.04H.09z" fill="${W}"/><path d="M.62 -.38h1.36v-.17q0-.06-.07-.06H.62z" fill="${c}"/><rect x=".12" y="-.66" width=".42" height=".12" rx=".05" fill="${W}" stroke="#cfcac0" stroke-width=".015"/>`;
    const LEFT = [bedOf(R), bedOf(B), `<rect x=".02" y="-.16" width="1.9" height=".16" rx=".04" fill="${W}" stroke="#cfcac0" stroke-width=".02"/><path d="M.6 -.16h1.32v-.05q0-.05-.05-.05H.6z" fill="${G}"/><rect x=".07" y="-.27" width=".42" height=".11" rx=".05" fill="${O}"/>`, bedOf(O)];
    const RIGHT = [[.6, `<rect x="0" y="-1.55" width=".58" height="1.55" rx=".04" fill="#eef1f1" stroke="#c9cfcf" stroke-width=".02"/><path d="M0 -.98h.58M.08 -1.2v.14M.08 -.9v.22" stroke="#9aa3a3" stroke-width=".025"/>`], [.95, `<path d="M.05 0v-1.5h.85V0M0 0h.14M.82 0h.14" fill="none" stroke="${K}" stroke-width=".035"/><path d="M.14 -1.48h.17v.72h-.17z" fill="${B}"/><path d="M.35 -1.48h.17v.85h-.17z" fill="${R}"/><path d="M.56 -1.48h.17v.62h-.17z" fill="${O}"/>`], [.8, `<rect x="0" y="-1.3" width=".78" height="1.3" fill="${D}"/><path d="M.05 -1.25h.68v.36h-.68zM.05 -.84h.68v.36h-.68zM.05 -.43h.68v.36h-.68z" fill="#8d6339"/><path d="M.1 -.89v-.27h.09v.27zM.21 -.89v-.31h.08v.31zM.4 -.48v-.27h.1v.27z" fill="${R}"/><path d="M.31 -.89v-.24h.1v.24zM.1 -.48v-.3h.08v.3zM.52 -.48v-.24h.09v.24z" fill="${W}"/><path d="M.12 -.07v-.24h.24v.24z" fill="${G}"/>`], [1.05, `<path d="M0 -.76h1.02v.05H0zM.05 -.71h.04V0h-.04zM.93 -.71h.04V0h-.04z" fill="${K}"/><rect x=".32" y="-1.2" width=".5" height=".33" rx=".02" fill="${K}"/><path d="M.55 -.87h.04v.11h-.04z" fill="${K}"/><path d="M.14 -.76v-.12h.1v.12z" fill="${R}"/>`]];
    const art = (w, html, c) => `<svg class="${c}" viewBox="0 -1.7 ${w} 1.7" style="width:calc(var(--m)*${w})" aria-hidden="true">${html}</svg>`;
    const unit = (name) => { const i = data.places.findIndex((p) => p.name === name), [w, right] = RIGHT[i % 4]; return `<button class="unit" data-name="${name}"><span class="pane"></span><span class="t"><i>${name}</i><b></b></span>${art(2, LEFT[(i * 3 + (i >> 2)) % 4], "l")}${art(w, right, "r")}${art(.5, person([B, R, G, O][i % 4]), "who")}<span class="shut"></span></button>`; };
    function build() { floors.innerHTML = PLAN[mq.matches ? 3 : 2].map((f) => `<div class="floor">${f.split(" ").map(unit).join('<span class="core"></span>')}</div>`).join(""); $$(".unit", floors).forEach((b) => { b.onclick = () => { s.name = b.dataset.name; show(); }; }); show(); }
    function show() {
      $$(".unit", floors).forEach((b) => { const v = at(b.dataset.name, s.rent); b.style.setProperty("--a", v?.area ?? 18); b.classList.toggle("none", !v); $("b", b).textContent = v ? `${v.pyeong}평` : "계약이 적어요"; }); press(floors, s.name);
      const b = at(s.name, s.rent), o = rival(s.name, s.rent), other = at(o, s.rent); $(".line", root).textContent = versus(s.name, s.rent); $(".basis", root).textContent = basis(s.name, s.rent);
      const big = (n, v) => `<div class="unit wide" style="--a:${v.area}"><span class="pane"></span><span class="t"><i>${n}</i><b>${v.pyeong}평</b></span>${art(2, LEFT[0], "l")}${art(RIGHT[3][0], RIGHT[3][1], "r")}${art(.5, person(n === FIRST ? B : R), "who")}</div>`, said = (n) => data.places.find((p) => p.name === n).said;
      $(".after h2", root).textContent = "침대를 놓고 남는 자리를 보세요"; $(".pair", root).innerHTML = (b ? big(s.name, b) : "") + big(o, other); $(".after .more p", root).textContent = `AI에게 자취하기 좋은 동네를 물었더니 답 ${data.answers}개 중 ${said(s.name)}개가 ${s.name}, ${said(o)}개가 ${o}을 말했어요. 보증금 1,000만 원에 월세 ${s.rent}만 원쯤으로 신고된 단독, 다가구 계약의 가운데 크기예요.`;
    }
    mq.onchange = build; stepper($(".sign", root), () => s.rent, (r) => { s.rent = r; show(); }); build();
  },
};
const made = {};
function go(v) { document.body.dataset.v = v; $$(".after").forEach((e) => { e.id = e.closest(`.v${v}`) ? "next" : ""; });$$(".pick button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.to === v))); if (!made[v]) { made[v] = true; make[v](); } scrollTo(0, 0); }
const asked = new URLSearchParams(location.search).get("v"); go(["1", "2", "3"].includes(asked) ? asked : "1");
$$(".pick button").forEach((b) => { b.onclick = () => { history.replaceState(null, "", `?v=${b.dataset.to}`); go(b.dataset.to); }; });
document.body.dataset.ready = "1";
