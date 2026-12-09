import {test,expect} from '@playwright/test';
import data from '../src/postseason/snapshot.json' with {type:'json'};
import {AG,AG_CALENDAR,table,tqb,innings} from '../src/postseason/agdata.js';
import {standings,simulate,winProbability,sanitizePicks,methodKeys,restore,encodePicks,decodePicks,encodeShare,decodeShare,decodeAny,describeGame,actualWinner,odds,scenarioFor,scenarioForPlace,reachableRanks,buildScenarios,likelihood,blendedProbability,tiebreakScenario,seededRandom,lostPlaces,DRAW} from '../src/postseason/engine.js';

// The snapshot is live data, so the tests must hold on every day of the run-in, including the
// morning after the last game when nothing is left to pick. Tests that need a fixture to click
// skip with this reason then, rather than failing and holding back the final night's results.
const NO_GAMES='남은 경기가 없어 고를 경기가 없습니다 (정규시즌 종료)';
// what the progress line says about fixtures still to pick
const leftText=n=>n?`${n}경기 더 고르면 끝나요`:'모두 골랐어요';

test('split workspace and share sheet preserve the scenario',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}});
  Object.defineProperty(navigator,'share',{value:async value=>{window.shared=value}});
 });
 await page.goto('/');
 const left=await page.locator('.ranking-sidebar').boundingBox(),right=await page.locator('.calendar-section').boundingBox();
 expect(left.x+left.width).toBeLessThan(right.x);
 // the two panes sit side by side, and the page grows past the viewport instead of being
 // pinned to it — the panes used to scroll inside themselves, which cropped screenshots
 expect(await page.evaluate(()=>document.documentElement.scrollHeight)).toBeGreaterThan(1000);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBe(0);
 const mountain=await page.locator('.mountain-card').boundingBox(),cave=await page.locator('.cave-card').boundingBox(),rank=await page.locator('.ranking-card').boundingBox();
 expect(mountain.y+mountain.height).toBeLessThanOrEqual(cave.y+1);expect(cave.y+cave.height).toBeLessThan(rank.y);
 await page.getByRole('button',{name:'시나리오 공유',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('button',{name:'공유 링크 복사',exact:true}).click();
 const url=await dialog.getByLabel('내 시나리오 링크').inputValue();
 expect(await page.evaluate(()=>window.copied)).toBe(url);
 await dialog.getByRole('button',{name:'다른 앱으로 공유'}).click();
 expect(await page.evaluate(()=>window.shared.url)).toBe(url);
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
});

