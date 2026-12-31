import { useMemo } from "react";
import { type KeptRoom, readKept, writeKept } from "../lib/scan/kept.ts";
import { storedText } from "./useStored.ts";

const { read, write, useText, isSaved } = storedText("jachi-scans");

/** 찍어서 남겨 둔 방. 고칠 때마다 저장된 것을 다시 읽어 다른 탭에서 남긴 방을 지우지 않는다. */
export function useKept() {
  const text = useText();
  const rooms = useMemo(() => readKept(text), [text]);
  return { rooms, change: (edit: (now: KeptRoom[]) => KeptRoom[]) => write(writeKept(edit(readKept(read())))), isSaved: isSaved() };
}
