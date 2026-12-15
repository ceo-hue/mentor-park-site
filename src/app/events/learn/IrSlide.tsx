import d from "./irSlide.module.css";

const sections = [
  "Opening", "Problem", "Solution", "Traction", "Market size", "Competition",
  "Business model", "Team", "Milestones", "Use of funds", "Contact",
];

export const photoSlides = [0, 1, 7, 10];

function Mark() {
  return <svg width="34" height="24" viewBox="0 0 34 24" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
    <g transform="rotate(-21 17 12)"><circle cx="17" cy="12" r="10"/><ellipse cx="17" cy="12" rx="16.5" ry="4.7"/></g>
  </svg>;
}

function Solution() {
  return <div className={d.paths}>
    <svg viewBox="0 0 880 244" fill="none" strokeWidth="4" aria-hidden="true">
      <path d="M84 122C180 122 165 39 250 39H640C723 39 705 122 796 122" stroke="#73819b" strokeDasharray="9 7"/>
      <path d="M84 122C180 122 165 205 250 205H640C723 205 705 122 796 122" stroke="#2655ff"/>
      <path d="M776 109l20 13-20 13" stroke="#2655ff"/>
      <circle cx="84" cy="122" r="11" fill="#132442"/>
      <circle cx="808" cy="122" r="17" stroke="#2655ff"/><circle cx="808" cy="122" r="8" fill="#2655ff"/>
    </svg>
    <span>고객의 상황</span><span>기존 방식</span><span>새로운 방식</span>
    <span>결과 비교</span><b>손실이 생기는 지점</b><b>제품이 바꾼 과정</b>
  </div>;
}

function Evidence() {
  return <div className={d.layers}>
    <svg viewBox="0 0 340 290" fill="none" aria-hidden="true">
      <path d="M18 69v148m300-148v148m-148-82v146" stroke="#a2c9ff" strokeDasharray="3 4"/>
      {["#5ff2da","#8797ff","#a6cfff"].map((color,i)=>
        <g key={color} transform={"translate(0 "+(144-i*72)+")"}>
          <path d="M18 69 170 6l148 63v7l-148 63L18 76Z" fill={color} fillOpacity=".2" stroke={color}/>
          <path d="M18 69l152 63 148-63" stroke={color} strokeWidth="2"/>
          {Array.from({length:13},(_,k)=><path key={k} d={"M"+(18+k*12.65)+" "+(69-k*5.25)+"l148 63"} stroke={color} opacity=".47"/>)}
          <circle cx="318" cy="69" r="4" fill={color}/>
        </g>)}
    </svg>
    <dl>
      <div><dt>관심</dt><dd>누가 체험을 신청했는가</dd></div>
      <div><dt>반복 사용</dt><dd>누가 다시 찾아왔는가</dd></div>
      <div><dt>유료 전환</dt><dd>누가 실제로 결제했는가</dd></div>
    </dl>
  </div>;
}

function Market() {
  return <div className={d.market}>
    <svg viewBox="0 0 360 332" aria-hidden="true">
      <g fill="none" stroke="#95bdff">
        <circle cx="165" cy="166" r="158" fill="#3450c0" fillOpacity=".3"/>
        {Array.from({length:17},(_,n)=>
          <ellipse key={n} cx="165" cy="166" rx="158" ry="71" transform={"rotate("+n*10+" 165 166)"} opacity=".27"/>)}
        <circle cx="165" cy="214" r="110" fill="#203895" stroke="#b6adff" strokeWidth="2"/>
        {Array.from({length:15},(_,n)=>
          <ellipse key={n} cx="165" cy="214" rx="110" ry="45" transform={"rotate("+n*12+" 165 214)"} stroke="#c1b3ff" opacity=".4"/>)}
        <circle cx="165" cy="271" r="53" fill="#74efd7" stroke="white" strokeWidth="2"/>
      </g>
    </svg>
    <dl>
      <div><dt>TAM</dt><dd>같은 수요가 있는 전체 시장</dd></div>
      <div><dt>SAM</dt><dd>현재 제품으로 접근할 수 있는 시장</dd></div>
      <div><dt>SOM</dt><dd>목표 기간에 확보 가능한 시장</dd></div>
    </dl>
  </div>;
}