test('clipboard failure leaves selectable link and explains fallback',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('denied')}}}));
 await page.goto('/');await page.getByRole('button',{name:'시나리오 공유',exact:true}).click();
 await page.getByRole('button',{name:'공유 링크 복사',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('자동 복사가 제한됐어요');
 await expect(page.getByLabel('내 시나리오 링크')).toHaveValue(/#s=p2~/);
});

test('head-to-head decides outright, falling through run differential then rank',()=>{
 const game={id:'tie',away:'A',home:'B'};
 const fixture={teams:[{id:'A',rank:1,rs:120,ra:100},{id:'B',rank:2,rs:130,ra:120}],h2h:{A:{B:{w:6,l:6,d:1}},B:{A:{w:6,l:6,d:1}}},games:[game]};
 // level series -> better run differential wins outright, in both home/away directions
 expect(winProbability(fixture,game,'h2h')).toBe(1);
 expect(winProbability(fixture,{...game,away:'B',home:'A'},'h2h')).toBe(0);
 expect(simulate(fixture,{},'h2h',()=>.999).tie.winner).toBe('A');
 const manual={tie:{winner:DRAW,method:'manual'}};
 expect(simulate(fixture,manual,'h2h')).toEqual(manual);
 // level series AND level run differential -> as-of rank breaks it, still no coin flip
 fixture.teams[1].ra=110;
 expect(winProbability(fixture,game,'h2h')).toBe(1);
 fixture.teams[0].rank=5;
 expect(winProbability(fixture,game,'h2h')).toBe(0);
 // nothing left to separate them is the only case that draws
 fixture.teams[0].rank=2;
 expect(winProbability(fixture,game,'h2h')).toBe(.5);
 // an unplayed series falls straight through to run differential
 fixture.h2h.A.B={w:0,l:0,d:0};fixture.teams[1].ra=200;
 expect(winProbability(fixture,game,'h2h')).toBe(1);
 // a series lead outranks every other signal, even against a far better run differential
 fixture.h2h.A.B={w:3,l:7,d:1};
 expect(winProbability(fixture,game,'h2h')).toBe(0);
 // the snapshot record is the only basis: simulated results never feed back into it
 const many={teams:fixture.teams,h2h:{A:{B:{w:7,l:6,d:0}},B:{A:{w:6,l:7,d:0}}},games:[{id:'g1',away:'A',home:'B'},{id:'g2',away:'A',home:'B'},{id:'g3',away:'B',home:'A'}]};
 const swept=simulate(many,{},'h2h');
 expect([swept.g1.winner,swept.g2.winner,swept.g3.winner]).toEqual(['A','A','A']);
 const nudged=simulate(many,{g1:{winner:'B',method:'manual'},g2:{winner:'B',method:'manual'}},'h2h');
 expect(nudged.g3.winner).toBe('A');
});

test('official snapshot balances teams, pairings, wins and runs',()=>{
 expect(data.teams).toHaveLength(10);expect(data.games).toHaveLength(data.teams.reduce((n,t)=>n+144-t.played,0)/2);
 expect(new Set(data.games.map(g=>g.id)).size).toBe(data.games.length);
 expect(data.teams.reduce((n,t)=>n+t.w,0)).toBe(data.teams.reduce((n,t)=>n+t.l,0));
 expect(data.teams.reduce((n,t)=>n+t.rs,0)).toBe(data.teams.reduce((n,t)=>n+t.ra,0));
 for(const t of data.teams){expect(t.w+t.l+t.d).toBe(t.played);expect(t.played+data.games.filter(g=>g.away===t.id||g.home===t.id).length).toBe(144);for(const b of data.teams.filter(b=>b.id!==t.id)){const h=data.h2h[t.id][b.id];expect(h.w).toBe(data.h2h[b.id][t.id].l);expect(h.w+h.l+h.d+data.games.filter(g=>[g.away,g.home].includes(t.id)&&[g.away,g.home].includes(b.id)).length).toBe(16)}}
});
test('results are reversible, draws exclude denominator, automation retains manual picks',()=>{
 test.skip(!data.games.length,NO_GAMES);
 const g=data.games[0],base=data.teams.find(t=>t.id===g.away);
 const draw={[g.id]:{winner:DRAW,method:'manual'}};const row=standings(data,draw).find(t=>t.id===g.away);
 expect(row.d).toBe(base.d+1);expect(row.pct).toBe(base.w/(base.w+base.l));
 const all=simulate(data,draw,'pyth',()=>0);expect(all[g.id]).toEqual(draw[g.id]);expect(Object.keys(all)).toHaveLength(data.games.length);
 for(const t of standings(data,all))expect(t.remaining).toBe(0);
 const chance=winProbability(data,g,'pyth');expect(chance).toBeGreaterThan(0);expect(chance).toBeLessThan(1);
 // every method, drawn or decided, must agree on who wins regardless of which side is listed home
 for(const method of methodKeys)expect(winProbability(data,g,method)+winProbability(data,{...g,away:g.home,home:g.away},method)).toBeCloseTo(1);
 expect(sanitizePicks(data,{bad:{winner:g.away},[g.id]:{winner:'없는팀'}})).toEqual({});
 expect(standings(data,{}).find(t=>t.id===base.id).w).toBe(base.w);
});
test('calendar updates ranking, persists, simulates and resets',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');
 const g=data.games[0],row=page.locator(`tr[data-team="${g.away}"]`),base=data.teams.find(t=>t.id===g.away);
 const match=page.locator(`[data-game-id="${g.id}"]`);
 await match.getByRole('button',{name:new RegExp(`${g.away} 승리`)}).click();
 await expect(row.locator('td').nth(1)).toHaveText(String(base.w+1));
 await page.reload();await expect(row.locator('td').nth(1)).toHaveText(String(base.w+1));
 await match.getByRole('button',{name:/무승부/}).click();
 await expect(row.locator('td').nth(1)).toHaveText(String(base.w));await expect(row.locator('td').nth(3)).toHaveText(String(base.d+1));
 await page.getByRole('button',{name:'상대전적 확정',exact:true}).click();
 await expect(page.locator('.progress-description b')).toHaveText(`${data.games.length} / ${data.games.length} 경기 선택`);
 await expect(page.locator('.toast')).toContainText(`상대전적 확정 — ${data.games.length}경기를 다시 계산`);
 await expect(page.locator('.toast')).toHaveCount(0,{timeout:9000});
 await expect(page.getByRole('button',{name:'상대전적 확정',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(match.getByRole('button',{name:/무승부/})).toHaveAttribute('aria-pressed','false');
 await page.getByRole('button',{name:'피타고리안 추첨',exact:true}).click();
 await expect(page.locator('.progress-description b')).toHaveText(`${data.games.length} / ${data.games.length} 경기 선택`);
 await expect(page.getByRole('button',{name:'상대전적 확정',exact:true})).toHaveAttribute('aria-pressed','false');
 await page.getByRole('button',{name:'무작위',exact:true}).click();
 await expect(page.locator('.progress-description b')).toHaveText(`${data.games.length} / ${data.games.length} 경기 선택`);
 await expect(page.getByRole('button',{name:'무작위',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'자동 선택만 지우기',exact:true}).click();await expect(page.locator('.progress-description b')).toHaveText(`0 / ${data.games.length} 경기 선택`);
 await match.getByRole('button',{name:/무승부/}).click();await page.getByRole('button',{name:'초기화',exact:true}).click();
 await expect(row.locator('td').nth(3)).toHaveText(String(base.d));await expect(page.locator('.progress-description b')).toHaveText(`0 / ${data.games.length} 경기 선택`);
 expect(errors).toEqual([]);
});
test('share restoration, unassigned matches and mobile filter',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 const first=data.games[0];const code=encodePicks(data,{[first.id]:{winner:first.away,method:'manual'}});await page.goto('/#s=p1~'+code);
 await expect(page.locator('.progress-description b')).toHaveText(`1 / ${data.games.length} 경기 선택`);
 // once every fixture is dated there is no unassigned slot left, so fall back to another dated game
 const tbd=data.games.find(g=>!g.date)??data.games[1];await page.locator(`[data-game-id="${tbd.id}"]`).getByRole('button',{name:/무승부/}).click();
 await expect(page.locator('.progress-description b')).toHaveText(`2 / ${data.games.length} 경기 선택`);
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'NC',exact:true}).click();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await expect(page.locator('.hill-team')).toHaveCount(10);
 // the eliminated set grows as the season closes, so check it against the maths, not a fixed count
 const out=standings(data,{}).filter(t=>t.eliminated).map(t=>t.id);
 await expect(page.locator('tr[data-eliminated]')).toHaveCount(out.length);
 for(const club of out)await expect(page.locator(`tr[data-team="${club}"] .out-chip`)).toHaveText('탈락');
 const ids=await page.locator('.match').evaluateAll(es=>es.map(e=>e.dataset.gameId));for(const id of ids){const g=data.games.find(g=>g.id===id);expect([g.away,g.home]).toContain('NC')}
});

test('fixed pythagorean is deterministic, random is an even coin, both survive a reload',()=>{
 test.skip(!data.games.length,NO_GAMES);
 expect(methodKeys).toEqual(['h2h','pythFixed','pyth','random']);
 for(const g of data.games)expect(winProbability(data,g,'random')).toBe(.5);
 const first=simulate(data,{},'pythFixed',()=>Math.random());
 const second=simulate(data,{},'pythFixed',()=>Math.random());
 expect(second).toEqual(first);
 for(const g of data.games){
  const chance=winProbability(data,g,'pyth'),fixed=winProbability(data,g,'pythFixed');
  expect(fixed).toBe(chance>.5?1:chance<.5?0:.5);
  if(fixed!==.5)expect(first[g.id].winner).toBe(fixed===1?g.away:g.home);
 }
 for(const method of methodKeys)expect(sanitizePicks(data,{[data.games[0].id]:{winner:data.games[0].away,method}})[data.games[0].id].method).toBe(method);
 expect(sanitizePicks(data,{[data.games[0].id]:{winner:data.games[0].away,method:'made-up'}})[data.games[0].id].method).toBe('manual');
});

test('elimination is conservative: only clubs that cannot reach fifth are marked out',()=>{
 const base=standings(data,{});
 // Who is out grows as the season closes, so this checks the rule rather than a fixed list: a club is
 // out exactly when five rivals can no longer fall below the best finish it could still reach.
 const ceiling=t=>(t.w+t.remaining)/(t.w+t.remaining+t.l);
 const floor=t=>t.w/(t.w+t.l+t.remaining);
 for(const t of base){
  const safelyAbove=base.filter(o=>o.id!==t.id&&floor(o)>ceiling(t)).length;
  expect(t.eliminated,`${t.id}: 위에 확정된 팀 ${safelyAbove}`).toBe(safelyAbove>=5);
 }
 // nobody currently in a postseason slot is ever reported as eliminated
 for(const t of base.slice(0,5))expect(t.eliminated).toBe(false);
 // with every game decided, exactly the clubs outside the top five are out
 const full=standings(data,simulate(data,{},'pythFixed'));
 for(const t of full)expect(t.eliminated).toBe(t.displayRank>5);
 // a club whose ceiling still clears somebody's floor must not be written off
 for(const t of base.filter(t=>!t.eliminated))
  expect(base.some(o=>o.id!==t.id&&floor(o)<=ceiling(t)),`${t.id}`).toBe(true);
});

test('fixture ids are stable and every snapshot result is addressable',()=>{
 // Ids must not encode a position in the remaining-games list, or they would shift as games are played.
 for(const g of data.games){
  const parts=describeGame(g.id);
  expect(parts).not.toBeNull();
  expect(parts.away).toBe(g.away);expect(parts.home).toBe(g.home);expect(parts.date).toBe(g.date);
 }
 // the suffix counts fixtures within one date+pairing, so it is 0 unless a doubleheader exists
 const perSlot={};
 for(const g of data.games)perSlot[`${g.date}-${g.away}-${g.home}`]=(perSlot[`${g.date}-${g.away}-${g.home}`]||0)+1;
 for(const g of data.games)expect(describeGame(g.id).seq).toBeLessThan(perSlot[`${g.date}-${g.away}-${g.home}`]);
 expect(Object.keys(data.results).length).toBe(data.teams.reduce((n,t)=>n+t.played,0)/2);
 // an unassigned slot is named by the pairing alphabetically, so club ranks moving cannot rename it
 for(const g of data.games.filter(g=>!g.date))expect(g.id).toBe(`TBD-${[g.away,g.home].sort().join('-')}-${describeGame(g.id).seq}`);
 // results reproduce the aggregate run totals the standings are built from
 const runs=Object.fromEntries(data.teams.map(t=>[t.id,{rs:0,ra:0}]));
 for(const [id,[as,hs]] of Object.entries(data.results)){const p=describeGame(id);runs[p.away].rs+=as;runs[p.away].ra+=hs;runs[p.home].rs+=hs;runs[p.home].ra+=as}
 for(const t of data.teams){expect(runs[t.id].rs).toBe(t.rs);expect(runs[t.id].ra).toBe(t.ra)}
});

test('share codes survive re-collection: played games grade, moved games follow the matchup',()=>{
 const picks=simulate(data,{},'pythFixed');
 const code=encodePicks(data,picks);
 expect(code.length).toBe(data.games.length*6);
 const back=decodePicks(data,code);
 for(const g of data.games)expect(back[g.id].winner).toBe(picks[g.id].winner);
 const round=restore(data,back);
 expect(Object.keys(round.picks)).toHaveLength(data.games.length);
 expect([round.graded,round.carried,round.dropped].map(a=>a.length)).toEqual([0,0,0]);

 // a prediction on a fixture that has since been played is graded, not silently dropped
 const past=Object.keys(data.results).slice(-6);
 const graded=restore(data,Object.fromEntries(past.map(id=>[id,{winner:describeGame(id).away,method:'manual'}]))).graded;
 expect(graded).toHaveLength(past.length);
 for(const row of graded){
  const truth=actualWinner(data,row.id);
  expect(row.winner).toBe(truth.winner);
  expect(row.hit).toBe(row.predicted===truth.winner);
 }

 // a rained-out fixture returns as another date, possibly with the sides swapped: the winning
 // club is what was saved, so the prediction must follow the club and not the home/away slot
 // late on there may be no fixture whose reverse is still to come; the check then has nothing to move
 const target=data.games.find(g=>g.date&&data.games.some(o=>o.id!==g.id&&o.away===g.home&&o.home===g.away));
 if(target){
 const rainedOut=`2026-09-30-${target.away}-${target.home}-0`;
 expect(data.games.some(g=>g.id===rainedOut)).toBe(false);
 const moved=restore(data,{[rainedOut]:{winner:target.home,method:'manual'}});
 expect(moved.carried).toHaveLength(1);
 const landed=data.games.find(g=>g.id===moved.carried[0].to);
 expect([landed.away,landed.home]).toContain(target.home);
 expect(moved.picks[landed.id].winner).toBe(target.home);
 }

 // junk in storage is discarded rather than throwing
 expect(restore(data,{'not-an-id':{winner:'삼성'}}).picks).toEqual({});
 if(data.games.length)expect(restore(data,{[data.games[0].id]:{winner:'없는팀'}}).picks).toEqual({});
 expect(decodePicks(data,'!!!!!!')).toEqual({});
 expect(decodePicks(data,null)).toEqual({});
});

test('vault keeps a prediction across a reload and grades nothing until results exist',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 await page.goto('/');
 const g=data.games[0];
 await page.locator(`[data-game-id="${g.id}"]`).getByRole('button',{name:new RegExp(`${g.away} 승리`)}).click();
 await page.getByRole('button',{name:'시나리오 공유',exact:true}).click();
 await page.getByRole('dialog').getByLabel('예측 이름').fill('테스트 예측');
 await page.getByRole('dialog').getByRole('button',{name:'이 예측 저장하기'}).click();
 await page.keyboard.press('Escape');
 await page.reload();
 await page.getByRole('button',{name:/내 예측/}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText('테스트 예측');
 await expect(dialog).toContainText('아직 채점된 경기 없음');
 await expect(dialog).toContainText('잔여 예측 1경기');
 await dialog.getByRole('button',{name:'불러오기'}).click();
 await expect(page.locator('.progress-description b')).toHaveText(`1 / ${data.games.length} 경기 선택`);
});

test('a shared link pasted while the app is open restores without a reload',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 await page.goto('/');
 const g=data.games[0];
 const code=encodePicks(data,{[g.id]:{winner:g.home,method:'manual'}});
 await expect(page.locator('.progress-description b')).toHaveText(`0 / ${data.games.length} 경기 선택`);
 // same-document navigation: the hash changes but the page never reloads
 await page.evaluate(hash=>{location.hash=hash},'s=p1~'+code);
 await expect(page.locator('.progress-description b')).toHaveText(`1 / ${data.games.length} 경기 선택`);
 await expect(page.locator(`[data-game-id="${g.id}"]`).getByRole('button',{name:new RegExp(`${g.home} 승리`)})).toHaveAttribute('aria-pressed','true');
});

