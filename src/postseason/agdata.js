// 2026 아이치·나고야 아시안게임 야구 슈퍼라운드.
//
// Four teams, round robin, top two meet in the gold medal game. Results between teams that came out
// of the same preliminary group carry over, so every side arrives with one game already on the board
// and plays two more. Ties are broken by WBSC rules: the head-to-head record among the tied teams
// first, then TQB — runs scored per inning batted minus runs allowed per inning fielded — counting
// ONLY the games between those teams.
//
// Innings matter because a home side leading after the top of the ninth never bats, so it scores its
// runs in eight innings rather than nine. Where a report confirmed which side was home the game is
// marked `confirmed`; where it was inferred from the fixture listing it is not, and the UI says so
// and checks whether the answer would change under the other reading.
export const AG={
 updated:'2026-09-26',
 // Home/away and the closing inning come from Naver's game records, so nothing here is inferred any
 // more: a status of 9회초 means the home side never batted the ninth, which is exactly the eight
 // offensive innings the TQB formula needs.
 colors:{한국:'#0047a0',일본:'#bc002d',대만:'#000095',중국:'#de2910'},
 played:[
  {date:'2026-09-21',away:'일본',home:'중국',as:11,hs:3,carry:true,confirmed:true,park:'도요하시',end:'9회말'},
  {date:'2026-09-21',away:'대만',home:'한국',as:0,hs:5,carry:true,confirmed:true,park:'오카자키',end:'9회초'},
  {date:'2026-09-25',away:'대만',home:'중국',as:9,hs:1,carry:false,confirmed:true,park:'오카자키',end:'9회말'},
  {date:'2026-09-25',away:'한국',home:'일본',as:0,hs:5,carry:false,confirmed:true,park:'도요하시',end:'9회초'},
  {date:'2026-09-26',away:'대만',home:'일본',as:3,hs:7,carry:false,confirmed:true,park:'오카자키',end:'경기종료'},
  {date:'2026-09-26',away:'중국',home:'한국',as:2,hs:9,carry:false,confirmed:true,park:'도요하시',end:'9회초'},
 ],
 fixtures:[],
 closed:{
  gold:{date:'2026-09-27',time:'18:30',label:'결승',away:'한국',home:'일본'},
  bronze:{date:'2026-09-27',time:'12:00',label:'동메달 결정전',away:'중국',home:'대만'},
 },
};
export const TEAMS=['일본','한국','대만','중국'];

// A home side that is ahead after the top of the ninth does not bat, so it banks its runs in eight
// innings. `swap` asks the same question the other way round, which is how the UI tests whether an
// unconfirmed home/away reading is load-bearing.
export function innings(g,team,swap=false){
 const home=swap&&!g.confirmed?g.away:g.home;
 const away=swap&&!g.confirmed?g.home:g.away;
 const hs=home===g.home?g.hs:g.as, as=away===g.away?g.as:g.hs;
 const homeBats=hs>as?8:9;
 return team===home?{off:homeBats,def:9}:{off:9,def:homeBats};
}
export const winnerOf=g=>g.hs===g.as?null:g.hs>g.as?g.home:g.away;
const runs=(g,team)=>team===g.home?{rs:g.hs,ra:g.as}:{rs:g.as,ra:g.hs};

export function records(games){
 const rec=Object.fromEntries(TEAMS.map(t=>[t,{id:t,w:0,l:0,rs:0,ra:0,games:0}]));
 for(const g of games){
  const w=winnerOf(g);if(!w)continue;
  for(const t of [g.home,g.away]){
   const r=runs(g,t);rec[t].games++;rec[t].rs+=r.rs;rec[t].ra+=r.ra;
   rec[t][t===w?'w':'l']++;
  }
 }
 return rec;
}

// TQB over a subset of games, which is the only way WBSC ever computes it.
export function tqb(games,team,swap=false){
 let rs=0,ra=0,off=0,def=0;
 for(const g of games){
  if(g.home!==team&&g.away!==team)continue;
  const r=runs(g,team),i=innings(g,team,swap);
  rs+=r.rs;ra+=r.ra;off+=i.off;def+=i.def;
 }
 return off&&def?rs/off-ra/def:0;
}

// WBSC order: the record between the tied teams, then TQB between the tied teams. Anything still
// level falls to ER-TQB and batting average, which need box scores this page does not have — those
// are reported as unresolved rather than guessed at.
export function table(games,swap=false){
 const rec=records(games);
 const rows=TEAMS.map(t=>({...rec[t]}));
 rows.sort((a,b)=>b.w-a.w);
 const out=[];
 for(let i=0;i<rows.length;){
  let j=i;while(j+1<rows.length&&rows[j+1].w===rows[i].w)j++;
  const block=rows.slice(i,j+1);
  if(block.length>1){
   const ids=block.map(t=>t.id);
   const among=games.filter(g=>ids.includes(g.home)&&ids.includes(g.away)&&winnerOf(g));
   const h2h=Object.fromEntries(ids.map(id=>[id,among.filter(g=>winnerOf(g)===id).length]));
   const spread=new Set(Object.values(h2h)).size===ids.length;
   for(const t of block){t.h2h=h2h[t.id];t.tqb=tqb(among,t.id,swap);t.tiedWith=ids}
   block.sort((a,b)=>spread?b.h2h-a.h2h:b.tqb-a.tqb);
   for(const t of block)t.brokenBy=block.length>1?(spread?'h2h':'tqb'):null;
   // a TQB that cannot separate everyone leaves the rest to criteria we do not have
   if(!spread)for(let k=0;k<block.length-1;k++)
    if(Math.abs(block[k].tqb-block[k+1].tqb)<1e-9)block[k].unresolved=block[k+1].unresolved=true;
  }
  out.push(...block);i=j+1;
 }
 return out.map((t,i)=>({...t,rank:i+1}));
}

