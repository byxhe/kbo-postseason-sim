import React from 'react';
import {Trophy} from 'lucide-react';
import {AG,table,winnerOf} from './agdata';

const tint=t=>({'--nat':AG.colors[t]});
const 와과=w=>(w.charCodeAt(w.length-1)-0xac00)%28?'과':'와';

export default function AsianGames({onBack}){
 const now=table(AG.played);
 const {gold,bronze}=AG.closed;
 const day=d=>d.slice(5).replace('-','.');

 return <section className="ag">
  <div className="ag-head">
   <div><span className="overline">ASIAN GAMES 2026</span><h2><Trophy size={19}/> 아시안게임 슈퍼라운드</h2>
    <p>4팀 리그가 끝났습니다. 상위 2팀이 금메달 결정전, 3·4위가 동메달 결정전을 치릅니다.</p></div>
   <button className="ag-back" onClick={onBack}>← KBO 시뮬레이터</button>
  </div>

  <div className="ag-done" role="status">
   <b>{day(gold.date)} {gold.time} 결승 — {gold.away} vs {gold.home}</b>
   <span>동메달 결정전 {bronze.time} · {bronze.away} vs {bronze.home}</span>
   <span>한국은 중국을 <b>9-2</b>로 이겨 2위로 올라갔고, 일본이 대만을 <b>7-3</b>으로 꺾어 3전 전승 1위가 됐습니다.
    승패만으로 갈려 <b>TQB까지 가지 않았습니다</b>.</span>
  </div>

  <table className="ag-table">
   <caption className="sr-only">슈퍼라운드 최종 순위</caption>
   <thead><tr><th>순위</th><th>팀</th><th>승</th><th>패</th><th>득점</th><th>실점</th><th>득실</th></tr></thead>
   <tbody>{now.map(t=><tr key={t.id} className={t.rank<=2?'through':''} style={tint(t.id)}>
    <td><span className={'ag-rank'+(t.rank<=2?' on':'')}>{t.rank}</span></td>
    <th><i/>{t.id}</th><td>{t.w}</td><td>{t.l}</td><td>{t.rs}</td><td>{t.ra}</td>
    <td className={t.rs-t.ra>=0?'plus':'minus'}>{t.rs-t.ra>=0?'+':''}{t.rs-t.ra}</td>
   </tr>)}</tbody>
  </table>
  <p className="ag-note">1·2위는 금메달 결정전, 3·4위는 동메달 결정전으로 갑니다.</p>

  <h3>슈퍼라운드 전 경기</h3>
  <ul className="ag-games">{AG.played.map(g=><li key={g.date+g.away+g.home}>
   <span className="ag-date">{day(g.date)}</span>
   <b style={tint(winnerOf(g))}>{g.away} {g.as}:{g.hs} {g.home}</b>
   <small>{g.carry?'조별리그 승계':'슈퍼라운드'} · {g.park} · {g.end}</small>
  </li>)}</ul>

  <details className="ag-more"><summary>TQB는 왜 필요 없었나</summary>
   <p>승패로 1~4위가 모두 갈렸습니다. <b>TQB = (득점 ÷ 공격 이닝) − (실점 ÷ 수비 이닝)</b>는 승패가 같은 팀이 생겼을 때, <b>그 팀들끼리 치른 경기만</b> 놓고 따지는 기준입니다. 순서는 ① 동률 팀 간 상대전적 ② TQB ③ 자책점 TQB ④ 팀 타율.</p>
   <p>대만이 일본을 <b>6점 차 이상</b>으로 이겼다면 세 팀이 2승 1패로 몰려 TQB로 갈렸을 것이고, 그때도 한국의 TQB는 정확히 0이라 2위를 지켰을 겁니다. 실제로는 일본이 이겨 그 계산이 필요 없어졌습니다.</p>
   <p>이닝이 중요한 이유 — 홈팀이 9회초를 마치고 앞서 있으면 9회말을 치지 않으므로, 같은 득점을 <b>9이닝이 아니라 8이닝</b>에 낸 것이 됩니다. 위 경기 기록의 <b>9회초·9회말</b> 표기가 그 구분입니다.</p>
   <p className="ag-source">{AG.updated.replaceAll('-','.')} 종료 기준 · 기록 출처 네이버 스포츠 · 비공식 팬 페이지</p>
  </details>
 </section>;
}