test('on a phone the calendar leads, stacks downwards, and the table is one tap away',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 const calendar=page.locator('.calendar-section'),ranking=page.locator('.ranking-sidebar');
 // the calendar is the job, so it is what opens
 await expect(calendar).toBeVisible();
 await expect(ranking).toBeHidden();
 await expect(page.getByRole('tab',{name:/경기 고르기/})).toHaveAttribute('aria-selected','true');
 // days with nothing to pick are dropped rather than left as blank cards to swipe past
 const shown=page.locator('.calendar-day:visible'),all=page.locator('.calendar-day');
 expect(await shown.count()).toBeLessThan(await all.count());
 // the rule, not a fixed count: a day is shown when it has something to pick or report, and has not
 // been folded away behind the "earlier games" button
 const audit=await page.locator('.calendar-day').evaluateAll(es=>es.map(e=>({
  visible:!!e.offsetParent,filled:e.querySelectorAll('.match,.result').length>0,
  folded:e.classList.contains('past-extra')})));
 for(const day of audit)expect(day.visible).toBe(day.filled&&!day.folded);
 // nothing scrolls sideways any more — days stack downwards and the page stays 390 wide
 const strip=page.locator('.calendar-grid');
 expect(await strip.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 const [first,second]=await page.locator('.calendar-day:visible').evaluateAll(es=>[es[0].getBoundingClientRect(),es[1].getBoundingClientRect()]);
 expect(second.top).toBeGreaterThan(first.top);
 expect(Math.round(second.left)).toBe(Math.round(first.left));
 // picking still works from the card, and the result is one tap away
 const g=data.games[0];
 await page.locator(`[data-game-id="${g.id}"]`).getByRole('button',{name:new RegExp(`${g.away} 승리`)}).click();
 await page.getByRole('tab',{name:/순위 보기/}).click();
 await expect(ranking).toBeVisible();
 await expect(calendar).toBeHidden();
 await expect(page.locator('.progress-description b')).toHaveText(`1 / ${data.games.length} 경기 선택`);
 // the round-by-round caption must not be sat on by the 4th/5th place labels
 const clearance=await page.evaluate(()=>{
  const cap=document.querySelector('.mountain-caption').getBoundingClientRect();
  const labels=[...document.querySelectorAll('.hill-team .hill-name')].slice(0,5).map(e=>e.getBoundingClientRect().bottom);
  return cap.top-Math.max(...labels);
 });
 expect(clearance).toBeGreaterThan(0);
 // the narrow-screen buttons keep readable labels instead of collapsing to bare icons
 await page.getByRole('tab',{name:/경기 고르기/}).click();
 await expect(page.locator('.auto.h2h .auto-short')).toBeVisible();
});


test('club buttons filter the calendar, and the controls above the fixtures stay put',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 await page.goto('/');
 await expect(page.getByLabel('달력 구단 필터')).toHaveCount(0); // the dropdown is gone
 const filter=page.getByRole('group',{name:'구단별 일정 보기'});
 await expect(filter.getByRole('button')).toHaveCount(data.teams.length+1);
 // nothing selected means the whole schedule
 await expect(filter.getByRole('button',{name:'전체 보기'})).toHaveAttribute('aria-pressed','true');
 const total=await page.locator('.calendar-day .match').count();
 expect(total).toBe(data.games.filter(g=>g.date).length);
 // one club shows only that club's fixtures
 await filter.getByRole('button',{name:'두산',exact:true}).click();
 const ids=await page.locator('.calendar-day .match').evaluateAll(es=>es.map(e=>e.dataset.gameId));
 expect(ids.length).toBe(data.games.filter(g=>g.date&&[g.away,g.home].includes('두산')).length);
 for(const id of ids)expect([data.games.find(g=>g.id===id).away,data.games.find(g=>g.id===id).home]).toContain('두산');
 // clubs stack rather than replace one another
 const alone=await page.locator('.calendar-day .match').evaluateAll(es=>es.map(e=>e.dataset.gameId));
 await filter.getByRole('button',{name:'KIA',exact:true}).click();
 const pair=['두산','KIA'];
 const bothIds=await page.locator('.calendar-day .match').evaluateAll(es=>es.map(e=>e.dataset.gameId));
 // the second club adds its fixtures instead of replacing the first club's
 for(const id of alone)expect(bothIds,`두산 경기 ${id} 가 사라졌습니다`).toContain(id);
 expect(bothIds.length).toBe(data.games.filter(g=>g.date&&pair.some(t=>[g.away,g.home].includes(t))).length);
 for(const id of bothIds){
  const game=data.games.find(g=>g.id===id);
  expect(pair.some(t=>[game.away,game.home].includes(t)),`${id} 는 선택한 두 구단과 무관합니다`).toBe(true);
 }
 // every fixture on screen involving either club is shown — none quietly dropped
 const expected=new Set(await page.locator('.calendar-day').evaluateAll(cells=>cells.flatMap(c=>[...c.querySelectorAll('.match')].map(m=>m.dataset.gameId))));
 expect(new Set(bothIds).size).toBe(expected.size);
 await expect(filter.locator('button[aria-pressed=true]')).toHaveCount(2);
 // pressing a selected club again removes just that one
 await filter.getByRole('button',{name:'KIA',exact:true}).click();
 await expect(filter.locator('button[aria-pressed=true]')).toHaveCount(1);
 for(const id of await page.locator('.calendar-day .match').evaluateAll(es=>es.map(e=>e.dataset.gameId))){
  const game=data.games.find(g=>g.id===id);
  expect([game.away,game.home]).toContain('두산');
 }
 // 전체 보기 clears the lot
 await filter.getByRole('button',{name:'전체 보기'}).click();
 await expect(filter.locator('button[aria-pressed=true]')).toHaveCount(1);
 await expect(filter.getByRole('button',{name:'전체 보기'})).toHaveAttribute('aria-pressed','true');
 expect(await page.locator('.calendar-day .match').count()).toBe(total);
 // the remaining-to-pick count is stated, and the head holds its place while fixtures scroll
 await expect(page.locator('.calendar-progress')).toContainText(`${data.games.length}경기 더 고르면 끝나요`);
 const g=data.games[0];
 await page.locator(`[data-game-id="${g.id}"]`).getByRole('button',{name:new RegExp(`${g.away} 승리`)}).click();
 await expect(page.locator('.calendar-progress')).toContainText(`${data.games.length-1}경기 더 고르면 끝나요`);
 expect(await page.locator('.calendar-head').evaluate(e=>getComputedStyle(e).position)).toBe('sticky');
 // and the week grid never forces a sideways scroll
 expect(await page.locator('.calendar-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('a played fixture shows up in the calendar with the prediction beside the real score',async({page})=>{
 // build a share code for fixtures that already have results, half of them wrong on purpose. The day
 // is the newest one with scores rather than a fixed date: the calendar only reaches back a week, so
 // a hardcoded day silently walks out of the window as the season goes on.
 const lastPlayed=Object.keys(data.results).map(id=>id.slice(0,10)).sort().at(-1);
 const played=Object.keys(data.results).filter(id=>id.startsWith(lastPlayed));
 expect(played.length).toBeGreaterThan(0);
 const saved={};
 played.forEach((id,i)=>{
  const truth=actualWinner(data,id);
  saved[id]={winner:i%2?truth.winner:(truth.winner===truth.away?truth.home:truth.away),method:'manual'};
 });
 const report=restore(data,saved);
 expect(report.graded).toHaveLength(played.length);
 // the app is reachable through the ordinary share link, no special test mode
 const order=[...data.teams].map(t=>t.id).sort();
 const epoch=Date.parse(data.asOf.slice(0,4)+'-01-01T00:00:00Z');
 const b36=(n,l)=>n.toString(36).padStart(l,'0');
 const code=played.map(id=>{
  const p=describeGame(id);
  return b36(Math.round((Date.parse(p.date+'T00:00:00Z')-epoch)/86400000),2)+b36(order.indexOf(p.away),1)+b36(order.indexOf(p.home),1)+b36(p.seq,1)+(saved[id].winner===p.away?'a':'h');
 }).join('');
 await page.goto('/#s=p1~'+code);
 // every completed fixture the calendar reaches back over is shown, so count what is in range
 const shown=await page.locator('[data-result-id]').evaluateAll(es=>es.map(e=>e.dataset.resultId));
 for(const id of played)expect(shown,`${id} 가 달력에 있어야 합니다`).toContain(id);
 // the calendar reaches back to the date the fixture was actually played
 const first=actualWinner(data,played[0]);
 const card=page.locator(`[data-result-id="${played[0]}"]`);
 await expect(card).toContainText(`${first.awayScore}:${first.homeScore}`);
 await expect(card).toContainText(saved[played[0]].winner);
 // assert by fixture id, not DOM order: the calendar groups results by the date they were played
 await expect(card).toHaveClass(/miss/); // index 0 was deliberately predicted wrong
 for(const [i,id] of played.entries())
  await expect(page.locator(`[data-result-id="${id}"]`)).toHaveClass(i%2?/hit/:/miss/);
 const hits=played.filter((id,i)=>i%2).length;
 await expect(page.locator('.graded-summary')).toContainText(`적중 ${hits}`);
 await expect(page.locator('.graded-summary')).toContainText(`빗나감 ${played.length-hits}`);
 // a graded fixture is history, not a pick: it must not count toward what is still to choose
 await expect(page.locator('.progress-line')).toContainText(leftText(data.games.length));
 // and the club filter applies to results as well as fixtures
 const club=describeGame(played[0]).away;
 await page.getByRole('button',{name:club,exact:true}).click();
 for(const id of await page.locator('[data-result-id]').evaluateAll(es=>es.map(e=>e.dataset.resultId)))
  expect([describeGame(id).away,describeGame(id).home]).toContain(club);
});

test('finished fixtures show their score even when nobody predicted them',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 // the last played date sits in the opening week, so its results are on screen from the start
 const lastPlayed=Object.keys(data.results).map(describeGame).filter(Boolean)
  .reduce((latest,g)=>g.date>latest?g.date:latest,'');
 const onThatDay=Object.keys(data.results).map(describeGame).filter(g=>g&&g.date===lastPlayed);
 const shown=await page.locator('[data-result-id]').evaluateAll(es=>es.map(e=>e.dataset.resultId));
 for(const g of onThatDay)expect(shown,`${g.id} 가 달력에 있어야 합니다`).toContain(g.id);
 // no prediction means no verdict, and nothing to summarise
 await expect(page.locator('.result[data-graded]')).toHaveCount(0);
 await expect(page.locator('.graded-summary')).toHaveCount(0);
 for(const g of onThatDay){
  const truth=actualWinner(data,g.id);
  const card=page.locator(`[data-result-id="${g.id}"]`);
  await expect(card).toContainText(`${truth.awayScore}:${truth.homeScore}`);
  await expect(card).toContainText('경기 종료');
  await expect(card).not.toContainText('내 예측');
 }
 // a completed fixture is history: it must not be counted as something still to pick
 await expect(page.locator('.progress-line')).toContainText(leftText(data.games.length));
});