// The two remaining games give four win/loss branches; each is played out to see who reaches the
// final. Scores only matter where a branch leaves three teams level, and then only through TQB.
export function branches(scores={}){
 const out=[];
 for(const a of [AG.fixtures[0].home,AG.fixtures[0].away])
  for(const b of [AG.fixtures[1].home,AG.fixtures[1].away]){
   const mk=(f,winner)=>{
    const key=f.away+'-'+f.home,s=scores[key];
    const margin=s&&s.win>s.lose?s:{win:1,lose:0};
    return {...f,hs:winner===f.home?margin.win:margin.lose,as:winner===f.away?margin.win:margin.lose,confirmed:true};
   };
   const games=[...AG.played,mk(AG.fixtures[0],a),mk(AG.fixtures[1],b)];
   const rows=table(games),alt=table(games,true);
   out.push({wins:[a,b],rows,
    final:rows.slice(0,2).map(t=>t.id),
    needsTqb:rows.some(t=>t.brokenBy==='tqb'),
    unresolved:rows.some(t=>t.unresolved),
    // if the other reading of an unconfirmed home side changes who advances, say so
    fragile:rows.slice(0,2).map(t=>t.id).sort().join()!==alt.slice(0,2).map(t=>t.id).sort().join()});
  }
 return out;
}

// Where a branch comes down to TQB, the margin of one of the two games decides it. Rather than solve
// that algebraically — which would drift the moment the rules or the played games change — replay the
// branch at every plausible margin and read the switch point off the results.
const SPAN=14;
export function outlook(team='한국'){
 const key0=AG.fixtures[0].away+'-'+AG.fixtures[0].home,key1=AG.fixtures[1].away+'-'+AG.fixtures[1].home;
 const run=(wins,m1,m2)=>branches({[key0]:{win:m1,lose:0},[key1]:{win:m2,lose:0}})
  .find(x=>x.wins.join()===wins.join());
 return branches().map(p=>{
  const grid=[];
  for(let m1=1;m1<=SPAN;m1++)for(let m2=1;m2<=SPAN;m2++)
   grid.push({m1,m2,in:run(p.wins,m1,m2).final.includes(team)});
  const yes=grid.filter(g=>g.in).length;
  if(yes===grid.length)return {...p,verdict:'always'};
  if(yes===0)return {...p,verdict:'never'};
  // one of the two margins is doing the work; find which, then the largest value that still qualifies
  const key=new Set(grid.filter(g=>g.m2===1).map(g=>g.in)).size>1?'m1':'m2';
  const safe=[...new Set(grid.map(g=>g[key]))].filter(v=>grid.filter(g=>g[key]===v).every(g=>g.in));
  return {...p,verdict:'depends',fixture:key==='m1'?AG.fixtures[0]:AG.fixtures[1],upTo:safe.length?Math.max(...safe):0};
 });
}

// A score grid: every plausible final score of one game, resolved against a fixed result for the
// other, so the whole decision can be read at a glance instead of typed in one score at a time.
// Baseball here has no draws — extra innings settle it — so the diagonal is left empty rather than
// coloured, the same way the published charts do it.
// 15x15 keeps every cell tappable on a 390px screen; scores past 14 are vanishingly rare here.
export const GRID_MAX=14;
export function grid(fixture,other,max=GRID_MAX){
 const rows=[];
 for(let y=0;y<=max;y++){
  const line=[];
  for(let x=0;x<=max;x++){
   if(x===y){line.push(null);continue}
   const played=[...AG.played,other,{...fixture,as:x,hs:y,confirmed:true}];
   const t=table(played);
   line.push({x,y,final:t.slice(0,2).map(r=>r.id),
    // the other reading of an unconfirmed home side, to flag cells that hang on it
    fragile:t.slice(0,2).map(r=>r.id).sort().join()!==table(played,true).slice(0,2).map(r=>r.id).sort().join()});
  }
  rows.push(line);
 }
 return rows;
}

// Who joins the final as one game's margin grows, with the other game fixed. Used to answer "and who
// goes through with us?" — a question the blue/grey split deliberately does not carry.
export function partnerScan(fixed,vary,winner,max=GRID_MAX){
 const runs=[];
 for(let m=1;m<=max;m++){
  const g={...vary,as:winner===vary.away?m:0,hs:winner===vary.home?m:0,confirmed:true};
  const final=table([...AG.played,fixed,g]).slice(0,2).map(r=>r.id);
  const last=runs.at(-1);
  if(last&&last.final.join()===final.join())last.to=m;
  else runs.push({final,from:m,to:m});
 }
 return runs;
}

// The medal games, in the shape the KBO calendar wants: something to read on the day, never
// something to pick. They take no part in any standings — a national side is not a KBO club.
export const AG_CALENDAR=[AG.closed.bronze,AG.closed.gold]
 .map(g=>({...g,id:`AG-${g.date}-${g.away}-${g.home}`}));
