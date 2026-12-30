"use client";

import { usePathname } from "next/navigation";

/** 영어 화면에서만 머리와 꼬리를 영어로 바꾼다. shortcut: html의 lang은 ko로 남는다. 영어 화면이 여럿이 되면 루트 레이아웃을 언어별로 나눈다. */
export const ByLanguage = ({ en, children }: { en: React.ReactNode; children: React.ReactNode }) => (usePathname() === "/en" ? en : children);