function Competition() {
  return <table className={d.comparison}>
    <thead><tr><th>판단 기준</th><th>기존 대안</th><th>우리 제품</th></tr></thead>
    <tbody>
      <tr><th>총비용</th><td>현재 쓰는 비용</td><td>전환 비용을 포함한 금액</td></tr>
      <tr><th>소요 시간</th><td>기존 절차에 걸린 시간</td><td>같은 일을 끝내는 시간</td></tr>
      <tr><th>결과의 품질</th><td>현재 충족하는 요건</td><td>새로 충족하는 요건</td></tr>
    </tbody>
  </table>;
}

function BusinessModel() {
  return <div className={d.model}>
    <svg viewBox="0 0 860 246" fill="none" strokeWidth="3" aria-hidden="true">
      <path d="M190 98C314 8 550 8 674 98m-8-24 8 24-25-1" stroke="#84fbe1"/>
      <path d="M674 150C550 240 314 240 190 150m8 24-8-24 25 1" stroke="#bac4ff"/>
    </svg>
    <strong>기업</strong>
    <div><b>제품과 서비스</b><span>제공하는 가치와 받는 대가</span><b>이용료 · 구매 대금</b></div>
    <strong>고객</strong>
  </div>;
}

function Milestones() {
  return <ol className={d.timeline}>
    {[
      ["현재","출발점","무엇을 확인했는가"],
      ["단기","다음 목표","무엇을 달성할 것인가"],
      ["중장기","확장 조건","언제 투자를 늘릴 것인가"],
    ].map(([time,title,body])=>
      <li key={time}><small>{time}</small><b>{title}</b><span>{body}</span></li>)}
  </ol>;
}

function Funds() {
  return <div className={d.funds}>
    <svg viewBox="0 0 880 255" fill="none" aria-hidden="true">
      {Array.from({length:20},(_,n)=><g key={n} opacity={.3+n*.029}>
        {[-1,0,1].map((a,i)=>
          <path key={i} d={"M105 "+(118+n)+" C250 "+(118+n)+" 219 "+(118+a*86+n)+" 372 "+(118+a*86+n)+" H500 C653 "+(118+a*86+n)+" 617 "+(118+n)+" 775 "+(118+n)}
            stroke={["#a799fd","#86cfff","#6df6da"][i]} />)}
      </g>)}
    </svg>
    <b>투자 요청액</b>
    <div><span>연구 개발</span><span>고객 확보</span><span>인력 채용</span></div>
    <b>목표 성과</b>
  </div>;
}

function Content({index}:{index:number}) {
  switch(index) {
    case 0: return <p className={d.oneLine}>목표 고객<i/>해결 방법<i/>고객이 얻는 결과</p>;
    case 1: return <dl className={d.problem}>
      <div><dt>상황</dt><dd>언제 문제가 생기는가</dd></div>
      <div><dt>대안</dt><dd>지금은 어떻게 대처하는가</dd></div>
      <div><dt>손실</dt><dd>무엇을 얼마나 자주 잃는가</dd></div>
    </dl>;
    case 2: return <><Solution/><p>같은 조건에서 시간, 비용, 품질의 변화를 비교합니다.</p></>;
    case 3: return <><Evidence/><p>관찰 기간과 전체 대상 수를 밝히면 반응의 크기를 읽을 수 있습니다.</p></>;
    case 4: return <><Market/><p>연간 매출 규모　=　목표 고객 수　×　고객당 연간 매출</p></>;
    case 5: return <><Competition/><p>고객이 전환 비용을 감수할 만큼 중요한 차이는 무엇인가?</p></>;
    case 6: return <><BusinessModel/><p>건당 공헌이익　=　건당 매출　−　건당 변동비</p></>;
    case 7: return <ol className={d.roles}>
      <li><b>과제</b>무엇을 해결해야 하는가</li>
      <li><b>책임</b>누가 실행을 맡는가</li>
      <li><b>경험</b>어떤 성과로 입증했는가</li>
    </ol>;
    case 8: return <><Milestones/><p>향후 3~5년의 목표와 각 단계에서 확인할 지표를 연결합니다.</p></>;
    case 9: return <><Funds/><p>사용처마다 예산과 기간, 성과를 확인할 지표를 연결합니다.</p></>;
    case 10: return <div className={d.contact}><strong>후속 미팅에서 확인할 내용</strong><span>담당자 이름　/　이메일　/　전화번호</span></div>;
  }
}

export function IrSlide({index,title}:{index:number;title:string}) {
  return <div className={d.slide} key={index} data-slide={index}>
    <div className={d.folio}>
      <Mark/> <span>IR</span> <i/> {sections[index]}
      <b>{String(index).padStart(2,"0")}</b>
    </div>
    <h2>{title}</h2>
    <Content index={index}/>
  </div>;
}