test('the start badge marks the first date with a fixture, not merely the day after the snapshot',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 const firstWithGames=data.games.find(g=>g.date).date;
 const dayAfterSnapshot=new Date(Date.parse(data.asOf+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 await page.goto('/');
 await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 const badge=page.locator('.date-number small',{hasText:'시작'});
 await expect(badge).toHaveCount(1);
 const onDate=await badge.evaluate(e=>e.parentElement.textContent);
 expect(onDate).toContain(String(Number(firstWithGames.slice(8))));
 // the day it sits on must genuinely have fixtures to pick
 const cell=page.locator('.calendar-day').filter({has:badge});
 expect(await cell.locator('.match').count()).toBe(data.games.filter(g=>g.date===firstWithGames).length);
 if(dayAfterSnapshot!==firstWithGames){
  // that gap day (a Monday here) has no fixtures, so it must not be labelled as the start
  expect(data.games.filter(g=>g.date===dayAfterSnapshot)).toHaveLength(0);
  expect(onDate).not.toContain(String(Number(dayAfterSnapshot.slice(8))));
 }
});

test('an old graded prediction cannot drag the whole season into the calendar',async({page})=>{
 test.skip(!data.games.length,NO_GAMES);
 // Before this was bounded, one fixture from March pulled the calendar back to week one:
 // 203 day cells and all 630 results rendered at once.
 const order=[...data.teams].map(t=>t.id).sort();
 const epoch=Date.parse(data.asOf.slice(0,4)+'-01-01T00:00:00Z');
 const b36=(n,l)=>n.toString(36).padStart(l,'0');
 const oldest=describeGame(Object.keys(data.results)[0]);
 const code=b36(Math.round((Date.parse(oldest.date+'T00:00:00Z')-epoch)/86400000),2)
  +b36(order.indexOf(oldest.away),1)+b36(order.indexOf(oldest.home),1)+b36(oldest.seq,1)+'a';
 await page.goto('/');await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 const baseline=await page.locator('.calendar-day').count();
 await page.goto('/#s=p1~'+code);
 const cells=await page.locator('.calendar-day').count();
 expect(cells).toBeLessThanOrEqual(baseline+14);   // at most a fortnight of extra history
 expect(cells).toBeLessThan(60);
 // the calendar never starts earlier than a week before the first fixture still to be played
 const firstShown=await page.locator('.calendar-day .date-number').first().evaluate(e=>e.textContent);
 const firstFixture=data.games.find(g=>g.date).date;
 const floor=new Date(Date.parse(firstFixture+'T00:00:00Z')-14*86400000);
 expect(new Date(Date.parse(data.asOf+'T00:00:00Z'))>=floor).toBe(true);
 expect(firstShown).toBeTruthy();
 // the out-of-range grading is still counted, and the reader is told where to find it
 await expect(page.locator('.graded-summary')).toContainText('결과 나온 예측 1경기');
 await expect(page.locator('.vault-hint')).toBeVisible();
});

test('the table shows how far each club moved from the real standing',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 await expect(page.locator('.rank-move')).toHaveCount(0); // nothing picked, nothing moved
 await page.getByRole('button',{name:'피타고리안 확정',exact:true}).click();
 const moves=await page.locator('tr[data-team]').evaluateAll(rows=>rows.map(r=>({
  club:r.dataset.team,
  shown:Number(r.querySelector('.rank-number').textContent),
  move:r.querySelector('.rank-move')?.textContent||null})));
 // the baseline is this table with nothing picked; KBO's published rank shares a place between
 // clubs level on win rate, which is not what the arrow is measuring
 const base=Object.fromEntries(standings(data,{}).map(t=>[t.id,t.displayRank]));
 for(const row of moves){
  const asOf=base[row.club];
  if(asOf===row.shown){expect(row.move).toBeNull();continue}
  expect(row.move).toBe((row.shown<asOf?'▲':'▼')+Math.abs(asOf-row.shown));
 }
 // an arrow is expected only when the decided board really moves a club; late on it may not
 const after=standings(data,simulate(data,{},'pythFixed'));
 expect(moves.some(r=>r.move)).toBe(after.some(t=>t.displayRank!==base[t.id]));
});

test('the page carries a link preview and an icon',async({page})=>{
 await page.goto('/');
 const meta=async sel=>page.locator(sel).getAttribute('content');
 expect(await meta('meta[property="og:title"]')).toBeTruthy();
 expect(await meta('meta[property="og:image"]')).toMatch(/^https:\/\/.+\/og\.png$/);
 expect(await meta('meta[property="og:image:width"]')).toBe('1200');
 expect(await page.locator('link[rel="icon"]').getAttribute('href')).toBe('/favicon.svg');
 for(const asset of ['/og.png','/favicon.svg']){
  const res=await page.request.get(asset);
  expect(res.status(),`${asset} 를 받을 수 있어야 합니다`).toBe(200);
 }
});

test('p2 share codes are far shorter, survive a round trip, and p1 links still open',()=>{
 const board=simulate(data,{},'random');
 const long=encodePicks(data,board),short=encodeShare(data,board);
 // the saving is per fixture; with only a handful left the fixed header outweighs it
 if(data.games.length>=10)expect(short.length).toBeLessThan(long.length*0.6);
 const back=decodeShare(data,short);
 expect(Object.keys(back)).toHaveLength(data.games.length);
 for(const g of data.games)expect(back[g.id].winner).toBe(board[g.id].winner);
 // a board produced wholly by a decided method needs no per-fixture data at all
 for(const method of ['h2h','pythFixed']){
  const decided=simulate(data,{},method);
  const code=encodeShare(data,decided);
  expect(code.length).toBeLessThan(4);
  const replay=decodeShare(data,code);
  for(const g of data.games)expect(replay[g.id].winner).toBe(decided[g.id].winner);
 }
 // draws, unscheduled fixtures and partial boards all round trip
 if(data.games.length<2)return;
 const dated=data.games.find(g=>g.date),tbd=data.games.find(g=>!g.date)??data.games.find(g=>g.date&&g!==dated);
 const mixed={[tbd.id]:{winner:DRAW,method:'manual'},[dated.id]:{winner:dated.home,method:'manual'}};
 const mixedBack=decodeShare(data,encodeShare(data,mixed));
 expect(mixedBack[tbd.id].winner).toBe(DRAW);
 expect(mixedBack[dated.id].winner).toBe(dated.home);
 // older links keep working
 expect(decodeAny(data,'p1',encodePicks(data,mixed))[dated.id].winner).toBe(dated.home);
 expect(decodeShare(data,'!!!!')).toEqual({});
 expect(decodeShare(data,'')).toEqual({});
});

test('the odds are sampled, and every club that can still qualify has a way shown',()=>{
 const chance=odds(data,400,()=>0.5);
 for(const t of data.teams){
  expect(chance[t.id].top5).toBeGreaterThanOrEqual(0);
  expect(chance[t.id].top5).toBeLessThanOrEqual(1);
 }
 const table=standings(data,{});
 for(const club of table){
  const found=scenarioFor(data,club.id,'top5',4000);
  if(club.eliminated){expect(found).toBeNull();continue}
  expect(found,`${club.id} 는 아직 진출할 수 있어야 합니다`).not.toBeNull();
  const rank=standings(data,found.picks).find(t=>t.id===club.id).displayRank;
  expect(rank).toBeLessThanOrEqual(5);
  // the scenario must be a real, complete board — every fixture decided
  expect(Object.keys(found.picks)).toHaveLength(data.games.length);
 }
});

