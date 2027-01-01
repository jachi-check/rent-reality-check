import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { ByLanguage } from "../components/ByLanguage.tsx";
import { EnglishFooter, EnglishHeader } from "../components/EnglishFrame.tsx";
import { SITE_NAME, SITE_URL } from "../lib/site-info.ts";
import "./site.css";

const font = localFont({ src: "./fonts/JachiSans.woff2", variable: "--font", weight: "400 800", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} | 내 방 크기면 동네마다 월세가 얼마일까`, template: `%s | ${SITE_NAME}` },
  description: "방 크기를 정하거나 휴대폰으로 방을 찍으면, 그 크기의 방이 서울 동네마다 월세 얼마에 계약됐는지 보여 줘요. AI가 추천한 동네와 AI가 말한 월세를 신고된 계약에 대 봐요.",
  openGraph: { siteName: SITE_NAME, locale: "ko_KR", type: "website" },
};
export const viewport: Viewport = { themeColor: "#ffd21f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={font.variable}>
      <body>
        <ByLanguage en={<EnglishHeader />}>
        <header className="top">
          <div className="in">
            <Link href="/" className="name">{SITE_NAME}</Link>
            <nav aria-label="주요 메뉴">
              <Link href="/q/realestate-best-general">AI가 말한 월세</Link>
              <Link href="/n">동네</Link>
              <Link href="/how">계산 방법</Link>
              <a href="/en" lang="en">English</a>
            </nav>
          </div>
        </header>
        </ByLanguage>
        <main>{children}</main>
        <ByLanguage en={<EnglishFooter />}>
        <footer className="foot">
          <div className="in">
            <p>AI 답의 출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>. 순위가 아니라 AI가 쓴 문장을 옮겼고, 많이 나온 동네가 좋은 동네라는 뜻은 아니에요.</p>
            <p>계약의 출처: <a href="https://data.seoul.go.kr/dataList/OA-21276/S/1/datasetView.do">서울특별시 공공데이터, 서울시 부동산 전월세가 정보</a>(공공누리 제1유형).</p>
            <p>신고된 계약만 세므로 실제 매물과 다를 수 있어요. 계약 전에 등기부등본과 관리비를 직접 확인해 주세요.</p>
            <p>이 사이트의 코드: <a href="https://github.com/jachi-check/rent-reality-check">GitHub 저장소</a>. 누구나 가져다 고쳐 쓸 수 있어요.</p>
          </div>
        </footer>
        </ByLanguage>
      </body>
    </html>
  );
}
