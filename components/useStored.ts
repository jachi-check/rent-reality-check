import { useSyncExternalStore } from "react";

function subscribe(tell: () => void) {
  addEventListener("storage", tell);
  return () => removeEventListener("storage", tell);
}
/** 이 브라우저의 key 자리에 적어 두는 글. 같은 자리를 쓰는 화면이 함께 바뀐다. */
export function storedText(key: string) {
  /** 저장을 막아 둔 브라우저에서는 화면이 열려 있는 동안만 들고 있는다. */
  let unsaved: string | null = null;
  function read() {
    if (unsaved !== null) return unsaved;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function write(text: string) {
    try {
      localStorage.setItem(key, text);
      unsaved = null;
    } catch {
      unsaved = text;
    }
    // 브라우저는 다른 탭에만 알리므로 이 탭에도 알린다
    dispatchEvent(new Event("storage"));
  }
  return { read, write, useText: () => useSyncExternalStore(subscribe, read, () => null), isSaved: () => unsaved === null };
}
