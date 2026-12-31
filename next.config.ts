import type { NextConfig } from "next";

const NETWORK = "rent_reality_check";
/** 다른 도메인의 에이전트가 읽어 가는 파일 */
const SHARED = `agent-manifest\\.json|${NETWORK}\\.network\\.json|links\\.json|agent-mcp\\.json`;
const CORS = [{ key: "Access-Control-Allow-Origin", value: "*" }];

/** 방문자가 넣은 모델 키가 있는 화면이라 바깥 스크립트를 막는다. 모델 주소는 방문자가 고르므로 connect-src는 https 전체를 연다. */
const EN_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  // blob:은 내 방에 깔아 본 사진이다
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https: http://localhost:* http://127.0.0.1:*",
  "frame-src 'self' https:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ");

const config: NextConfig = {
  headers: async () => [
    // 방 찍기의 AI가 여러 스레드로 돌려면 두 헤더가 필요하다. 다른 화면에 걸면 바깥 그림과 영상이 막히므로 여기만 건다
    ...["", "/en"].map((base) => ({ source: `${base}/scan`, headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "Cross-Origin-Embedder-Policy", value: "require-corp" }] })),
    ...["", "/en"].map((base) => ({ source: `${base}/:file(${SHARED})`, headers: CORS })),
    { source: "/.well-known/:file(nsdeploy.*)", headers: CORS },
    { source: "/:base*/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
    // next dev는 eval을 써서 이 규칙과 맞지 않는다
    ...(process.env.NODE_ENV === "production" ? [{ source: "/en", headers: [{ key: "Content-Security-Policy", value: EN_CSP }] }] : []),
  ],
  // /en을 제출 주소로 써도 그 아래에서 같은 파일이 나온다. 파일은 public에 한 벌만 둔다
  rewrites: async () => [
    { source: `/en/:file(${SHARED}|site-actions\\.js)`, destination: "/:file" },
    { source: "/en/:folder(bridge|runtime)/:rest*", destination: "/:folder/:rest*" },
  ],
};
export default config;
