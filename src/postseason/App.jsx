import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ArrowUpRight,ArrowRight,BookMarked,CalendarDays,ChevronDown,ChevronUp,Dices,Info,Mountain as MountainIcon,RotateCcw,Share2,Shuffle,Sparkles,Target,Trophy,Wand2,X,Undo2} from 'lucide-react';
import data from './snapshot.json';
import {standings,simulate,restore,encodeShare,decodeAny,actualWinner,odds,buildScenarios,SHARE_FORMAT,DRAW} from './engine';
import Mountain,{identities} from './Mountain';
import AdSlot from './AdSlot';
import SharePanel from './SharePanel';
import Vault,{readVault,writeVault,addToVault} from './Vault';
import AsianGames from './AsianGames';
import {AG,AG_CALENDAR} from './agdata';
import './style.css';

if(!/^(localhost|127\.|0\.0\.0\.0|\[?::1\]?$)/.test(location.hostname)){
 const beacon=document.createElement('script');
 beacon.defer=true;beacon.src='https://static.cloudflareinsights.com/beacon.min.js';
 beacon.setAttribute('data-cf-beacon','{"token":"6a045972610641bd947c58d649acea85"}');
 document.head.appendChild(beacon);
}
const storageKey='fallball:picks';
// A saved prediction is re-seated on the current snapshot rather than discarded: fixtures that have
// since been played are graded, rained-out ones follow their matchup, the rest stay as picks.
function load(){
 try{
  const share=new URLSearchParams(location.hash.slice(1)).get('s');
  if(share){const [format,code]=share.split('~');if(code)return restore(data,decodeAny(data,format,code))}
  return restore(data,JSON.parse(localStorage.getItem(storageKey)||'{}'));
 }catch{return {picks:{},graded:[],carried:[],dropped:[]}}
}
function openingNotice(report){
 const bits=[];
 if(report.graded.length)bits.push(`${report.graded.length}경기는 이미 치러져서 달력에 실제 결과와 함께 표시했습니다`);
 if(report.carried.length)bits.push(`${report.carried.length}경기는 일정이 바뀌어 다른 날짜로 옮겼습니다`);
 if(report.dropped.length)bits.push(`${report.dropped.length}경기는 더 이상 남아 있지 않아 해제했습니다`);
 return bits.length?'저장된 예측을 불러왔습니다. '+bits.join(', ')+'. 달력에서 내 예측과 실제 결과를 나란히 볼 수 있어요.':'';
}
function weekStart(day){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-d.getUTCDay());return d}
// The schedule resumes on the first date that actually has a fixture, which is not simply the day
// after the snapshot: a Monday, or a rained-out date, carries no games at all.
const firstRemainingDate=data.games.find(g=>g.date)?.date||new Date(new Date(data.asOf+'T00:00:00Z').getTime()+86400000).toISOString().slice(0,10);
const last=new Date((data.games.filter(g=>g.date).at(-1)?.date||firstRemainingDate)+'T00:00:00Z');last.setUTCDate(last.getUTCDate()+6-last.getUTCDay());
// Always keep the past week on the grid so finished games stay readable, and cap how far a graded
// pick may drag the start back. Anchoring on the first remaining fixture instead used to drop the
// previous day entirely whenever that fixture fell on a Sunday — yesterday's scores vanished.
const HISTORY_DAYS=7;
const earliestShown=new Date(Date.parse(firstRemainingDate+'T00:00:00Z')-HISTORY_DAYS*86400000).toISOString().slice(0,10);
// Opening on two weeks of finished games buries the fixtures the page exists to pick, so the grid
// starts at the week holding the newest result; HISTORY_DAYS stays as the floor a graded pick may
// drag it back to.
const lastPlayedDate=Object.keys(data.results||{}).map(id=>id.slice(0,10)).sort().at(-1)||data.asOf;
const defaultStart=lastPlayedDate<firstRemainingDate?lastPlayedDate:firstRemainingDate;
function buildDates(from){const out=[];for(const d=weekStart(from<earliestShown?earliestShown:from);d<=last;d.setUTCDate(d.getUTCDate()+1))out.push(d.toISOString().slice(0,10));return out}
const weekdays=['일','월','화','수','목','금','토'];
// The league keeps playing through the 2026 Aichi-Nagoya Asian Games; what changes is that squads
// are missing their called-up players from 14 to 28 September. Marked with a rule along the top of
// the day rather than a fill, so it layers over the "already played" shading instead of fighting it.
const CALL_UP={from:'2026-09-14',to:'2026-09-28',label:'아시안게임 차출',note:'아시안게임 대표팀 차출 기간 · 리그는 정상 진행'};
const calledUp=date=>date>=CALL_UP.from&&date<=CALL_UP.to;
const color=id=>identities[id].color;
const methods=[
 {key:'h2h',icon:Shuffle,label:'상대전적 확정',short:'상대전적',note:'맞대결 성적이 앞선 팀이 전부 이겼습니다. 다시 눌러도 같은 결과입니다.'},
 {key:'pythFixed',icon:Target,label:'피타고리안 확정',short:'득실점 확정',note:'득실점 기대승률이 높은 팀이 전부 이겼습니다. 다시 눌러도 같은 결과입니다.'},
 {key:'pyth',icon:Sparkles,label:'피타고리안 추첨',short:'득실점 추첨',note:'득실점 기대승률을 확률로 써서 추첨했습니다. 누를 때마다 결과가 달라집니다.'},
 {key:'random',icon:Dices,label:'무작위',short:'무작위',note:'실력을 무시하고 50:50으로 추첨했습니다.'},
];
// 이/가, 은/는 depend on whether the name ends in a consonant. Latin club names are judged on how
// the last letter is read aloud in Korean (KT = 케이티, SSG = 에스에스지), which is what a reader hears.
const LETTER_ENDS_IN_CONSONANT={L:true,M:true,N:true,R:true};
function endsInConsonant(word){
 const last=word.trim().slice(-1),code=last.charCodeAt(0);
 if(code>=0xac00&&code<=0xd7a3)return (code-0xac00)%28!==0;
 return !!LETTER_ENDS_IN_CONSONANT[last.toUpperCase()];
}
const 이가=word=>word+(endsInConsonant(word)?'이':'가');
const 은는=word=>word+(endsInConsonant(word)?'은':'는');
const 와과=word=>word+(endsInConsonant(word)?'과':'와');
const teamStyle=id=>({'--team':identities[id].color,'--team-ink':identities[id].ink,'--team-accent':identities[id].accent});
function Result({row,pick}){
 const name=t=>t===DRAW?'무승부':t;
 const graded=pick?(pick.hit?'hit':'miss'):'plain';
 const label=`${row.date} ${row.away} ${row.awayScore} 대 ${row.homeScore} ${row.home}, 실제 ${name(row.winner)}`
  +(pick?`, 내 예측 ${name(pick.predicted)}, ${pick.hit?'적중':'빗나감'}`:', 예측 없음');
 return <div className={'result '+graded} data-result-id={row.id} data-graded={pick?'':undefined} aria-label={label}>
  <div className="result-score"><b className={row.winner===row.away?'won':''} style={teamStyle(row.away)}>{row.away}</b><span>{row.awayScore}:{row.homeScore}</span><b className={row.winner===row.home?'won':''} style={teamStyle(row.home)}>{row.home}</b></div>
  {pick
   ?<div className="result-verdict"><span>내 예측 <b>{name(pick.predicted)}</b></span><i>{pick.hit?'적중':'빗나감'}</i></div>
   :<div className="result-verdict plain"><span>경기 종료</span></div>}
 </div>;
}
function Match({game,pick,onPick}){const g=game,w=pick?.winner;return <div className={'match '+(w?'decided':'')} data-game-id={g.id}><div className="match-picks"><button className={w===g.away?'winner':''} style={teamStyle(g.away)} aria-label={`${g.date||'미편성'} ${g.away} 승리 ${g.home} 패배`} aria-pressed={w===g.away} onClick={()=>onPick(g.id,w===g.away?null:g.away)}><i/>{g.away}</button><button className={'draw '+(w===DRAW?'winner':'')} aria-label={`${g.date||'미편성'} ${g.away} ${g.home} 무승부`} aria-pressed={w===DRAW} onClick={()=>onPick(g.id,w===DRAW?null:DRAW)}>무</button><button className={w===g.home?'winner':''} style={teamStyle(g.home)} aria-label={`${g.date||'미편성'} ${g.home} 승리 ${g.away} 패배`} aria-pressed={w===g.home} onClick={()=>onPick(g.id,w===g.home?null:g.home)}><i/>{g.home}</button></div></div>}
function App(){
 // Temporary while the Asian Games are on: the page swaps over to the Super Round calculator.
 const [page,setPage]=useState(()=>location.hash==='#ag'?'ag':'kbo');
 const goto=next=>{setPage(next);history.replaceState(null,'',next==='ag'?'#ag':location.pathname)};
 useEffect(()=>{const follow=()=>setPage(location.hash==='#ag'?'ag':'kbo');
  addEventListener('hashchange',follow);return()=>removeEventListener('hashchange',follow)},[]);
 const [showPast,setShowPast]=useState(false);
 const [opening]=useState(load),[picks,setPicks]=useState(()=>opening.picks),[graded,setGraded]=useState(()=>opening.graded),[vault,setVault]=useState(readVault),[active,setActive]=useState(null),[filter,setFilter]=useState(()=>new Set()),[modal,setModal]=useState(null),[notice,setNotice]=useState(()=>openingNotice(opening)),[view,setView]=useState('calendar'),[ifOpen,setIfOpen]=useState(false),[scenarios,setScenarios]=useState(null),[noticeSeq,setNoticeSeq]=useState(0),[previous,setPrevious]=useState(null),[shareUrl,setShareUrl]=useState('');
 function notify(text){setNotice(text);setNoticeSeq(n=>n+1)}
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5500);return()=>clearTimeout(timer)},[notice,noticeSeq]);
 useEffect(()=>{if(!modal)return;const previous=document.activeElement,overflow=document.body.style.overflow;document.body.style.overflow='hidden';const dialog=document.querySelector('[role="dialog"]');dialog?.querySelector('button')?.focus();const key=e=>{if(e.key==='Escape')setModal(null);if(e.key==='Tab'){const list=[...dialog.querySelectorAll('button,a[href],textarea')].filter(el=>!el.disabled);const first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}}};document.addEventListener('keydown',key);return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',key);previous?.focus()}},[modal]);
 const rows=useMemo(()=>standings(data,picks),[picks]);const count=Object.keys(picks).length;const tbd=data.games.filter(g=>!g.date);
 // every completed fixture the snapshot knows about, shown whether or not it was predicted
 // The arrow means "your picks moved this club", so the baseline has to be this same table with
 // nothing picked — not the rank KBO publishes. The official table leaves clubs level on win rate
 // sharing a place, while this one applies the head-to-head rule, so comparing against it hung a
 // phantom arrow on a club nobody had touched.
 const baseRank=useMemo(()=>Object.fromEntries(standings(data,{}).map(t=>[t.id,t.displayRank])),[]);
 // Called-off games keep their original date rather than vanishing: the fixture itself has gone back
 // into the unassigned pool to be replayed, but the calendar should still say a game was meant to be
 // here. The reason comes from KBO's own note, which is 폭염취소 as often as 우천취소 some summers.
 const cancelledByDate=useMemo(()=>{const map={};for(const c of data.cancelled||[])(map[c.date]=map[c.date]||[]).push(c);return map},[]);
 const resultsByDate=useMemo(()=>{const map={};for(const id of Object.keys(data.results||{})){const row=actualWinner(data,id);if(row?.date)(map[row.date]=map[row.date]||[]).push(row)}return map},[]);
 const gradedById=useMemo(()=>Object.fromEntries(graded.map(row=>[row.id,row])),[graded]);
 const dates=useMemo(()=>buildDates(graded.reduce((first,row)=>row.date&&row.date<first?row.date:first,defaultStart)),[graded]);
 // On a phone the calendar is one long column, so a week of finished days pushes tonight's games far
 // below the fold. Keep the most recent day that has scores and fold the rest behind a button; the
 // desktop grid has room for the lot and shows them all.
 const playedDates=useMemo(()=>dates.filter(d=>d<=data.asOf&&resultsByDate[d]?.length),[dates,resultsByDate]);
 const keepPast=playedDates.at(-1),foldedPast=Math.max(0,playedDates.length-1);
 const hits=graded.filter(row=>row.hit).length;
 // Pasting a shared link while the app is already open only changes the hash — no reload, so
 // load() never runs again. Pick it up here or the link silently does nothing.
 useEffect(()=>{
  const onHash=()=>{const share=new URLSearchParams(location.hash.slice(1)).get('s');if(!share)return;const [format,code]=share.split('~');if(!code)return;const report=restore(data,decodeAny(data,format,code));setActive(null);setGraded(report.graded);change(report.picks);notify(openingNotice(report)||'공유 링크의 예측을 불러왔습니다.')};
  addEventListener('hashchange',onHash);return()=>removeEventListener('hashchange',onHash);
 },[picks]);
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(picks))}catch{notify('브라우저 저장 공간을 사용할 수 없습니다. 공유 링크로 결과를 보관해 주세요.')}},[picks]);
 function change(next){setPrevious(picks);setPicks(next);if(location.hash)history.replaceState(null,'',location.pathname+location.search)}
 function pick(id,winner){setActive(null);const next={...picks};if(winner)next[id]={winner,method:'manual'};else delete next[id];change(next)}
 function auto(method){const m=methods.find(x=>x.key===method);setActive(method);change(simulate(data,{},method));notify(`${m.label} — ${data.games.length}경기를 다시 계산했습니다. ${m.note} 직접 고른 결과도 함께 덮어썼어요.`)}
 function reset(){setActive(null);change({});notify('모든 선택을 초기화했습니다.')}
 // Every offer is worked out once while the browser is idle, so the menu opens ready and one click
 // never has to wait on another. About 0.6s of work, kept off the first paint.
 useEffect(()=>{
  if(scenarios)return;
  const build=()=>setScenarios(buildScenarios(data));
  const idle=typeof requestIdleCallback==='function'?requestIdleCallback(build,{timeout:3000}):setTimeout(build,600);
  return()=>{typeof cancelIdleCallback==='function'?cancelIdleCallback(idle):clearTimeout(idle)};
 },[scenarios]);
 // The replayed places are a story about two clubs, not one, so the message names both and says
 // where the extra game is played.
 function showTiebreak(tie){
  setIfOpen(false);setActive(null);change(tie.picks);
  const [a,b]=tie.clubs;
  notify(`${이가(a)} ${와과(b)} 승률까지 똑같이 끝나 ${tie.label}으로 가는 경우입니다. 와일드카드 결정전 전날 단판으로 갈리고, 홈은 ${tie.host||'상대전적도 같아 미정'}입니다. 상대전적과 득실점을 반영해 실제로 일어날 법한 경우를 골랐어요.`);
 }
 function showScenario(place,club){
  setIfOpen(false);setActive(null);change(club.picks);
  const tail='달력에서 하나씩 바꿔가며 다른 경우도 만들어 볼 수 있습니다.';
  notify(club.margin==='sweep'
   ?`${이가(club.id)} 남은 경기를 전부 이겨야만 ${club.lands}위가 됩니다. 한 경기만 져도 불가능해요. ${tail}`
   :club.margin==='near'
   ?`${이가(club.id)} 남은 ${club.record.w}경기를 전부 이기고 ${club.lands}위로 올라서는 경우입니다. 한 경기라도 지면 길이 사실상 막힙니다. ${tail}`
   :`${이가(club.id)} 남은 경기에서 ${club.record.w}승 ${club.record.l}패를 거두고 ${club.lands}위로 시즌을 마치는 경우입니다. 상대전적과 득실점을 반영해 실제로 일어날 법한 경우를 골랐어요. ${tail}`);
 }
 function share(){setShareUrl(location.origin+location.pathname+'#s='+SHARE_FORMAT+'~'+encodeShare(data,picks));setModal('share')}
 function saveToVault(name){const next=addToVault(name,encodeShare(data,picks),data.asOf,SHARE_FORMAT);if(!writeVault(next)){notify('브라우저 저장 공간을 사용할 수 없어 보관하지 못했습니다. 공유 링크를 복사해 두세요.');return false}setVault(next);notify('예측을 보관함에 저장했습니다. 경기 결과가 갱신되면 자동으로 채점됩니다.');return true}
 function loadFromVault(report){setActive(null);setGraded(report.graded);change(report.picks);setModal(null);notify(openingNotice(report)||'보관함의 예측을 불러왔습니다.')}
 function removeFromVault(entry){const next=vault.filter(e=>e!==entry);writeVault(next);setVault(next);notify('보관함에서 삭제했습니다.')}
 // Clubs stack: pick two and you get both sets of fixtures, which is how anyone following a race
 // actually watches it. No selection is the same as selecting everything.
 const filterGame=g=>!filter.size||filter.has(g.away)||filter.has(g.home);
 function toggleClub(id){setFilter(current=>{const next=new Set(current);next.has(id)?next.delete(id):next.add(id);return next})}
 return <div className="season-app"><header className="site-header"><a className="logo" href="./"><span>⚾</span> 가을야구<span className="logo-light">연구소</span><b>BETA</b></a><div className="header-actions"><button onClick={()=>setModal('about')}><Info size={15}/> 이용 안내</button><button onClick={()=>setModal('vault')}><BookMarked size={15}/> 내 예측{vault.length>0&&<b className="vault-count">{vault.length}</b>}</button><button className="share-button" onClick={share}><Share2 size={14}/> 시나리오 공유</button></div></header><main>{page==="ag"?<AsianGames onBack={()=>goto("kbo")}/>:<><p className="snapshot-strip"><i className="status-dot"/>KBO 공식 기록 <strong>{data.asOf.replaceAll('-','.')} 경기 종료 기준</strong>{data.partial?.map(d=>' · '+d.date.slice(5).replace('-','.')+' '+d.done+'/'+d.total+'경기 반영')} 스냅샷 · 실시간 중계가 아닌 시뮬레이션입니다</p>{notice&&<div className="toast" role="status" key={noticeSeq}>{notice}<button aria-label="알림 닫기" onClick={()=>setNotice('')}><X size={14}/></button></div>}{data.changes?.lost?.length>0&&<div className="shifts" role="status"><b>{data.changes.asOf.slice(5).replace('-','.')} 결과</b>{data.changes.lost.map(item=><span key={item.club} style={teamStyle(item.club)}><i/>{item.club} <em>{item.places.join('·')}위 가능성 소멸</em><small>이제 {item.range[0]===item.range[1]?item.range[0]+'위 확정':item.range[0]+'~'+item.range[1]+'위'}</small></span>)}</div>}<div className="view-switch" role="tablist" aria-label="모바일 화면 전환"><button role="tab" aria-selected={view==='calendar'} className={view==='calendar'?'on':''} onClick={()=>setView('calendar')}><CalendarDays size={15}/> 경기 고르기</button><button role="tab" aria-selected={view==='ranking'} className={view==='ranking'?'on':''} onClick={()=>setView('ranking')}><Trophy size={15}/> 순위 보기<b>{rows[0]?.id}</b></button></div><div className={'season-content view-'+view}><aside className="ranking-sidebar"><Mountain rows={rows}/><div className="ranking-card"><div className="section-heading"><div><Trophy size={19}/><h2>시뮬레이션 순위</h2></div><span className="sim-label">SIM</span></div><div className="progress-description"><b>{count}<span> / {data.games.length} 경기 선택</span></b><span>{Math.round(count/Math.max(1,data.games.length)*100)}%</span></div><div className="progress-bar"><i style={{width:count/Math.max(1,data.games.length)*100+'%'}}/></div><table className="standings"><caption className="sr-only">현재 시나리오 구단 순위, 승패무 및 승률</caption><thead><tr><th>순위</th><th>구단</th><th>승</th><th>패</th><th>무</th><th>승률</th><th>잔여</th></tr></thead><tbody>{rows.map((t,i)=><tr key={t.id} className={(i===4?'cutline ':'')+(t.eliminated?'out':'')} data-team={t.id} data-eliminated={t.eliminated||undefined}><td title={data.reach?.[t.id]?`갈 수 있는 순위 ${data.reach[t.id].best}~${data.reach[t.id].worst}위`:undefined}><span className={'rank-number '+(i<5?'qualified':'')}>{t.displayRank}</span>{baseRank[t.id]!==t.displayRank&&<b className={'rank-move '+(t.displayRank<baseRank[t.id]?'up':'down')} title={`기준일 ${baseRank[t.id]}위에서 ${t.displayRank}위로`}>{t.displayRank<baseRank[t.id]?'▲':'▼'}{Math.abs(baseRank[t.id]-t.displayRank)}</b>}</td><th><i style={{background:color(t.id)}}/>{t.id}{t.tiebreak?.kind==='game'&&<b className="tiebreak-chip" title={`${t.tiebreak.place}위 동률 — 와일드카드 결정전 전날 ${t.tiebreak.opponent}와 단판 승부. 홈은 ${t.tiebreak.host||'상대전적 동률이라 미정'}`}>타이브레이커</b>}{t.tiebreak?.kind==='h2h'&&<sup className="tie-h2h" title={`승률 동률이지만 맞대결 ${t.tiebreak.wins}승으로 순위가 갈렸습니다`}>상대전적</sup>}{t.tiebreak?.kind==='unresolved'&&<sup title="승률·맞대결까지 같아 다득점·전년도 성적으로 갈립니다. 이 시뮬레이터는 판정하지 않습니다">*</sup>}{t.eliminated&&<b className="out-chip" title="남은 경기를 모두 이겨도 5위 안에 들 수 없습니다">탈락</b>}</th><td>{t.w}</td><td>{t.l}</td><td>{t.d}</td><td className="pct">{t.pct.toFixed(3)}</td><td>{t.remaining}</td></tr>)}</tbody></table><div className="ranking-legend"><i/> 상위 5팀 가을야구 구간 <span>· 진출 확정 아님</span></div><p className="ranking-footnote">‘탈락’은 남은 경기를 모두 이겨도 5위 안에 들 수 없는 경우입니다. 실제 동률 규정은 반영하지 않은 보수적 계산이라, 표시되지 않은 팀도 현실적으로는 어려울 수 있습니다.</p><div className="reset-tools"><button disabled={!previous} onClick={()=>{setActive(null);setPicks(previous);setPrevious(null);if(location.hash)history.replaceState(null,'',location.pathname)}}><Undo2 size={13}/> 되돌리기</button><button disabled={!count} onClick={()=>setModal('reset')}><RotateCcw size={13}/> 전체 초기화</button></div><button className="clear-auto" disabled={!Object.values(picks).some(p=>p.method!=='manual')} onClick={()=>{setActive(null);change(Object.fromEntries(Object.entries(picks).filter(([,p])=>p.method==='manual')));notify('자동 선택만 지웠어요. 직접 고른 결과는 유지됩니다.')}}>자동 선택만 지우기</button><p className="ranking-footnote">승률 = 승 ÷ (승+패), 무승부 제외. 승률이 같은 구단은 <b>KBO 순위표와 똑같이 공동 순위</b>로 둡니다. 남은 경기를 모두 고르면 그때 아래 규정으로 갈립니다.<br/><b>1위·5위가 두 팀 동률</b>이면 와일드카드 결정전 전날 단판 <b>타이브레이커</b>를 치릅니다(홈은 상대전적 다승). 세 팀 이상이거나 그 밖의 순위는 경기 없이 맞대결 성적으로 가립니다. 맞대결까지 같으면 다득점·전년도 성적으로 가리는데, 이 시뮬레이터는 점수를 만들지 않으므로 공동 순위로 둡니다.</p></div><button className="result-share" onClick={share}><Share2 size={15}/> 내 가을야구 시나리오 공유하기</button><div className="tip-card"><span>⚾</span><div><strong>한 경기로 뒤집히는 가을</strong><p>승리 팀을 다시 누르면 선택이 취소돼요. 내 시나리오는 이 브라우저에 자동 저장됩니다.</p></div></div><AdSlot label="SPONSOR YOUR FALL"/></aside><section className="calendar-section"><section className="simulation-toolbar" aria-label="자동 시뮬레이션"><div><Sparkles size={18}/><strong>가을을 미리 돌려볼까요?</strong><span>{data.games.length}경기를 기준에 맞춰 한 번에 채워요</span></div><div className="simulation-buttons">{methods.map(m=><button key={m.key} className={'auto '+m.key+(active===m.key?' on':'')} aria-pressed={active===m.key} onClick={()=>auto(m.key)}><m.icon size={15}/> <span className="auto-label">{m.label}</span><span className="auto-short">{m.short}</span></button>)}<div className="if-wrap"><button className={'auto if'+(ifOpen?' on':'')} aria-expanded={ifOpen} aria-haspopup="true" onClick={()=>setIfOpen(o=>!o)}><Wand2 size={15}/> <span className="auto-label">만약에…</span><span className="auto-short">만약에</span></button>{ifOpen&&<><div className="if-backdrop" onClick={()=>setIfOpen(false)}/><div className="if-menu" role="dialog" aria-label="가능한 경우 보기"><p className="if-lead">각 자리로 <b>실제로 갈 수 있는 구단만</b> 추렸습니다. 누르면 <b>상대전적과 득실점</b>을 함께 반영해 <b>실제로 일어날 법한 경우</b> 하나를 달력에 깔아 드려요. 이기기만 하는 각본은 만들지 않습니다.</p>{!scenarios?<p className="if-busy">경우의 수를 계산하고 있어요…</p>:<>{scenarios.offers.map(place=><div className="if-group" key={place.key}><h4>{place.label}<span>{place.place}</span></h4>{place.clubs.map(club=><button key={club.id} className={'if-row'+(['sweep','near'].includes(club.margin)?' only':'')} style={teamStyle(club.id)} onClick={()=>showScenario(place,club)}><i/><b>{club.id}</b><span className="if-now">현재 {club.rank}위{place.lo!==place.hi&&<em className="if-lands"> → {club.lands}위</em>}</span>{club.margin==='sweep'&&<span className="if-only">전승해야만</span>}{club.margin==='near'&&<span className="if-only">사실상 전승</span>}{club.margin==='narrow'&&<span className="if-narrow">여유 거의 없음</span>}<em>보기 →</em></button>)}</div>)}{scenarios.ties.length>0&&<div className="if-group ties"><h4>타이브레이커<span>단판 승부</span></h4>{scenarios.ties.map(tie=><button key={tie.key} className="if-row tie" onClick={()=>showTiebreak(tie)}><b>{tie.label}</b><span className="if-vs">{tie.clubs.join(' vs ')}</span><em>보기 →</em></button>)}<p className="if-tienote">승률이 완전히 같아야 열리는 경기라 흔치 않습니다.</p></div>}</>}</div></>}</div><button className="auto clear" disabled={!count} onClick={reset}><RotateCcw size={14}/> 초기화</button><button className="help-button" aria-label="시뮬레이션 계산 방식" onClick={()=>setModal('method')}><Info size={18}/></button></div></section><div className="calendar-head"><div className="team-filter" role="group" aria-label="구단별 일정 보기"><button className={!filter.size?'on':''} aria-pressed={!filter.size} onClick={()=>setFilter(new Set())}>전체 보기</button>{data.teams.map(t=><button key={t.id} className={filter.has(t.id)?'on':''} style={teamStyle(t.id)} aria-pressed={filter.has(t.id)} onClick={()=>toggleClub(t.id)}><i/>{t.id}</button>)}</div><div className="calendar-progress"><div className="progress-line"><CalendarDays size={15}/><b>{data.games.length}경기</b> 중 <b>{count}경기</b> 선택{count<data.games.length?<span className="left"> · {data.games.length-count}경기 더 고르면 끝나요</span>:<span className="done"> · 모두 골랐어요</span>}</div>{graded.length>0&&<div className="graded-summary"><b>결과 나온 예측 {graded.length}경기</b><span className="hit">적중 {hits}</span><span className="miss">빗나감 {graded.length-hits}</span>{graded.some(row=>row.date<dates[0])&&<span className="vault-hint">지난 경기는 내 예측에서</span>}<em>{Math.round(hits/graded.length*100)}%</em></div>}<div className="progress-track"><i style={{width:count/Math.max(1,data.games.length)*100+'%'}}/></div><small>팀명을 누르면 승리 · 가운데 <b>무</b>는 무승부 · 왼쪽이 원정, 오른쪽이 홈입니다</small>{dates.some(calledUp)&&<small className="callup-legend"><i/>{CALL_UP.from.slice(5).replace('-','.')}~{CALL_UP.to.slice(5).replace('-','.')} {CALL_UP.note}</small>}</div></div><div className="calendar-scroll">{foldedPast>0&&<button className="show-past" aria-expanded={showPast} onClick={()=>setShowPast(v=>!v)}>{showPast?<>지난 경기 접기 <ChevronUp size={13}/></>:<>이전 경기 {foldedPast}일 더 보기 <ChevronDown size={13}/></>}</button>}<div className={"calendar-grid"+(showPast?"":" hide-past")}>{weekdays.map((d,i)=><div className={'weekday day-'+i} key={d}>{d}</div>)}{dates.map((date,i)=>{const games=data.games.filter(g=>g.date===date&&filterGame(g)),scored=(resultsByDate[date]||[]).filter(filterGame),called=(cancelledByDate[date]||[]).filter(filterGame),extras=filter.size?[]:AG_CALENDAR.filter(x=>x.date===date),past=date<=data.asOf;return <div className={'calendar-day '+(past?'past ':'')+(past&&date!==keepPast&&(games.length||scored.length||called.length||extras.length)?'past-extra ':'')+(calledUp(date)?'callup ':'')+'day-'+i%7} key={date} data-date={date} title={calledUp(date)?CALL_UP.label:undefined}><div className="date-number">{date.endsWith('-01')||i===0?<span>{+date.slice(5,7)}월 </span>:null}{+date.slice(8)}<em className="weekday-inline">{weekdays[i%7]}</em>{date===firstRemainingDate&&<small>시작</small>}</div>{scored.map(row=><Result key={row.id} row={row} pick={gradedById[row.id]}/>)}{called.map(c=><div className="called-off" key={c.id} data-cancelled-id={c.id} title={c.note+' · 추후 편성'}><div className="called-teams"><span style={teamStyle(c.away)}><i/>{c.away}</span><b>{c.note}</b><span style={teamStyle(c.home)}><i/>{c.home}</span></div><small>추후 편성</small></div>)}{games.map(g=><Match key={g.id} game={g} pick={picks[g.id]} onPick={pick}/>)}{extras.map(x=><div className="ag-fixture" key={x.id} data-ag-id={x.id}><div className="ag-fixture-head"><b>아시안게임</b><span>{x.label} · {x.time}</span></div><div className="ag-fixture-teams"><span style={{'--nat':AG.colors[x.away]}}><i/>{x.away}</span><em>vs</em><span style={{'--nat':AG.colors[x.home]}}><i/>{x.home}</span></div></div>)}{!games.length&&!scored.length&&!called.length&&!extras.length&&<span className="empty-day">{past?'종료':!filter.size?'경기 없음':'해당 경기 없음'}</span>}</div>})}</div></div>{tbd.length>0&&<section className="unassigned"><div className="section-heading"><div><span className="tbd-icon">…</span><h2>아직 날짜가 없는 경기</h2><span className="count-chip">{tbd.length}</span></div><span className="muted">미편성 잔여분</span></div><p>팀 간 16경기에서 완료·편성된 경기를 뺀 매치업입니다. 홈·원정은 미확인이며, 이곳의 선택도 순위에 반영됩니다.</p><div className="tbd-grid">{tbd.filter(filterGame).map(g=><Match key={g.id} game={g} pick={picks[g.id]} onPick={pick}/>)}</div>{!tbd.filter(filterGame).length&&<p>해당 구단의 미편성 잔여분이 없습니다.</p>}</section>}<AdSlot label="가을야구를 함께 기다리는 브랜드를 위한 자리"/></section></div></>}<footer className="season-footer"><div><b>가을야구연구소</b><span>야구를 좋아하는 마음으로 만든 비공식 팬 프로젝트</span></div><div><button onClick={()=>setModal('sources')}>데이터 출처</button><button onClick={()=>setModal('privacy')}>개인정보 안내</button></div><p>KBO 및 각 구단과 제휴·공인 관계가 없습니다. 결과는 확률 기반 시나리오이며 실제 경기 예측·진출 확률을 보장하지 않습니다.</p></footer></main>{modal&&<div className="season-modal-backdrop" onClick={()=>setModal(null)}><section className="season-modal" onClick={e=>e.stopPropagation()} role="dialog" aria-modal="true" aria-label="시뮬레이터 안내"><button className="close-modal" aria-label="안내 닫기" onClick={()=>setModal(null)}><X size={20}/></button><span className="overline">FALL BALL LAB</span><h2>{({method:'어떻게 계산하나요?',about:'나만의 가을야구 시나리오',sources:'데이터 출처와 기준일',privacy:'개인정보 안내',reset:'선택을 모두 지울까요?',share:'시나리오 공유',vault:'내 예측 보관함'})[modal]}</h2>{modal==='method'?<><p>버튼 네 개 모두 직접 고른 결과까지 포함해 전 경기를 그 기준으로 다시 계산합니다.</p><p><b>상대전적 확정</b> — 기준일까지의 두 팀 맞대결에서 <b>승수가 앞선 팀이 전부 이깁니다</b>. 추첨이 없으므로 몇 번을 눌러도 결과가 같습니다. 맞대결 승수가 같으면 시즌 득실차(득점−실점), 그래도 같으면 기준일 순위가 높은 팀을 선택합니다.</p><p>기준이 되는 맞대결 전적은 <b>{data.asOf} 기준 실제 기록</b>입니다. 이후 실제 경기가 치러지고 데이터를 갱신하면 그 시점의 전적으로 기준이 바뀌며, 앞서던 팀이 뒤집히면 결과도 따라 바뀝니다. 화면에서 고른 승패나 자동 추첨 결과는 이 기준에 반영되지 않습니다.</p><p><b>피타고리안 확정</b> — 아래 기대 승률이 <b>더 높은 팀이 전부 이깁니다</b>. 추첨이 없으므로 몇 번을 눌러도 결과가 같습니다. 기대 승률이 완전히 같은 극히 드문 경우에만 50% 추첨합니다.</p><p><b>피타고리안 추첨</b> — 득점¹·⁸³/(득점¹·⁸³+실점¹·⁸³)으로 각 팀의 기대 승률을 계산하고, Log5 방식으로 두 팀의 대결 확률을 구해 그 확률대로 추첨합니다. 실력이 비슷한 두 팀은 확률이 50%에 가까워 맞대결마다 승자가 달라집니다.</p><p><b>무작위</b> — 성적을 전혀 쓰지 않고 모든 경기를 50:50으로 추첨합니다. 다른 기준의 결과가 실제로 의미가 있는지 비교해 보는 용도입니다.</p><p>기준일 득실점은 정규시즌 완료 경기 합계입니다. 자동 결과로 가상의 점수를 만들어 원자료를 바꾸지 않습니다. 자동 추첨은 승/패만 생성합니다. 무승부는 가운데 <b>무</b> 버튼으로 직접 선택하며, 추첨을 다시 돌리면 사라집니다.</p><p>선발·부상·홈 어드밴티지는 반영하지 않습니다. 한 번의 추첨은 포스트시즌 진출 확률이 아닙니다.</p></>:modal==='sources'?<><p>{data.asOf} 경기 종료 기준. 수집: {new Date(data.retrievedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} (한국시간).</p>{data.sources.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">KBO {url.includes('TeamRank')?'팀 순위·상대전적':'경기 일정·결과'} ↗</a>)}<p>{data.games.filter(g=>g.date).length}개 편성 경기와 {tbd.length}개 미편성 잔여분을 반영했습니다. 각 구단은 완료+잔여 144경기, 팀 간 16경기로 대조했습니다. 서버 실시간 갱신이 아닌 고정 스냅샷이며 우천 취소·재편성은 다음 데이터 갱신 전까지 반영되지 않습니다.</p></>:modal==='privacy'?<><p>회원가입과 로그인은 없습니다. 선택한 경기 결과와 보관함에 저장한 예측은 이 브라우저의 localStorage에만 보관하며 서버로 보내지 않습니다. 전체 초기화와 보관함 삭제로 지울 수 있고, 브라우저 데이터를 지워도 사라집니다.</p><p>방문 통계를 위해 <b>Cloudflare Web Analytics</b>를 사용합니다. <b>쿠키를 사용하지 않으며</b> 방문자를 식별하거나 여러 사이트에 걸쳐 추적하지 않습니다. 개별 방문자가 아니라 합계만 집계하며, 수집 항목은 방문 시각·국가·기기 종류(모바일/데스크톱)·브라우저·운영체제·유입 경로·열어본 페이지 주소입니다. 여러분이 고른 승패나 저장한 예측은 <b>여기에 포함되지 않습니다</b>.</p><p>공유 링크에는 경기 선택이 포함됩니다. 이 사이트는 <b>Cloudflare Pages</b>에서 제공되며, Cloudflare가 접속을 처리하는 과정에서 IP 주소·브라우저 정보 등 기술 로그를 자체 정책에 따라 처리·보관할 수 있습니다. Google Fonts에서 글꼴을 불러올 때 해당 제공자에게 기술 정보가 전달될 수 있습니다. 공유창에서 카카오톡 연결을 누르면 카카오 SDK를 불러오며 카카오에 접속 정보가 전달될 수 있습니다. 외부 출처·스폰서 링크로 이동하면 해당 사이트 정책이 적용됩니다.</p></>:modal==='reset'?<><p>직접 선택과 자동 선택을 모두 지웁니다. 기준일 실제 기록은 변경되지 않습니다.</p><button className="confirm" onClick={()=>{reset();setModal(null)}}>전체 초기화</button></>:modal==='vault'?<Vault data={data} entries={vault} onLoad={loadFromVault} onDelete={removeFromVault}/>:modal==='share'?<SharePanel url={shareUrl} rows={rows} count={count} asOf={data.asOf} onSave={saveToVault}/>:<><p>달력에서 이길 팀을 누르면 순위와 산 위 캐릭터가 바로 이동합니다. 가운데 vs 버튼은 무승부, 같은 팀을 다시 누르면 선택 취소입니다.</p><p>산 높이는 KBO 포스트시즌 단계입니다. <b>1위</b>는 한국시리즈 직행, <b>2위</b>는 플레이오프, <b>3위</b>는 준플레이오프에서 기다리고, <b>4·5위</b>는 와일드카드 결정전을 먼저 치릅니다. 그래서 4위와 5위는 같은 높이에 나란히 놓았습니다.</p><p>와일드카드 결정전은 4위 홈에서 최대 2경기이며 <b>4위에게 1승 어드밴티지</b>가 있습니다. 4위는 1승 또는 1무만 해도 준플레이오프에 오르고, 5위는 2연승해야 합니다. 이 시뮬레이터는 정규시즌 순위까지만 다루고 포스트시즌 경기는 계산하지 않습니다.</p><p>6~10위는 지하세계에 표시되며, 남은 경기를 모두 이겨도 5위 안에 들 수 없는 팀은 회색으로 바뀝니다. 동률일 때는 진출 경계가 확정된 것이 아닙니다.</p><p>실제 KBO 스냅샷을 기반으로 한 팬 시뮬레이터입니다. 캐릭터는 팀 색상을 활용해 자체 제작했으며 공식 마스코트가 아닙니다.</p></>}</section></div>}</div>
}
createRoot(document.getElementById('root')).render(<App/>);
