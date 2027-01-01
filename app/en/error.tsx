"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="in" lang="en">
      <h1 className="page-title">The page stopped while drawing</h1>
      <p className="read">The rooms you saved are still in this browser.</p>
      <div className="first-act"><button type="button" className="pick main" onClick={() => retry()}>Open it again</button></div>
    </div>
  );
}
