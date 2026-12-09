// Collect → verify → build → deploy, but only when the data actually moved.
//   node scripts/auto-update.mjs [--dry]
// Written to be run repeatedly on a timer: most runs find nothing new and stop after the collect
// step, so a game finishing at any point in the evening is picked up without 13 pointless deploys.
import {execFile} from 'node:child_process';
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {promisify} from 'node:util';
const run=promisify(execFile);

const root=new URL('..',import.meta.url);
const snapshotPath=new URL('src/postseason/snapshot.json',root);
const logPath=new URL('logs/auto-update.log',root);
const lockPath=new URL('logs/auto-update.lock',root);
const idlePath=new URL('logs/auto-update.idle',root);
const streakPath=new URL('logs/auto-update.streak',root);
const alertPath=new URL('logs/가을야구연구소_업데이트_실패.txt',root);
const dry=process.argv.includes('--dry');
const cwd=new URL('.',root).pathname;

const stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Seoul'});
const lines=[];
async function log(text){
 const line=`${stamp()}  ${text}`;
 console.log(line);lines.push(line);
 await mkdir(new URL('logs/',root),{recursive:true}).catch(()=>{});
 await writeFile(logPath,line+'\n',{flag:'a'}).catch(()=>{});
}
const sh=(cmd,args,timeout)=>run(cmd,args,{cwd,timeout,maxBuffer:64*1024*1024,env:process.env});

// The timer fires every ten minutes, so a broken run repeats all evening. Nobody should have to be
// watching a terminal to find out: after the second failure in a row the phone gets a Taildrop, and
// then roughly hourly while it stays broken, so a long outage nags without spamming.
const ALERT_AT=streak=>streak===2||(streak>2&&(streak-2)%6===0);