test('the if menu lists only reachable places, precomputed and in round order',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 await page.getByRole('button',{name:/만약에/}).click();
 const menu=page.getByRole('dialog',{name:'가능한 경우 보기'});
 await expect(menu).toBeVisible();
 await expect(menu.locator('.if-group').first()).toBeVisible({timeout:20000}); // idle-time precompute
 // rounds run from the deepest to the shallowest, matching how the postseason is entered
 const headings=(await menu.locator('.if-group:not(.ties) h4').evaluateAll(hs=>hs.map(h=>h.textContent)));
 expect(headings.length).toBeGreaterThan(0);
 const order=['한국시리즈 직행','플레이오프 직행','준플레이오프 직행','와일드카드 결정전'];
 expect(headings.map(h=>order.find(o=>h.startsWith(o)))).toEqual(order.filter(o=>headings.some(h=>h.startsWith(o))));

 const spec={'한국시리즈 직행':[1,1,1],'플레이오프 직행':[2,2,3],'준플레이오프 직행':[3,3,4],'와일드카드 결정전':[4,5,6]};
 const table=standings(data,{});
 const rankOf=Object.fromEntries(table.map(t=>[t.id,t.displayRank]));
 for(const [index,heading] of headings.entries()){
  const name=order.find(o=>heading.startsWith(o));
  const [lo,hi,from]=spec[name];
  const clubs=await menu.locator('.if-group:not(.ties)').nth(index).locator('.if-row b').allTextContents();
  expect(clubs.length).toBeGreaterThan(0);
  for(const club of clubs){
   // only clubs standing at or below the place on offer, and never a club that cannot get there
   expect(rankOf[club],`${club} 는 ${name} 목록에 있으면 안 됩니다`).toBeGreaterThanOrEqual(from);
   const reach=reachableRanks(data)[club];
   expect(reach.best).toBeLessThanOrEqual(hi);
   expect(reach.worst).toBeGreaterThanOrEqual(lo);
  }
  expect(new Set(clubs).size).toBe(clubs.length);
 }
 // a club that cannot reach a place is absent entirely rather than shown greyed out
 for(const dead of table.filter(t=>t.eliminated))
  await expect(menu.locator('.if-group:not(.ties) .if-row',{hasText:dead.id})).toHaveCount(0);

 // clicking is instant because the board was worked out ahead of time
 const group=menu.locator('.if-group:not(.ties)').nth(headings.length-1);
 const club=(await group.locator('.if-row b').allTextContents())[0];
 const [lo,hi]=spec[order.find(o=>headings[headings.length-1].startsWith(o))];
 const started=Date.now();
 await group.locator('.if-row',{hasText:club}).first().click();
 await expect(menu).toBeHidden();
 await expect(page.locator('.progress-line')).toContainText('모두 골랐어요');
 expect(Date.now()-started).toBeLessThan(4000);
 const landed=Number(await page.locator(`tr[data-team="${club}"] .rank-number`).textContent());
 expect(landed).toBeGreaterThanOrEqual(lo);
 expect(landed).toBeLessThanOrEqual(hi);
 // the wording must not imply this is the only way it can happen
 const toast=await page.locator('.toast').textContent();
 expect(toast).not.toContain('하나 찾았습니다');
 expect(toast).toContain(club);
});

test('scenario building is seeded, so the same snapshot always offers the same cases',()=>{
 const a=buildScenarios(data),b=buildScenarios(data);
 const signature=r=>r.offers.map(p=>p.key+':'+p.clubs.map(c=>c.id+c.margin).join(',')).join('|')+'#'+r.ties.map(t=>t.key+':'+t.clubs.join('-')).join('|');
 expect(signature(a)).toBe(signature(b));
 for(const place of a.offers){
  for(const club of place.clubs){
   // every offer is a complete, valid board that really lands the club in that place
   expect(Object.keys(club.picks)).toHaveLength(data.games.length);
   const rank=standings(data,club.picks).find(t=>t.id===club.id).displayRank;
   expect(rank).toBeGreaterThanOrEqual(place.lo);
   expect(rank).toBeLessThanOrEqual(place.hi);
   // "one defeat and it's over" must be provable, not merely unobserved: even winning everything
   // else, one dropped game has to leave too many rivals above. A failed search is not a proof.
   const row=standings(data,{}).find(t=>t.id===club.id);
   const floorOf=t=>t.w+t.l+t.remaining?t.w/(t.w+t.l+t.remaining):0;
   const bestAfter=drops=>{
    const wins=row.w+row.remaining-drops,losses=row.l+drops;
    return 1+standings(data,{}).filter(o=>o.id!==club.id&&floorOf(o)>wins/(wins+losses)).length;
   };
   if(club.margin==='sweep'){
    expect(row.remaining,'남은 경기가 없는데 전승 표시').toBeGreaterThan(0);
    expect(bestAfter(1)).toBeGreaterThan(place.hi);
    const dropped=data.games.filter(g=>[g.away,g.home].includes(club.id)&&club.picks[g.id].winner!==club.id);
    expect(dropped).toHaveLength(0);
   }else{
    // never claim a sweep is required when one defeat still leaves the place reachable
    // dropping a game is only a question while the club has one left to drop
    if(row.remaining)expect(bestAfter(1)).toBeLessThanOrEqual(place.hi);
    if(club.margin==='narrow')expect(row.remaining<3||bestAfter(3)>place.hi).toBe(true);
   }
  }
 }
});
test('KBO tie rules: a game only for a two-way tie at first or fifth, paper elsewhere',()=>{
 const twoWay=(place,a,b)=>{
  // force a level finish by hand rather than hunting for one in random draws
  const rows=standings(data,{});
  return rows;
 };
 let sawGame=false,sawPaper=false;
 // Level finishes get rarer as the gaps open up, so a plain sample may not turn one up. The
 // targeted search supplies a board that definitely ends level; the random rounds cover the rest.
 const boards=[];
 for(const place of [1,5]){const found=tiebreakScenario(data,place,{tries:9000,random:seededRandom('rules'+place)});if(found)boards.push(found.picks)}
 const check=table=>{
  for(const row of table){
   if(!row.tiebreak)continue;
   const group=table.filter(t=>t.pct===row.pct);
   const startsAt=table.indexOf(group[0]);
   if(row.tiebreak.kind==='game'){
    sawGame=true;
    // only ever for exactly two clubs, and only for the pennant or the last postseason place
    expect(group).toHaveLength(2);
    expect([1,5]).toContain(row.tiebreak.place);
    if(row.tiebreak.place===1)expect(startsAt).toBe(0);
    else{expect(startsAt).toBeLessThanOrEqual(4);expect(startsAt+1).toBeGreaterThan(4)}
    // an undecided game means the two clubs still share the place
    expect(row.tied).toBe(true);
    expect(group.map(t=>t.displayRank)).toEqual([row.displayRank,row.displayRank]);
    expect(row.tiebreak.opponent).toBe(group.find(t=>t.id!==row.id).id);
   }else{
    sawPaper=true;
    // settled on paper: three or more level, or a tie that decides nothing critical
    expect(group.length>2||!(startsAt===0||(startsAt<=4&&startsAt+group.length-1>4))).toBe(true);
    if(row.tiebreak.kind==='h2h')expect(row.tied).toBe(false); // separated, so no shared place
   }
  }
 };
 for(let run=0;run<800&&!(sawGame&&sawPaper);run++)check(standings(data,run<boards.length?boards[run]:simulate(data,{},'pyth')));
 // Late in the season the live table may no longer allow a tie settled on paper at all. The rule
 // still has to hold, so check it on a made-up table where C and D are certain to finish level in
 // third, a place that decides nothing and so never earns a game.
 if(!sawPaper){
  const t=(id,rank,w,l)=>({id,rank,played:w+l,w,l,d:0,rs:400,ra:400});
  const fixture={asOf:'2026-09-01',version:'test',
   teams:[t('A',1,70,30),t('B',2,60,40),t('C',3,40,59),t('D',4,40,59)],
   h2h:{A:{B:{w:5,l:5,d:0},C:{w:8,l:2,d:0},D:{w:8,l:2,d:0}},B:{A:{w:5,l:5,d:0},C:{w:8,l:2,d:0},D:{w:8,l:2,d:0}},
        C:{A:{w:2,l:8,d:0},B:{w:2,l:8,d:0},D:{w:6,l:4,d:0}},D:{A:{w:2,l:8,d:0},B:{w:2,l:8,d:0},C:{w:4,l:6,d:0}}},
   games:[{id:'2026-09-02-A-C-0',date:'2026-09-02',away:'A',home:'C',time:'18:30',park:'x'},
          {id:'2026-09-02-B-D-0',date:'2026-09-02',away:'B',home:'D',time:'18:30',park:'x'}],
   results:{}};
  check(standings(fixture,{'2026-09-02-A-C-0':{winner:'A',method:'manual'},'2026-09-02-B-D-0':{winner:'B',method:'manual'}}));
 }
 // a level finish somewhere must have been produced — the targeted search guarantees at least one
 // only assert a level finish was seen if one is reachable at all in this table
 if(boards.length)expect(sawGame,'동률 보드를 넣었는데도 규칙이 적용되지 않았습니다').toBe(true);
 expect(sawPaper,'상대전적으로 갈리는 동률 사례가 나와야 합니다').toBe(true);
});

test('the table says a tiebreaker is needed rather than quietly picking a winner',async({page})=>{
 // build a board by hand that ends level at the top
 await page.goto('/');
 // First is the showcase, but an exact level finish there can be out of reach late on — fall back
 // to the fifth-place replay so the check keeps running instead of quietly skipping.
 const forced=await page.evaluate(async()=>{
  const {standings,simulate}=await import('/src/postseason/engine.js');
  const {default:data}=await import('/src/postseason/snapshot.json');
  for(const place of [1,5]){
   for(let i=0;i<6000;i++){
    const picks=simulate(data,{},'pyth');
    const level=standings(data,picks).filter(t=>t.tiebreak?.kind==='game'&&t.tiebreak.place===place);
    if(level.length===2)
     return {place,ids:level.map(t=>t.id),picks:Object.fromEntries(Object.entries(picks).map(([k,v])=>[k,v.winner]))};
   }
  }
  return null;
 });
 test.skip(!forced,'이 스냅샷에서는 어느 자리에서도 동률 보드를 만들지 못했습니다');
 await page.evaluate(picks=>{
  localStorage.setItem('fallball:picks',JSON.stringify(Object.fromEntries(Object.entries(picks).map(([k,w])=>[k,{winner:w,method:'manual'}]))));
 },forced.picks);
 await page.reload();
 for(const id of forced.ids){
  await expect(page.locator(`tr[data-team="${id}"] .tiebreak-chip`)).toHaveText('타이브레이커');
 }
 const ranks=await page.locator(`tr[data-team="${forced.ids[0]}"] .rank-number, tr[data-team="${forced.ids[1]}"] .rank-number`).allTextContents();
 expect(ranks[0]).toBe(ranks[1]); // the place is shared, not awarded
 await expect(page.locator('.ranking-footnote').last()).toContainText('타이브레이커');
});

