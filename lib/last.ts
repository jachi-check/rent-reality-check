import { readShared } from "./size.ts";

/** 재던 돈과 동네. 다른 화면에 다녀와도 남게 이 탭에만 적어 둔다. 저장을 막은 브라우저에서는 처음 화면으로 돌아간다. 동네 이름이 언어마다 달라서 key를 나눠 쓴다. */
export function recall(key: string) {
  try {
    return readShared(sessionStorage.getItem(key) ?? "");
  } catch {
    return null;
  }
}
export function remember(key: string, hash: string) {
  try {
    sessionStorage.setItem(key, hash);
  } catch {}
}
