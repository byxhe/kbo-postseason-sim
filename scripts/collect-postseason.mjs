// Read-only KBO snapshot collector. stdout is JSON; review before publishing.
import {chromium} from '@playwright/test';
import {writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {reachableRanks,lostPlaces} from '../src/postseason/engine.js';
const browser=await chromium.launch({channel:process.env.KBO_BROWSER==='chromium'?undefined:'chrome',headless:true});
try {
 const page=await browser.newPage();
 await page.goto('https://www.koreabaseball.com/Record/TeamRank/TeamRankDaily.aspx');
 const tables=await page.locator('#contents table').evaluateAll(es=>es.map(e=>[...e.rows].map(r=>[...r.cells].map(c=>c.innerText.trim()))));
 const text=await page.locator('#contents').innerText();
 const match=text.match(/(\d{4})년\s*(\d{2})월\s*(\d{2})일 기준/);if(!match)throw Error('Missing snapshot date');
 const year=match[1];
 // The official table is read only to cross-check and to borrow its rank when it is up to date.
 const teams=tables[0].slice(1).map(r=>({id:r[1],rank:+r[0],played:0,w:0,l:0,d:0,rs:0,ra:0}));
 const official=Object.fromEntries(tables[0].slice(1).map(r=>[r[1],{rank:+r[0],played:+r[2],w:+r[3],l:+r[4],d:+r[5]}]));
 await page.goto('https://www.koreabaseball.com/Schedule/Schedule.aspx');
 await page.selectOption('#ddlYear',year);await page.selectOption('#ddlSeries','0,9,6');
 const all=[];
 for(let m=3;m<=11;m++){
  const month=String(m).padStart(2,'0');
  await page.selectOption('#ddlMonth',month);await page.waitForTimeout(1100);
  const rows=await page.locator('#tblScheduleList tbody tr').evaluateAll(rs=>{let day='';return rs.map(r=>{const date=r.querySelector('.day');if(date)day=date.textContent.slice(0,5);const play=r.querySelector('.play');const spans=play?[...play.children].filter(e=>e.tagName==='SPAN'):[];const cells2=play?[...play.querySelectorAll('em span')]:[];const scores=cells2.map(e=>e.textContent);const marks=cells2.map(e=>e.className);const cells=[...r.cells];return {day,time:r.querySelector('.time')?.textContent.trim(),away:spans[0]?.textContent,home:spans[1]?.textContent,scores,marks,park:cells.at(-2)?.textContent.trim(),note:cells.at(-1)?.textContent.trim()}})});
  for(const r of rows){if(!r.away)continue;if(!r.day.startsWith(month+'.'))throw Error('Stale month response');const date=year+'-'+r.day.replace('.','-');all.push({...r,date})}
 }
 // Game ids must stay identical across collections so a saved prediction still points at the
 // same fixture after new results land. The suffix therefore counts games within one date and
 // pairing (doubleheaders only), never a position in the remaining-games list.
 for(const t of teams)if(t.id.includes('-'))throw Error(`Team id must not contain '-': ${t.id}`);
 // The schedule page keeps showing a 0-0 placeholder (class "same") for hours after a game ends,
 // while the standings already count it. The scoreboard carries the final score as soon as the
 // game is over, so it fills that window and the two sources line up again straight away.
 await page.goto('https://www.koreabaseball.com/Schedule/ScoreBoard.aspx');
 await page.waitForTimeout(1500);
 const boardDate=(await page.locator('#cphContents_cphContents_cphContents_lblGameDate').innerText().catch(()=>'')).match(/(\d{4})\.(\d{2})\.(\d{2})/);
 const board=boardDate?await page.locator('.smsScore').evaluateAll(boxes=>boxes.map(box=>{
  const state=[...box.querySelectorAll('.score_wrap span')].map(e=>e.textContent.trim()).find(t=>/종료|회초|회말|경기전|취소|우천|서스펜디드/.test(t))||'';
  const rows=[...box.querySelectorAll('table tbody tr')].map(tr=>[...tr.cells].map(c=>c.textContent.trim()));
  if(rows.length<2)return null;
  const runs=r=>+r[r.length-4];
  return {state,away:rows[0][0],home:rows[1][0],awayScore:runs(rows[0]),homeScore:runs(rows[1])};
 }).filter(Boolean)):[];
 const boardDay=boardDate?boardDate.slice(1).join('-'):null;
 const finalScores=new Map(board.filter(g=>g.state==='경기종료'&&Number.isFinite(g.awayScore)&&Number.isFinite(g.homeScore))
  .map(g=>[`${g.away}-${g.home}`,[g.awayScore,g.homeScore]]));
 if(boardDay&&finalScores.size)console.error(`Scoreboard ${boardDay}: ${finalScores.size} final(s) available for fixtures the schedule has not posted yet.`);

 const played=g=>{
  if(g.marks?.length>=3&&(g.marks[0].includes('win')||g.marks[0].includes('lose')))return true;
  return g.scores.length===3&&/^\d+$/.test(g.scores[0])&&/^\d+$/.test(g.scores[2])&&!(g.scores[0]==='0'&&g.scores[2]==='0');
 };
 for(const g of all){
  if(played(g)||g.date!==boardDay)continue;
  const found=finalScores.get(`${g.away}-${g.home}`);
  if(found){g.scores=[String(found[0]),'vs',String(found[1])];g.marks=['win','','lose']}
 }
 // Everything below is derived from the fixtures themselves — wins, losses, draws, runs and the
 // head-to-head grid all reconstruct exactly from the per-game scores (verified against the
 // standings for all ten clubs). That is what makes same-evening updates possible: the standings
 // page can take an hour to absorb a result, but a fixture is countable the moment it is final.
 const scheduled=[],results={},seq=new Map();
 const nextId=(date,away,home)=>{const key=`${date}-${away}-${home}`,n=seq.get(key)||0;seq.set(key,n+1);return `${key}-${n}`};
 const tally=Object.fromEntries(teams.map(t=>[t.id,{w:0,l:0,d:0,rs:0,ra:0,played:0}]));
 const h2h={};for(const a of teams){h2h[a.id]={};for(const b of teams)if(a.id!==b.id)h2h[a.id][b.id]={w:0,l:0,d:0}}
 // Two passes: settle what has been played first, because the as-of date it yields is what tells a
 // still-to-come fixture apart from one that was postponed months ago and quietly replayed.
 for(const g of all){
  if(!teams.some(t=>t.id===g.away)||!teams.some(t=>t.id===g.home))throw Error('Unknown team');
  if(played(g)){
   const x=+g.scores[0],y=+g.scores[2],a=tally[g.away],h=tally[g.home];
   a.rs+=x;a.ra+=y;h.rs+=y;h.ra+=x;a.played++;h.played++;
   if(x>y){a.w++;h.l++;h2h[g.away][g.home].w++;h2h[g.home][g.away].l++}
   else if(x<y){h.w++;a.l++;h2h[g.home][g.away].w++;h2h[g.away][g.home].l++}
   else{a.d++;h.d++;h2h[g.away][g.home].d++;h2h[g.home][g.away].d++}
   results[nextId(g.date,g.away,g.home)]=[x,y];
  }
 }
 const finished=Object.keys(results).map(id=>id.slice(0,10)).sort();
 const latestResult=finished.at(-1);
 if(!latestResult)throw Error('No completed fixtures found');
 // A called-off game is still part of the season's story: it keeps its original date on the calendar
 // marked as rained out, while the fixture itself returns to the unassigned pool to be replayed. The
 // id is deliberately outside nextId's sequence — consuming a number here would shift the id of the
 // real fixture on that date and break saved predictions pointing at it.
 const cancelled=[];
 for(const g of all){
  if(g.note.includes('취소')&&!played(g)){
   const seq=cancelled.filter(c=>c.date===g.date&&c.away===g.away&&c.home===g.home).length;
   cancelled.push({id:`CX-${g.date}-${g.away}-${g.home}-${seq}`,date:g.date,away:g.away,home:g.home,note:g.note});
   continue;
  }
  // Still to come: not played, not called off, and not a date already behind us — an old fixture
  // with no score was postponed and has since been replayed elsewhere on the calendar. This has to
  // key off the newest score rather than the closing date below, or those stale rows come back and
  // get counted a second time against the pair's 16 meetings.
  if(played(g)||g.date<latestResult)continue;
  scheduled.push({id:nextId(g.date,g.away,g.home),date:g.date,away:g.away,home:g.home,time:g.time,park:g.park});
 }
 // The snapshot is labelled "games through this date are final", and the updater stands down for the
 // night once it has caught up to it, so this is the last COMPLETE day — not simply the newest score
 // seen. Taking the latest result would call an evening done while three of its four games were
 // still being played: the site would claim a closing date it had not reached, and the updater would
 // go quiet believing itself finished.
 const openFrom=scheduled.map(g=>g.date).filter(Boolean).sort()[0];
 const asOf=finished.filter(d=>!openFrom||d<openFrom).at(-1)||latestResult;

 // Scores from the day still in progress do count towards the table, so the closing date alone would
 // understate what the standings already know. Report the part-finished day so the site can say so.
 const partial=[...new Set(finished.filter(d=>d>asOf))].sort().map(date=>({date,
  done:finished.filter(d=>d===date).length,
  total:finished.filter(d=>d===date).length+scheduled.filter(g=>g.date===date).length}));
 for(const t of teams)Object.assign(t,tally[t.id]);
 // Rank by winning percentage, with run difference separating clubs that are level. The official
 // table is used when it agrees; when it is still catching up we are ahead of it, and say so.
 const rate=t=>t.w+t.l?t.w/(t.w+t.l):0;
 const ordered=[...teams].sort((x,y)=>rate(y)-rate(x)||(y.rs-y.ra)-(x.rs-x.ra)||x.id.localeCompare(y.id));
 ordered.forEach((t,i)=>{t.rank=i+1});
 const behind=teams.filter(t=>official[t.id]&&(official[t.id].w!==t.w||official[t.id].l!==t.l||official[t.id].d!==t.d));
 if(behind.length)console.error(`Ahead of the official table for ${behind.map(t=>t.id).join(', ')} — counted from final scores.`);
 else for(const t of teams)if(official[t.id])t.rank=official[t.id].rank;
 if(Object.keys(results).length!==teams.reduce((n,t)=>n+t.played,0)/2)throw Error('Result count does not match completed games');
 // Whatever is left of the 16 games each pair owes each other, once played and scheduled ones
 // are accounted for. Cancelled and postponed fixtures reappear here until they are re-scheduled.
 const unassigned=[];
 // Pair the clubs alphabetically, not by rank, so an unassigned slot keeps its id when ranks move.
 for(let i=0;i<teams.length;i++)for(let j=i+1;j<teams.length;j++){const [a,b]=[teams[i].id,teams[j].id].sort(),p=h2h[a][b];const left=16-p.w-p.l-p.d-scheduled.filter(g=>[g.away,g.home].includes(a)&&[g.away,g.home].includes(b)).length;if(left<0)throw Error(`Pair count exceeds 16 for ${a}/${b}`);for(let k=0;k<left;k++)unassigned.push({id:`TBD-${a}-${b}-${k}`,date:null,away:a,home:b,time:null,park:'홈·원정 미확인'})}
 for(const t of teams)if(t.played+[...scheduled,...unassigned].filter(g=>g.away===t.id||g.home===t.id).length!==144)throw Error(`${t.id} does not total 144`);
 // Which places each club can still finish in, and which ones last night's results took off the
 // table. A narrowing window is the most concrete thing a fan learns from a night's baseball —
 // "we can no longer finish tenth" says more than a line in a standings table.
 const draft={teams,h2h,games:[...scheduled,...unassigned],results};
 const reach=reachableRanks(draft);
 let changes=null;
 try{
  const previous=JSON.parse(await readFile(new URL('../src/postseason/snapshot.json',import.meta.url),'utf8'));
  changes=lostPlaces(previous,reach,teams.map(t=>t.id),latestResult);
 }catch{/* first run, or an unreadable previous snapshot: simply no comparison to make */}
 const revision=createHash('sha256').update(JSON.stringify({teams,h2h,scheduled,unassigned,results})).digest('hex').slice(0,10);
 const output=JSON.stringify({version:`kbo-${asOf}-${revision}`,asOf,partial,retrievedAt:new Date().toISOString(),cancelled,sources:['https://www.koreabaseball.com/Record/TeamRank/TeamRankDaily.aspx','https://www.koreabaseball.com/Schedule/Schedule.aspx'],teams,h2h,games:[...scheduled,...unassigned],results,reach,changes,notes:'미편성은 팀 간 16경기에서 완료 및 확인된 예정 경기를 뺀 잔여분. 홈/원정 미확인. 득실점은 정규시즌 완료 경기 합계. results는 완료 경기 id별 [원정 점수, 홈 점수]이며 id는 재수집해도 변하지 않는다.'},null,2)+'\n';
 if(process.argv.includes('--write')){const target=new URL('../src/postseason/snapshot.json',import.meta.url),temp=new URL('../src/postseason/snapshot.json.next',import.meta.url);await writeFile(temp,output);await rename(temp,target);console.log(`Validated ${asOf}: ${scheduled.length} scheduled + ${unassigned.length} unassigned + ${Object.keys(results).length} results. Snapshot updated.`)}else console.log(output);
} finally {await browser.close()}
