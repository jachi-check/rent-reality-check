import { useState } from "react";
import type { NextWords } from "../lib/questions.ts";

/** 글을 복사하는 단추. 옆에 둘 단추는 children으로 받는다. 복사가 막힌 브라우저에서는 글을 펼쳐 준다. */
export function CopyMessage({ words, message, children }: { words: NextWords; message: string; children?: React.ReactNode }) {
  const [copied, setCopied] = useState<"yes" | "blocked" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("yes");
    } catch {
      setCopied("blocked");
    }
  }
  return (
    <>
      <div className="picks no-print">
        <button type="button" className="pick" onClick={copy}>{words.copy}</button>
        {children}
      </div>
      <p className="no-print" role="status">{copied === "yes" ? words.copied : copied && words.blocked}</p>
      {copied === "blocked" && <textarea className="message no-print" readOnly aria-label={words.letter} rows={9} value={message} onFocus={(e) => e.target.select()} />}
    </>
  );
}
