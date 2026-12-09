import React,{useMemo,useState} from 'react';
import {Check, X, Trash2, Download} from 'lucide-react';
import {decodeAny,restore} from './engine';

// Saved predictions live in this browser only — no account, no server. The share link carries the
// same code, so moving a prediction to another device means sending yourself the link.
const KEY='fallball:saved';
export function readVault(){
 try{const raw=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(raw)?raw.filter(e=>e&&typeof e.code==='string'&&e.code.length):[]}catch{return []}
}
export function writeVault(list){
 try{localStorage.setItem(KEY,JSON.stringify(list.slice(0,30)));return true}catch{return false}
}
export function addToVault(name,code,asOf,format){
 const list=readVault();
 return [{name:String(name||'').trim().slice(0,40)||'이름 없는 예측',code,format,asOf,savedAt:new Date().toISOString()},...list];
}
const day=iso=>{try{return new Date(iso).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'2-digit',month:'2-digit',day:'2-digit'})}catch{return ''}};

function Entry({data,entry,onLoad,onDelete}){
 const [open,setOpen]=useState(false);
 // Re-seat the saved code on today's snapshot: what is still open, what has been played, what moved.
 // entries saved before p2 carry no format field and are still p1
 const report=useMemo(()=>restore(data,decodeAny(data,entry.format||'p1',entry.code)),[data,entry.code,entry.format]);
 const hits=report.graded.filter(g=>g.hit).length,judged=report.graded.length;
 return <li className="vault-entry">
  <div className="vault-head">
   <div><strong>{entry.name}</strong><small>{day(entry.savedAt)} 저장 · {entry.asOf} 기준</small></div>
   <div className="vault-actions">
    <button onClick={()=>onLoad(report)} title="이 예측을 화면으로 불러오기"><Download size={13}/> 불러오기</button>
    <button className="vault-delete" onClick={()=>onDelete(entry)} aria-label={entry.name+' 삭제'}><Trash2 size={13}/></button>
   </div>
  </div>
  <div className="vault-stats">
   {judged
    ?<><b className={hits/judged>=.5?'good':''}>{hits} / {judged} 적중</b><span>{Math.round(hits/judged*100)}%</span></>
    :<b className="pending">아직 채점된 경기 없음</b>}
   <span className="vault-open">잔여 예측 {Object.keys(report.picks).length}경기</span>
   {report.carried.length>0&&<span className="vault-note">일정 변경 이월 {report.carried.length}</span>}
   {report.dropped.length>0&&<span className="vault-note">해제 {report.dropped.length}</span>}
  </div>
  {judged>0&&<button className="vault-toggle" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'경기별 결과 접기':'경기별 결과 보기'}</button>}
  {open&&judged>0&&<table className="vault-table">
   <caption className="sr-only">{entry.name} 예측과 실제 결과 대조</caption>
   <thead><tr><th>날짜</th><th>경기</th><th>내 예측</th><th>실제</th><th>결과</th></tr></thead>
   <tbody>{report.graded.map(g=><tr key={g.id} className={g.hit?'hit':'miss'}>
    <td>{g.date?.slice(5).replace('-','.')}</td>
    <td>{g.away} {g.awayScore}:{g.homeScore} {g.home}</td>
    <td>{g.predicted==='draw'?'무':g.predicted}</td>
    <td>{g.winner==='draw'?'무':g.winner}</td>
    <td>{g.hit?<Check size={13} aria-label="적중"/>:<X size={13} aria-label="빗나감"/>}</td>
   </tr>)}</tbody>
  </table>}
 </li>;
}

export default function Vault({data,entries,onLoad,onDelete}){
 if(!entries.length)return <>
  <p>저장된 예측이 없습니다. 시나리오 공유창에서 <b>이 예측 저장하기</b>를 누르면 여기에 쌓입니다.</p>
  <p>실제 경기가 치러지고 데이터를 갱신하면, 저장해 둔 예측이 자동으로 채점됩니다. 아직 열리지 않은 경기의 예측은 그대로 남습니다.</p>
 </>;
 return <>
  <p>이 브라우저에 저장된 예측입니다. 계정이 없으므로 다른 기기에서는 보이지 않고, 브라우저 데이터를 지우면 사라집니다. 옮기려면 공유 링크를 쓰세요.</p>
  <ul className="vault-list">{entries.map(e=><Entry key={e.savedAt+e.name} data={data} entry={e} onLoad={onLoad} onDelete={onDelete}/>)}</ul>
 </>;
}
