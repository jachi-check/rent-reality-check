"use client";

import { askEn, NEXT_WORDS_EN } from "../lib/en.ts";
import { CopyMessage } from "./CopyMessage.tsx";

/** 방에서 안 보이는 것을 중개사에게 묻는 글. 읽기는 영어로 읽고, 복사하면 같은 뜻의 한국어가 앞에 붙는다. */
export const AskAgentEn = () => (
  <div className="letter">
    <p>{askEn(null)}</p>
    <CopyMessage words={NEXT_WORDS_EN} message={NEXT_WORDS_EN.message(null)} />
    <p className="note">The copy has the same message in Korean first, so the agent can read it.</p>
  </div>
);
