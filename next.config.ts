import type { NextConfig } from "next";

const config: NextConfig = {
  // 방 찍기의 AI가 여러 스레드로 돌려면 두 헤더가 필요하다. 다른 화면에 걸면 바깥 그림과 영상이 막히므로 여기만 건다
  headers: () => [{ source: "/scan", headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "Cross-Origin-Embedder-Policy", value: "require-corp" }] }],
};
export default config;
