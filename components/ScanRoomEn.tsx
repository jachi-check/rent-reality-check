"use client";

import { SCAN_WORDS_EN } from "../lib/en.ts";
import { ScanRoom } from "./ScanRoom.tsx";

/** 영어 화면의 방 찍기. 움직임과 셈은 ScanRoom.tsx 그대로고 말만 바꿔 건넨다. 말에 함수가 있어서 서버 화면에서는 바로 건네지 못한다. */
export const ScanRoomEn = (props: Omit<React.ComponentProps<typeof ScanRoom>, "words">) => <ScanRoom {...props} words={SCAN_WORDS_EN} />;
