import { useMemo } from "react";
import { readNotebook, writeNotebook, type Notebook } from "../lib/room.ts";
import { storedText } from "./useStored.ts";

const { read, write, useText, isSaved } = storedText("jachi-rooms");

/** 적어 둔 방. 고칠 때마다 저장된 것을 다시 읽어 다른 탭에서 적은 방을 지우지 않는다. */
export function useNotebook(placeNames: ReadonlyMap<string, string>) {
  const text = useText();
  const notebook = useMemo(() => readNotebook(text, placeNames), [text, placeNames]);
  function change(edit: (now: Notebook) => Notebook) {
    const now = readNotebook(read(), placeNames);
    const next = edit(now);
    if (next !== now) write(writeNotebook(next));
  }
  return { notebook, change, kept: isSaved() };
}
