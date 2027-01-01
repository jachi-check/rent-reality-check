"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="in">
      <h1 className="page-title">화면을 그리다가 멈췄어요</h1>
      <p className="read">적어 둔 방과 남겨 둔 방은 이 브라우저에 그대로 있어요.</p>
      <div className="first-act"><button type="button" className="pick main" onClick={() => retry()}>다시 열기</button></div>
    </div>
  );
}
