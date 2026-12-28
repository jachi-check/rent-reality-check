import assert from "node:assert/strict";
import { test } from "node:test";
import { type Axes, rotation } from "../lib/lay.ts";
import { edgesOf, fitLens, type Still } from "../lib/lens.ts";

const W = 90, H = 160;
/** 사방이 밝기가 제각각인 네모로 덮인 곳(seed가 다르면 네모 크기도 다르다)에서, 초점 거리가 긴 쪽의 lens배인 카메라로 axes 쪽을 본 화면 */
function shot(axes: Axes, lens: number, seed = 1, contrast = 90): Still {
  const data = new Uint8ClampedArray(W * H * 4), f = lens * H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [dx, dy] = [(x + 0.5 - W / 2) / f, (H / 2 - y - 0.5) / f];
    const [e, n, up] = [0, 1, 2].map((i) => axes.right[i]! * dx + axes.up[i]! * dy + axes.ahead[i]!) as [number, number, number];
    const turn = Math.atan2(e, n) * (6 + seed), rise = Math.atan2(up, Math.hypot(e, n)) * (8 + seed * 0.7);
    const cell = Math.sin((Math.floor(turn + Math.floor(rise) * 0.37) * 12.9898 + Math.floor(rise) * 78.233) * seed) * 43758.5453;
    data.set([1, 1, 1].map(() => 110 + contrast * (cell - Math.floor(cell) - 0.5)), (y * W + x) * 4);
  }
  return { edges: edgesOf({ data, width: W, height: H }), w: W, h: H, axes };
}
const look = (up: number, alpha = 40, gamma = 0) => rotation(alpha, 90 + up, gamma);
const near = (got: number | null, lens: number) => assert.ok(got && Math.abs(got / lens - 1) < 0.05, `${lens} → ${got}`);

test("바닥 선에서 천장 선까지 고개를 든 화면들로 카메라 화각을 알아낸다", () => {
  // 0.55는 만든 사람의 휴대폰(긴 쪽 84도), 0.8은 앱이 전에 어림하던 64도
  for (const lens of [0.55, 0.66, 0.8]) near(fitLens(shot(look(-24), lens), shot(look(0), lens), shot(look(20), lens)), lens);
});
test("벽이 가까워 바닥 화면과 천장 화면이 겹치지 않아도 중간 화면으로 이어서 알아낸다", () => {
  for (const lens of [0.55, 0.62, 0.66]) near(fitLens(shot(look(-45), lens), shot(look(-3), lens), shot(look(32), lens)), lens);
  // 화각이 좁은 기기는 중간 화면과도 조금만 겹쳐서 못 알아낼 수 있다. 그래도 틀린 값은 내지 않는다
  for (const lens of [0.72, 0.8]) for (const seed of [1, 1.3, 1.7]) { const got = fitLens(shot(look(-45), lens, seed), shot(look(-3), lens, seed), shot(look(32), lens, seed)); if (got) near(got, lens); }
});
test("움직이는 동안 센서가 늦거나, 그사이 몸이 조금 돌아가도 화각이 같다", () => {
  for (const late of [-8, 5]) near(fitLens(shot(look(-40), 0.66), { ...shot(look(late), 0.66), axes: look(0) }, { ...shot(look(30, 38), 0.66), axes: look(30) }), 0.66);
});
test("민무늬 벽이거나 서로 다른 곳을 찍은 화면이면 화각을 내지 않는다", () => {
  assert.equal(fitLens(shot(look(-24), 0.66, 1, 0), shot(look(0), 0.66, 1, 0), shot(look(20), 0.66, 1, 0)), null);
  for (const seed of [2, 3, 5]) assert.equal(fitLens(shot(look(-24), 0.66, 1), shot(look(0), 0.66, seed), shot(look(20), 0.66, seed + 5)), null);
});
