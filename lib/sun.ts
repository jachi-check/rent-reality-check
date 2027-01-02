const RAD = Math.PI / 180;
/** 서울시청 언저리의 북위와 동경(도), 세계 표준시보다 빠른 시간. */
const LATITUDE = 37.55, LONGITUDE = 126.98, ZONE = 9;
/** 이보다 낮은 해(도)는 앞 건물이나 산에 가린다고 본다. */
export const LOW = 5;
/** 창 정면에서 옆으로 이보다 비껴 난 해(도)는 벽 두께와 창틀에 걸려 방 안까지 거의 못 든다고 본다. */
export const ASIDE = 75;
/** 시각을 훑는 간격(분) */
const STEP = 10;

/** 그날 그 시각(한국 시각, 자정부터 잰 분)에 서울에서 해가 있는 쪽(진짜 북쪽에서 시계 방향으로 잰 도)과 높이(도). NOAA의 근사식이고, 해마다 조금씩 달라도 0.7도 안쪽으로 맞는다. */
export function sunAt(month: number, day: number, minute: number): { azimuth: number; height: number } {
  // 한 해의 어디쯤인지(라디안). 윤년도 평년처럼 센다
  const year = ((2 * Math.PI) / 365) * ((Date.UTC(2027, month - 1, day) - Date.UTC(2027, 0, 1)) / 86_400_000 + (minute / 60 - 12) / 24);
  const [s1, c1, s2, c2, s3, c3] = [1, 2, 3].flatMap((n) => [Math.sin(n * year), Math.cos(n * year)]) as [number, number, number, number, number, number];
  /** 해시계가 시계보다 빠른 분 */
  const ahead = 229.18 * (0.000075 + 0.001868 * c1 - 0.032077 * s1 - 0.014615 * c2 - 0.040849 * s2);
  /** 해가 적도에서 북쪽으로 올라간 각도와, 남쪽 하늘 한가운데에서 서쪽으로 간 각도(라디안) */
  const north = 0.006918 - 0.399912 * c1 + 0.070257 * s1 - 0.006758 * c2 + 0.000907 * s2 - 0.002697 * c3 + 0.00148 * s3;
  const west = ((minute + ahead + 4 * LONGITUDE - 60 * ZONE) / 4 - 180) * RAD;
  const [sl, cl, sn, cn] = [Math.sin(LATITUDE * RAD), Math.cos(LATITUDE * RAD), Math.sin(north), Math.cos(north)];
  return {
    azimuth: (Math.atan2(-Math.sin(west) * cn, sn * cl - cn * sl * Math.cos(west)) / RAD + 360) % 360,
    height: Math.asin(sl * sn + cl * cn * Math.cos(west)) / RAD,
  };
}

/** 해가 창으로 바로 드는 동안. 한국 시각이고 자정부터 잰 분이다. */
export type Sunlight = { from: number; to: number };
/** facing(진짜 북쪽에서 시계 방향으로 잰 도)을 보는 창에 그 달 15일의 해가 바로 드는 동안들. 앞 건물과 날씨는 모른다. */
export function sunlightIn(facing: number, month: number): Sunlight[] {
  const spans: Sunlight[] = [];
  for (let at = 0; at < 24 * 60; at += STEP) {
    const { azimuth, height } = sunAt(month, 15, at);
    if (height <= LOW || Math.abs(((azimuth - facing + 540) % 360) - 180) >= ASIDE) continue;
    const last = spans.at(-1);
    if (last?.to === at - STEP) last.to = at;
    else spans.push({ from: at, to: at });
  }
  return spans.filter(({ from, to }) => to > from);
}

/** 0도부터 45도마다 */
export const SIDES = ["북쪽", "북동쪽", "동쪽", "남동쪽", "남쪽", "남서쪽", "서쪽", "북서쪽"] as const;
/** 진짜 북쪽에서 시계 방향으로 잰 도(0~360)의 이름 */
export const sideOf = (facing: number) => SIDES[Math.round(facing / 45) % 8]!;