// Telegram if it is set up, Taildrop otherwise. The token lives in notify.json, which is outside git
// and read at send time, so rotating it needs no code change. Telegram is preferred because it is a
// real push: it arrives off the tailnet and is hard to miss, where a dropped file is easy to sleep through.
const notifyPath=new URL('logs/notify.json',root);
async function telegram(text){
 const cfg=await readFile(notifyPath,'utf8').then(JSON.parse).catch(()=>null);
 if(!cfg?.token||!cfg?.chatId)return false;
 const res=await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`,{
  method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({chat_id:cfg.chatId,text,disable_web_page_preview:true}),
 }).catch(e=>({ok:false,statusText:String(e.message||e)}));
 if(res.ok)return true;
 // fall through to Taildrop rather than losing the alert entirely
 await log(`텔레그램 전송 실패(${res.status||''} ${res.statusText||''}) — 테일드롭으로 시도합니다.`);
 return false;
}
async function bumpStreak(reason){
 const streak=Number(await readFile(streakPath,'utf8').catch(()=>0))+1;
 await writeFile(streakPath,String(streak)).catch(()=>{});
 if(!ALERT_AT(streak))return;
 const body=[`가을야구연구소 자동 업데이트가 ${streak}회 연속 실패했습니다.`,'',
  `시각: ${stamp()}`,`사유: ${reason}`,'',
  '사이트는 직전 데이터 그대로입니다 (잘못된 데이터가 올라가지는 않았습니다).',
  '터미널의 Claude 세션에 이 파일을 보여주면 바로 고칩니다.'].join('\n');
 if(await telegram(body)){await log('텔레그램으로 실패 알림을 보냈습니다.');return}
 await writeFile(alertPath,body).catch(()=>{});
 await sh('tailscale',['file','cp',alertPath.pathname,(process.env.TAILDROP_TARGET||'my-phone')+':'],60*1000)
  .then(()=>log('테일드롭으로 실패 알림을 보냈습니다.'))
  .catch(e=>log(`실패 알림 전송 실패: ${String(e.message||e).split('\n')[0]}`));
}

// A crashed run must not wedge the timer forever, so a stale lock is ignored after 20 minutes.
async function takeLock(){
 const now=Date.now();
 const held=await readFile(lockPath,'utf8').catch(()=>null);
 if(held&&now-Number(held)<20*60*1000){await log(`이전 실행이 진행 중입니다 (${new Date(Number(held)).toLocaleTimeString('ko-KR')} 시작). 이번 회차는 건너뜁니다.`);return false}
 await mkdir(new URL('logs/',root),{recursive:true}).catch(()=>{});
 await writeFile(lockPath,String(now));
 return true;
}

let previous=null;
async function cycle(){
 previous=await readFile(snapshotPath,'utf8');
 const before=JSON.parse(previous);

 // No schedule guard. Working out when it is worth looking was wrong twice — it stood down at
 // midnight while four games were still unposted, and it waited for first pitch while a rain-out had
 // already been called hours earlier — so this now simply looks every time it is woken. A run that
 // finds nothing costs one scrape and deploys nothing, and the version hash below is what decides
 // whether anything happens. Cheaper to check than to be wrong about when checking is pointless.
 const {stdout}=await sh('node',['scripts/collect-postseason.mjs'],10*60*1000);
 const fresh=JSON.parse(stdout);

 // `version` carries a content hash, so an identical version means nothing changed at all. Quiet
 // runs leave a heartbeat instead of a log line, or the log becomes 144 identical entries a day.
 if(fresh.version===before.version){await writeFile(idlePath,`${stamp()} 변경 없음 (기준일 ${fresh.asOf})\n`).catch(()=>{});return}

 const newResults=Object.keys(fresh.results).length-Object.keys(before.results||{}).length;
 await log(`변경 감지: 기준일 ${before.asOf} → ${fresh.asOf}, 결과 ${newResults>0?'+'+newResults:newResults}경기, 잔여 ${before.games.length} → ${fresh.games.length}`);
 if(dry){await log('--dry 모드이므로 여기서 멈춥니다.');return}

 await writeFile(snapshotPath,JSON.stringify(fresh,null,2)+'\n');
 await log('검증 중…');
 // Record which checks failed, not just that something did — chasing a bare 'Command failed'
 // through a rollback has cost more time than any other part of this pipeline.
 try{await sh('npx',['playwright','test','--reporter=line'],15*60*1000)}
 catch(failure){
  const output=String(failure.stdout||'')+String(failure.stderr||'');
  const names=[...output.matchAll(/^\s*\d+\)\s*(.+?)\s*(?:─|$)/gm)].map(m=>m[1].trim());
  const detail=output.match(/^\s*Error:.*$/m)?.[0]?.trim();
  throw Error('검증 실패'+(names.length?` — ${names.join(' / ')}`:'')+(detail?` · ${detail}`:''));
 }
 await log('검증 통과. 빌드 중…');
 await sh('npm',['run','build'],10*60*1000);
 await log('배포 중…');
 const {stdout:out}=await sh('npx',['wrangler','pages','deploy','dist','--project-name=fallball-lab','--branch=main','--commit-dirty=true'],10*60*1000);
 await log(`배포 완료. ${out.trim().split('\n').at(-1)}`);
}
try{
 if(!await takeLock())process.exit(0);
 await cycle();
 await writeFile(streakPath,'0').catch(()=>{});
}catch(error){
 // Never leave a half-updated snapshot behind: a failed run puts the last good data back.
 if(previous){await writeFile(snapshotPath,previous).catch(()=>{});await log('실패 — 이전 스냅샷으로 되돌렸습니다. 사이트는 그대로입니다.')}
 // node prints the offending source line before the message; keep the message, drop the rest
 const text=String(error.stderr||error.message||error);
 const reason=(text.match(/^\s*(?:Error|TypeError|SyntaxError):\s*(.+)$/m)?.[1]||text.split('\n')[0]).trim();
 await log(`실패: ${reason.slice(0,400)}`);
 await bumpStreak(reason.slice(0,400));
 process.exitCode=1;
}finally{
 await unlink(lockPath).catch(()=>{});
}