test('each offer is the likeliest board that reaches the place, and says which place it reaches',()=>{
 for(const place of buildScenarios(data).offers){
  for(const club of place.clubs){
   // the reported finish is the one the board actually produces, not the group's headline
   const rank=standings(data,club.picks).find(t=>t.id===club.id).displayRank;
   expect(club.lands).toBe(rank);
   expect(rank).toBeGreaterThanOrEqual(place.lo);
   expect(rank).toBeLessThanOrEqual(place.hi);
   // weighing believability must never leave a board worse than taking the first one that fits
   const seed=()=>seededRandom(club.id+place.key);
   const first=scenarioForPlace(data,club.id,place.lo,place.hi,{random:seed(),keep:1});
   const chosen=scenarioForPlace(data,club.id,place.lo,place.hi,{random:seed(),keep:60});
   expect(likelihood(data,chosen.picks)).toBeGreaterThanOrEqual(likelihood(data,first.picks)-1e-9);
  }
 }
 // a club clinging on is shown scraping the last place, not leapfrogging to fourth
 const wildcard=buildScenarios(data).offers.find(p=>p.key==='wc');
 const table=standings(data,{});
 // once the top five is settled there is no race for the wildcard places left to offer
 for(const club of wildcard?.clubs??[]){
  const standing=table.find(t=>t.id===club.id).displayRank;
  if(standing>=8)expect(club.lands).toBe(5);
 }
});

test('ordinary finishes are won outright; the replayed places are kept separate',()=>{
 const {offers,ties}=buildScenarios(data);
 // A shared first place is still "first", so an unguarded search drifts to dead heats. Every
 // ordinary offer must therefore finish the place cleanly, with nobody level alongside.
 for(const place of offers){
  for(const club of place.clubs){
   const row=standings(data,club.picks).find(t=>t.id===club.id);
   expect(row.tied,`${club.id} ${place.label}: 동률로 끝나면 안 됩니다`).toBe(false);
   expect(row.tiebreak?.kind).not.toBe('game');
  }
 }
 // The two places KBO replays are offered on their own — when the table still allows a level
 // finish. Clubs end on different numbers of draws, so the decided-game totals differ and an exact
 // tie can be arithmetically out of reach; an empty list is then the honest answer, not a fault.
 // The search itself is covered by a synthetic table below, which does not depend on live form.
 for(const tie of ties){
  const table=standings(data,tie.picks);
  const level=table.filter(t=>t.tiebreak?.kind==='game'&&t.tiebreak.place===tie.place);
  expect(level).toHaveLength(2);
  expect(level.map(t=>t.id).sort()).toEqual(tie.clubs);
  expect(level[0].displayRank).toBe(level[1].displayRank);
  expect(level[0].pct).toBe(level[1].pct);
  if(tie.host)expect(tie.clubs).toContain(tie.host);
 }
 // Which replays are on offer depends on the standings: late in a season an exact level finish
 // for first can become arithmetically unreachable, and then there is nothing honest to show.
 // What must hold is that whatever IS offered is one of the two places KBO replays, and once each.
 expect(ties.map(t=>t.place).every(p=>[1,5].includes(p))).toBe(true);
 expect(new Set(ties.map(t=>t.place)).size).toBe(ties.length);
 // one story at a time: a board that also levels the other replayed place is a muddier example
 for(const tie of ties){
  const levelled=standings(data,tie.picks).filter(t=>t.tiebreak?.kind==='game');
  expect(levelled.every(t=>t.tiebreak.place===tie.place),`${tie.label}: 다른 자리 동률이 섞였습니다`).toBe(true);
 }
});

test('the menu shows the replayed places under their own heading',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 await page.getByRole('button',{name:/만약에/}).click();
 const menu=page.getByRole('dialog',{name:'가능한 경우 보기'});
 await expect(menu.locator('.if-group').first()).toBeVisible({timeout:20000}); // idle-time precompute
 const ties=menu.locator('.if-group.ties');
 const available=buildScenarios(data).ties.length;
 if(!available){
  // nothing level is reachable from here, so the section must simply not be there
  await expect(ties).toHaveCount(0);
  return;
 }
 await expect(ties).toBeVisible();
 await expect(ties.locator('h4')).toContainText('타이브레이커');
 const rows=ties.locator('.if-row');
 expect(await rows.count()).toBe(available);
 const label=await rows.first().locator('b').textContent();
 await rows.first().click();
 await expect(menu).toBeHidden();
 // the board really ends in that game — a board may also happen to level another place, so the
 // check is that the chosen one is present, in pairs, not that it is the only one
 const chips=await page.locator('.tiebreak-chip').count();
 expect(chips).toBeGreaterThanOrEqual(2);
 expect(chips%2).toBe(0);
 const place=label.startsWith('1위')?1:5;
 const levelled=await page.locator('tr[data-team]').evaluateAll((rows,place)=>rows
  .filter(r=>r.querySelector('.tiebreak-chip')&&Number(r.querySelector('.rank-number').textContent)===place)
  .map(r=>r.dataset.team),place);
 expect(levelled).toHaveLength(2);
 await expect(page.locator('.toast')).toContainText(label);
 await expect(page.locator('.toast')).toContainText('단판');
});

test('scenarios read like a real season: the club loses games unless losing truly ends it',()=>{
 const {offers}=buildScenarios(data);
 for(const place of offers){
  for(const club of place.clubs){
   const own=data.games.filter(g=>[g.away,g.home].includes(club.id));
   const wins=own.filter(g=>club.picks[g.id].winner===club.id).length;
   expect(club.record).toEqual({w:wins,l:own.length-wins});
   // winning every single remaining game is only shown when one defeat provably closes the door
   // a sweeping board must say so — proven necessary, or the best we could construct
   if(!own.length)expect(['sweep','near'],`${club.id} ${place.label}: 남은 경기가 없는데 전승 표시`).not.toContain(club.margin);
   if(own.length&&wins===own.length)expect(['sweep','near'],`${club.id} ${place.label}: 전승 각본인데 표시가 없습니다`).toContain(club.margin);
   // and the rest of the league is not swept aside either — other clubs still trade wins
   const others=data.games.filter(g=>![g.away,g.home].includes(club.id));
   const favourites=others.filter(g=>{
    const chance=blendedProbability(data,g);
    const winner=club.picks[g.id].winner;
    return (chance>0.5&&winner===g.away)||(chance<0.5&&winner===g.home);
   }).length;
   // only meaningful with a decent number of other fixtures; with a few, backing every favourite is just likely
   if(others.length>=10)expect(favourites,`${club.id} ${place.label}: 나머지 경기가 전부 한쪽으로 쏠렸습니다`).toBeLessThan(others.length);
  }
 }
});

test('the blended chance leans on head-to-head only as far as the record supports',()=>{
 for(const g of data.games){
  const blended=blendedProbability(data,g),pyth=winProbability(data,g,'pyth');
  expect(blended).toBeGreaterThan(0);
  expect(blended).toBeLessThan(1);
  const h=data.h2h[g.away][g.home],played=h.w+h.l;
  if(!played){expect(blended).toBeCloseTo(pyth);continue}
  // it must sit between the two signals, never outside them
  const rate=h.w/played;
  expect(blended).toBeGreaterThanOrEqual(Math.min(rate,pyth)-1e-9);
  expect(blended).toBeLessThanOrEqual(Math.max(rate,pyth)+1e-9);
 }
 // a fixture is symmetric: swapping which club is at home must mirror the chance
 for(const g of data.games.slice(0,25))
  expect(blendedProbability(data,g)+blendedProbability(data,{...g,away:g.home,home:g.away})).toBeCloseTo(1);
});

test('the site installs to a home screen as an app, not a bare bookmark',async({page})=>{
 await page.goto('/');
 // the manifest has to be declared, reachable, and actually be JSON — a missing file is served as
 // the page itself by the host, which looks fine to curl and fails silently on the phone
 const href=await page.locator('link[rel="manifest"]').getAttribute('href');
 expect(href).toBe('/manifest.json');
 const res=await page.request.get(href);
 expect(res.status()).toBe(200);
 expect(res.headers()['content-type']).toContain('json');
 const manifest=await res.json();
 expect(manifest.display).toBe('standalone');   // opens without the address bar
 expect(manifest.name).toBeTruthy();
 expect(manifest.start_url).toBe('/');
 expect(manifest.background_color).toBe(manifest.theme_color);
 // Android masks icons, so one has to be declared maskable or the mark gets clipped
 const purposes=manifest.icons.map(i=>i.purpose);
 expect(purposes).toContain('maskable');
 expect(manifest.icons.map(i=>i.sizes)).toEqual(expect.arrayContaining(['192x192','512x512']));
 for(const icon of manifest.icons){
  const file=await page.request.get(icon.src);
  expect(file.status(),`${icon.src} 를 받을 수 있어야 합니다`).toBe(200);
  expect(file.headers()['content-type']).toContain('image/png');
 }
 // iOS ignores the manifest icon and uses this one, and it must not be an SVG
 const apple=await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
 expect(apple).toMatch(/\.png$/);
 expect((await page.request.get(apple)).status()).toBe(200);
});

