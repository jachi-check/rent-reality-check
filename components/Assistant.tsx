"use client";

import { useEffect, useRef, useState } from "react";

/** 고치지 않은 Open Agentic Web 런타임. 묶지 않고 브라우저가 그대로 받게 주소를 변수로 둔다. */
const RUNTIME: string = "/runtime/index.js";
const GREETING = "Ask about a rent in Seoul, in English or Korean. I can show how big a room the same money got in two neighborhoods, and compare a room you saw, or a rent an AI told you, with reported contracts. I can also work out what a month costs with a bigger deposit.";
const STATUS = {
  loading: "Connecting the assistant.",
  needsKey: "To start, open AI model settings and connect an AI provider.",
  ready: "Connected. Pick a question or type your own.",
  failed: "The assistant could not load. The checks on this page still work without it.",
};

/** 런타임과 모델이 글에 섞어 넣는 그림 글자를 지운다. 문장 부호 앞이면 앞 칸도 지운다. */
const GLYPHS = / [\p{Extended_Pictographic}\u{FE0F}\u25CF]+(?=[\s.,!?)]|$)|[\p{Extended_Pictographic}\u{FE0F}\u25CF]+ ?/gu;
function stripGlyphs(root: HTMLElement) {
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode() as Text | null; node; node = texts.nextNode() as Text | null) {
    const plain = node.data.replace(GLYPHS, "");
    if (plain !== node.data) node.data = plain;
  }
}

/** 도우미. 모델 키는 런타임이 이 브라우저에만 두고 고른 모델 주소로만 보낸다. 이 사이트의 서버는 키를 받지 않는다. */
export function Assistant({ questions }: { questions: { label: string; text: string }[] }) {
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [state, setState] = useState<keyof typeof STATUS>("loading");
  const settings = () => root.current!.querySelector<HTMLDetailsElement>(".ns-settings")!;

  useEffect(() => {
    const app = root.current!;
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const { boot } = await import(/* turbopackIgnore: true */ RUNTIME);
        const { engine } = await boot(app, { originUrl: location.origin, sandboxWorkerUrl: "/runtime/sandbox-worker.js" });
        const needsKey = !engine.byokKey;
        // 런타임은 키가 없으면 설정을 펼쳐 둔다. 길어서 접어 두고, 질문을 고르면 편다
        settings().open = false;
        const first = app.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = needsKey ? `${GREETING}\n\n${STATUS.needsKey}` : GREETING;
        app.querySelector("#ns-input")?.setAttribute("aria-label", "Your question");
        stripGlyphs(app);
        new MutationObserver(() => stripGlyphs(app)).observe(app, { subtree: true, childList: true, characterData: true });
        setState(needsKey ? "needsKey" : "ready");
      } catch (error) {
        console.error("Assistant startup failed", error);
        setState("failed");
      }
    })();
  }, []);

  const ask = (question: string) => {
    if (state === "needsKey") settings().open = true;
    const input = root.current!.querySelector<HTMLInputElement>("#ns-input");
    if (!input) return;
    input.value = question;
    input.focus();
  };

  return (
    <>
      <p role="status"><b>{STATUS[state]}</b></p>
      {(state === "ready" || state === "needsKey") && (
        <ul className="picks">
          {questions.map((q) => <li key={q.label}><button type="button" className="pick" onClick={() => ask(q.text)}>{q.label}</button></li>)}
        </ul>
      )}
      {/* 안쪽 칸은 런타임이 채운다. React는 빈 칸으로 두고 다시 그리지 않는다. */}
      <div id="agent-app" ref={root} hidden={state === "failed"}>
        <div className="agent-chat">
          <div data-ns-slot="header" />
          <div data-ns-slot="chat" />
          <div data-ns-slot="agents" />
        </div>
        <details className="agent-settings">
          <summary>AI model settings</summary>
          <div data-ns-slot="settings" />
        </details>
      </div>
    </>
  );
}
