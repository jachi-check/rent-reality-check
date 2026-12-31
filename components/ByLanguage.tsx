"use client";

import { usePathname } from "next/navigation";

/** 영어 화면에서만 머리와 꼬리를 영어로 바꾼다. shortcut: html의 lang은 ko로 남고 영어 화면마다 lang="en"인 칸으로 감싼다. 언어별 루트 레이아웃은 본 앱의 파일을 모두 옮겨야 해서, 본 앱을 더 덮지 않게 되면 나눈다. */
export const ByLanguage = ({ en, children }: { en: React.ReactNode; children: React.ReactNode }) => (/^\/en(\/|$)/.test(usePathname()) ? en : children);