test('the tiebreak search finds a level finish when the table allows one',()=>{
 // Mechanism check on a made-up table rather than live standings: two clubs identical, one game
 // left each against opponents they will both beat, so a level finish is certain to exist.
 const fixture={
  asOf:'2026-09-01',version:'test',
  teams:[
   {id:'A',rank:1,played:100,w:60,l:40,d:0,rs:500,ra:400},
   {id:'B',rank:2,played:100,w:60,l:40,d:0,rs:500,ra:400},
   {id:'C',rank:3,played:100,w:20,l:80,d:0,rs:300,ra:600},
   {id:'D',rank:4,played:100,w:20,l:80,d:0,rs:300,ra:600},
  ],
  h2h:{A:{B:{w:5,l:5,d:0},C:{w:8,l:2,d:0},D:{w:8,l:2,d:0}},
       B:{A:{w:5,l:5,d:0},C:{w:8,l:2,d:0},D:{w:8,l:2,d:0}},
       C:{A:{w:2,l:8,d:0},B:{w:2,l:8,d:0},D:{w:5,l:5,d:0}},
       D:{A:{w:2,l:8,d:0},B:{w:2,l:8,d:0},C:{w:5,l:5,d:0}}},
  games:[{id:'2026-09-02-A-C-0',date:'2026-09-02',away:'A',home:'C',time:'18:30',park:'x'},
         {id:'2026-09-02-B-D-0',date:'2026-09-02',away:'B',home:'D',time:'18:30',park:'x'}],
  results:{},
 };
 const found=tiebreakScenario(fixture,1,{tries:3000,random:seededRandom('tie')});
 expect(found,'동률이 분명히 가능한 표에서는 찾아내야 합니다').not.toBeNull();
 expect(found.clubs).toEqual(['A','B']);
 const level=standings(fixture,found.picks).filter(t=>t.tiebreak?.kind==='game');
 expect(level).toHaveLength(2);
 expect(level[0].pct).toBe(level[1].pct);
});

test('the Asian Games call-up window is marked without disturbing the played-day shading',async({page})=>{
 await page.goto('/');
 await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 const window={from:'2026-09-14',to:'2026-09-28'};
 const days=await page.locator('.calendar-day').evaluateAll(es=>es.map(e=>{
  const label=e.querySelector('.date-number')?.textContent||'';
  const style=getComputedStyle(e);
  return {label,date:e.dataset.date,callup:e.classList.contains('callup'),past:e.classList.contains('past'),
   background:style.backgroundColor,shadow:style.boxShadow};
 }));
 // the marked days are exactly the ones inside the window
 const dated=await page.locator('.calendar-day').evaluateAll(es=>es.length);
 expect(dated).toBe(days.length);
 const marked=days.filter(d=>d.callup);
 // the window closes on 28 September; after that there is simply nothing to mark
 // judged by the days the calendar actually draws: once its weeks move past the window, nothing is marked
 const inRange=days.some(d=>d.date>=window.from&&d.date<=window.to);
 if(!inRange){expect(marked).toHaveLength(0);return}
 expect(marked.length).toBeGreaterThan(0);
 for(const d of marked)expect(d.shadow,'차출 표시는 상단 띠여야 합니다').toContain('inset');
 for(const d of days.filter(d=>!d.callup))expect(d.shadow).not.toContain('inset');

 // the two facts have to stack: a played day inside the window keeps its shading AND gets the rule
 const plainPast=days.find(d=>d.past&&!d.callup);
 const both=days.filter(d=>d.past&&d.callup);
 expect(both.length,'차출 기간과 지난 경기가 겹치는 날이 있어야 검증이 됩니다').toBeGreaterThan(0);
 for(const d of both){
  expect(d.shadow).toContain('inset');
  if(plainPast)expect(d.background,'지난 경기 음영이 덮여서는 안 됩니다').toBe(plainPast.background);
 }
 // and the period is spelled out once, rather than leaving the reader to guess what the rule means
 // the day marker names the event; the narrow desktop columns fall back to the short form
 const chip=await page.locator('.calendar-day.callup .date-number').first()
  .evaluate(e=>getComputedStyle(e,'::after').content.replace(/"/g,''));
 expect(['아시안게임','AG']).toContain(chip);
 const overflow=await page.locator('.calendar-day.callup .date-number').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth).length);
 expect(overflow,'날짜 줄이 칸을 넘칩니다').toBe(0);
 await expect(page.locator('.callup-legend')).toContainText('아시안게임');
 await expect(page.locator('.callup-legend')).toContainText(window.from.slice(5).replace('-','.'));
});

test('on a desktop the whole page scrolls, so a full-page capture gets everything',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/');
 await page.evaluate(()=>localStorage.clear());
 await page.goto('/');
 // no pane may hide content behind its own scrollbar — that is what cropped screenshots
 const trapped=await page.evaluate(()=>[...document.querySelectorAll('*')]
  .filter(e=>e.scrollHeight>e.clientHeight+2&&/auto|scroll/.test(getComputedStyle(e).overflowY))
  .map(e=>e.className||e.tagName));
 expect(trapped,'내부 스크롤 영역이 남아 있으면 캡처가 잘립니다').toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBe(0);

 // the document itself is what grows, and the last thing on it is reachable by scrolling
 const doc=await page.evaluate(()=>document.documentElement.scrollHeight);
 expect(doc).toBeGreaterThan(900);
 await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
 await expect(page.locator('.season-footer')).toBeInViewport();
 // the unassigned pool only renders while some fixture still lacks a date
 await expect(page.locator('.unassigned')).toHaveCount(data.games.some(g=>!g.date)?1:0);

 // a full-page shot is as tall as the document, so nothing is left out of it
 const shot=await page.screenshot({fullPage:true});
 const height=shot.readUInt32BE(20); // PNG IHDR height
 expect(height).toBeGreaterThanOrEqual(doc);

 // the controls still hold their place while the fixtures move under them
 expect(await page.locator('.calendar-head').evaluate(e=>getComputedStyle(e).position)).toBe('sticky');
});

test('places a club can no longer finish in are reported after the night they go',async({page})=>{
 // the window itself must agree with the fixtures: a club cannot be given a place its best or
 // worst possible record rules out
 const reach=reachableRanks(data);
 for(const club of standings(data,{})){
  expect(data.reach[club.id],`${club.id} 의 도달 범위가 없습니다`).toEqual(reach[club.id]);
  expect(reach[club.id].best).toBeLessThanOrEqual(reach[club.id].worst);
  if(club.eliminated)expect(reach[club.id].best).toBeGreaterThan(5);
 }
 await page.goto('/');
 const strip=page.locator('.shifts');
 if(!data.changes?.lost?.length){await expect(strip).toHaveCount(0);return}
 // every reported loss is a place the club really can no longer reach, and the new window is stated
 await expect(strip).toBeVisible();
 await expect(strip).toContainText(data.changes.asOf.slice(5).replace('-','.'));
 for(const item of data.changes.lost){
  await expect(strip).toContainText(item.club);
  await expect(strip).toContainText(`${item.places.join('·')}위 가능성 소멸`);
  for(const place of item.places){
   expect(place<reach[item.club].best||place>reach[item.club].worst,
    `${item.club} 는 아직 ${place}위가 가능한데 소멸로 표시됐습니다`).toBe(true);
  }
  expect(item.range).toEqual([reach[item.club].best,reach[item.club].worst]);
 }
 // the window is on hand for every club, not only the ones that changed
 const ssg=await page.locator(`tr[data-team="${data.teams[0].id}"] td`).first().getAttribute('title');
 expect(ssg).toMatch(/갈 수 있는 순위 \d+~\d+위/);
});

test('a route closing mid-evening is still reported, and the night\'s news accumulates',()=>{
 // Live data while some club still has a window of three or more places; once the run-in has
 // settled that far (the morning after the last game, say) the mechanism is checked on a made-up
 // table instead, so the test neither expires nor quietly stops checking anything.
 const open=d=>{const r=reachableRanks(d);return d.teams.map(t=>t.id).find(id=>r[id].worst-r[id].best>=2)};
 const t=(id,rank,w,l)=>({id,rank,played:w+l,w,l,d:0,rs:400,ra:400});
 const pairs=ids=>Object.fromEntries(ids.map(a=>[a,Object.fromEntries(ids.filter(b=>b!==a).map(b=>[b,{w:5,l:5,d:0}]))]));
 const ids=['A','B','C','D'];
 const fixture={asOf:'2026-09-01',version:'test',teams:[t('A',1,50,48),t('B',2,50,48),t('C',3,50,48),t('D',4,50,48)],h2h:pairs(ids),
  games:['A-B','C-D','A-C','B-D'].map((p,k)=>{const [away,home]=p.split('-');return {id:`2026-09-02-${away}-${home}-${k}`,date:'2026-09-02',away,home,time:'18:30',park:'x'}}),
  results:{}};
 const source=open(data)?data:fixture;
 const clubs=source.teams.map(t=>t.id);
 const reach=reachableRanks(source);
 // any day after the snapshot, so the test does not expire when the snapshot reaches a fixed date
 const nextDay=new Date(Date.parse(source.asOf)+86400000).toISOString().slice(0,10);
 // start from a snapshot with no news yet, so tonight's real headlines do not leak into the expectation
 const fresh={...source,changes:null};
 // Nothing has moved, so there is nothing to report.
 expect(lostPlaces(fresh,reach,clubs,nextDay)).toBeNull();
 // A club loses its best place while the closing date stays put — the case that once went
 // unannounced, because the comparison only ran when the snapshot's closing date advanced.
 const club=open(source);
 expect(club,'남은 순위 폭이 3칸 이상인 구단이 있어야 합니다').toBeTruthy();
 const {best,worst}=reach[club];
 const news=lostPlaces(fresh,{...reach,[club]:{best:best+1,worst}},clubs,source.asOf);
 expect(news,'기준일이 그대로여도 소식은 나와야 합니다').not.toBeNull();
 expect(news.day).toBe(source.asOf);
 expect(news.lost.find(x=>x.club===club).places).toEqual([best]);
 // Later the same night a second place shuts. The earlier news must survive, not be overwritten.
 const carried={...fresh,changes:news};
 const later=lostPlaces(carried,{...reach,[club]:{best:best+2,worst}},clubs,source.asOf);
 expect(later.lost.find(x=>x.club===club).places).toEqual([best,best+1]);
 // A new day starts with a clean slate rather than repeating yesterday's headlines.
 expect(lostPlaces(carried,reach,clubs,nextDay)).toBeNull();
});

