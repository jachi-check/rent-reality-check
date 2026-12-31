export const EnglishHeader = () => (
  <header className="top" lang="en">
    <div className="in">
      <a href="/en" className="name">Rent Reality Check</a>
      <nav aria-label="Main menu">
        <a href="/en#assistant">Assistant</a>
        <a href="/en#counts" className="wide">How it counts</a>
        <a href="/" lang="ko">한국어</a>
      </nav>
    </div>
  </header>
);

export const EnglishFooter = () => (
  <footer className="foot" lang="en">
    <div className="in">
      <p>AI answers. Source: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>. The sentences are copied as the AIs wrote them. A neighborhood that comes up often is not ranked as a better one.</p>
      <p>Contracts. Source: <a href="https://data.seoul.go.kr/dataList/OA-21276/S/1/datasetView.do">Seoul Metropolitan Government public data, Seoul real estate rent information</a> (Korea Open Government License Type 1).</p>
      <p>Only reported contracts are counted, so rooms on the market today can differ. Check the property register and the maintenance fee yourself before you sign.</p>
      <p>Code: <a href="https://github.com/jachi-check/rent-reality-check/tree/english">GitHub repository</a>. You can copy it and change it.</p>
    </div>
  </footer>
);