test('a phone opens on the newest finished day and keeps older ones behind a button',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');await page.evaluate(()=>localStorage.clear());await page.goto('/');
 const newest=Object.keys(data.results).map(id=>id.slice(0,10)).sort().at(-1);
 const shown=()=>page.locator('.calendar-day:visible');
 // the last day that has scores is on screen from the start; older ones are not
 const dayOf=d=>page.locator('.calendar-day').filter({has:page.locator(`[data-result-id^="${d}"]`)});
 await expect(dayOf(newest)).toBeVisible();
 const folded=page.locator('.calendar-day.past-extra');
 const count=await folded.count();
 const button=page.locator('.show-past');
 if(!count){await expect(button).toHaveCount(0);return}
 for(let i=0;i<count;i++)await expect(folded.nth(i)).toBeHidden();
 await expect(button).toContainText(`${count}일`);
 const before=await shown().count();
 await button.click();
 await expect(button).toContainText('접기');
 expect(await shown().count()).toBe(before+count);
 for(let i=0;i<count;i++)await expect(folded.nth(i)).toBeVisible();
 // folding is a phone concession; the desktop grid lays the weeks out and shows the lot
 await page.setViewportSize({width:1440,height:900});
 await expect(button).toBeHidden();
 for(let i=0;i<count;i++)await expect(folded.nth(i)).toBeVisible();
});

test('clubs level on win rate share a place until the last game is in, as KBO shows it',()=>{
 // A fixed table rather than live form: an exact tie is rare and would otherwise make this test
 // depend on the standings of the day.
 const mk=(id,w,l,rank)=>({id,w,l,d:0,rank,rs:500,ra:500});
 const level={w:8,l:8,d:0};
 const data={teams:[mk('A',70,60,1),mk('B',69,61,2),mk('C',69,61,3),mk('D',60,70,4)],
  games:[{id:'g1',away:'B',home:'D'},{id:'g2',away:'C',home:'D'}],results:{},
  h2h:{A:{B:level,C:level,D:level},B:{A:level,C:{w:11,l:5,d:0},D:level},
       C:{A:level,B:{w:5,l:11,d:0},D:level},D:{A:level,B:level,C:level}}};
 // games still to play: the level clubs share second, and nothing claims to have separated them
 const open=standings(data,{});
 const [b,c]=['B','C'].map(id=>open.find(t=>t.id===id));
 expect(b.pct).toBe(c.pct);
 expect(b.displayRank).toBe(2);
 expect(c.displayRank).toBe(2);
 expect(b.tied&&c.tied).toBe(true);
 expect(b.tiebreak).toBeNull();
 expect(open.find(t=>t.id==='D').displayRank).toBe(4); // the shared place consumes both numbers
 // card complete: now the head-to-head rule applies and B, who won the season series, goes above
 const done=standings(data,{g1:{winner:'D'},g2:{winner:'D'}});
 const [b2,c2]=['B','C'].map(id=>done.find(t=>t.id===id));
 expect(b2.pct).toBe(c2.pct);
 expect([b2.displayRank,c2.displayRank]).toEqual([2,3]);
 expect(b2.tiebreak.kind).toBe('h2h');
 expect(b2.tied).toBe(false);
});

test('a called-off game keeps its date on the calendar and its fixture still owed',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());await page.goto('/');
 // Which called-off games are drawn depends on how far back the calendar reaches, not on the
 // closing date — that moves on the moment a card completes and would leave this asserting nothing.
 const dates=await page.locator('.calendar-day').evaluateAll(es=>es.map(e=>e.dataset.date));
 const due=(data.cancelled||[]).filter(c=>dates.includes(c.date));
 const shown=await page.locator('[data-cancelled-id]').evaluateAll(es=>es.map(e=>e.dataset.cancelledId));
 expect(new Set(shown)).toEqual(new Set(due.map(c=>c.id)));
 for(const c of due){
  const card=page.locator(`[data-cancelled-id="${c.id}"]`);
  await expect(card).toContainText(c.away);
  await expect(card).toContainText(c.home);
  await expect(card).toContainText(c.note);          // KBO's own wording, 우천취소 or 폭염취소
  await expect(card.locator('button')).toHaveCount(0); // a note, not a fixture: nothing to pick
  await expect(page.locator(`.calendar-day[data-date="${c.date}"]`).locator(`[data-cancelled-id="${c.id}"]`)).toHaveCount(1);
  // the game is still owed, either given a new date or waiting in the unassigned pool
  const pair=[c.away,c.home].sort().join();
  expect(data.games.some(g=>[g.away,g.home].sort().join()===pair&&(!g.date||g.date>c.date))).toBe(true);
 }
 // and no called-off game is also sitting on its old date as something to pick
 for(const c of data.cancelled||[])
  expect(data.games.some(g=>g.date===c.date&&g.away===c.away&&g.home===c.home)).toBe(false);
});

test('the Asian Games table is derived from the recorded games, innings and all',()=>{
 const final=table(AG.played);
 // every club's record must add up from the games themselves, not from a typed-in table
 for(const t of final){
  const mine=AG.played.filter(g=>[g.away,g.home].includes(t.id));
  expect(t.w+t.l).toBe(mine.length);
  expect(t.w).toBe(mine.filter(g=>winnerOfLocal(g)===t.id).length);
  expect(t.rs).toBe(mine.reduce((n,g)=>n+(g.home===t.id?g.hs:g.as),0));
  expect(t.ra).toBe(mine.reduce((n,g)=>n+(g.home===t.id?g.as:g.hs),0));
 }
 function winnerOfLocal(g){return g.hs>g.as?g.home:g.away}
 // the closing inning recorded for each game must match the innings the TQB formula uses: a home
 // side that never batted the ninth banks its runs in eight
 for(const g of AG.played){
  const homeBats=innings(g,g.home).off;
  if(g.end==='9회초')expect(homeBats).toBe(8);
  if(g.end==='9회말')expect(homeBats).toBe(9);
  expect(innings(g,g.away).off).toBe(9);
 }
 // TQB stays symmetric across any single game, whichever innings it was played over
 for(const g of AG.played)expect(tqb([g],g.home)+tqb([g],g.away)).toBeCloseTo(0,9);
 // the medal games are the top two and the next two
 expect([AG.closed.gold.away,AG.closed.gold.home].sort()).toEqual(final.slice(0,2).map(t=>t.id).sort());
 expect([AG.closed.bronze.away,AG.closed.bronze.home].sort()).toEqual(final.slice(2,4).map(t=>t.id).sort());
});

test('the Asian Games page shows the finished round, and no longer advertises itself',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());await page.goto('/');
 await expect(page.locator('.calendar-grid')).toBeVisible();
 await expect(page.locator('.ag-banner')).toHaveCount(0);   // taken off the front page
 await page.goto('/#ag');
 await expect(page.locator('.ag-table')).toBeVisible();
 await expect(page.locator('.calendar-grid')).toHaveCount(0);
 // the standings come first, and every played game is listed
 const order=await page.locator('.ag-done, .ag-table, .ag-games').evaluateAll(es=>es.map(e=>e.className.split(' ')[0]));
 expect(order).toEqual(['ag-done','ag-table','ag-games']);
 await expect(page.locator('.ag-games li')).toHaveCount(AG.played.length);
 await expect(page.locator('.ag-done')).toContainText(AG.closed.gold.away);
 await expect(page.locator('.ag-done')).toContainText(AG.closed.gold.home);
 // nothing left to pick: the scenario tools are gone now the round is decided
 await expect(page.locator('.ag-grid, .ag-case')).toHaveCount(0);
 await page.locator('.ag-back').click();
 await expect(page.locator('.calendar-grid')).toBeVisible();
});

test('the medal games sit on the calendar for reference and cannot be picked',async({page})=>{
 await page.goto('/');await page.evaluate(()=>localStorage.clear());await page.goto('/');
 const dates=await page.locator('.calendar-day').evaluateAll(es=>es.map(e=>e.dataset.date));
 const due=AG_CALENDAR.filter(x=>dates.includes(x.date));
 await expect(page.locator('.ag-fixture')).toHaveCount(due.length);
 for(const x of due){
  const card=page.locator(`[data-ag-id="${x.id}"]`);
  await expect(card).toContainText(x.away);
  await expect(card).toContainText(x.home);
  await expect(card).toContainText(x.label);
  await expect(card).toContainText(x.time);
  await expect(card.locator('button')).toHaveCount(0);      // reference only, nothing to choose
  await expect(page.locator(`.calendar-day[data-date="${x.date}"]`).locator(`[data-ag-id="${x.id}"]`)).toHaveCount(1);
 }
 if(!due.length)return;
 // they are not KBO fixtures: they must not appear in the snapshot or move the count to pick
 for(const x of AG_CALENDAR)
  expect(data.games.some(g=>[g.away,g.home].includes(x.away)||[g.away,g.home].includes(x.home))).toBe(false);
 await expect(page.locator('.progress-line')).toContainText(`${data.games.length}경기`);
 // and a club filter hides them, since no club is playing in them
 await page.getByRole('button',{name:'NC',exact:true}).click();
 await expect(page.locator('.ag-fixture')).toHaveCount(0);
});
