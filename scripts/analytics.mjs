// Read-only visitor summary from Cloudflare Web Analytics. Prints to stdout; changes nothing.
//   CF_ACCOUNT_ID=<your account id> node scripts/analytics.mjs [days]        default 7
// Reads the OAuth token wrangler already stored locally, so there is no key to paste or commit.
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const ACCOUNT=process.env.CF_ACCOUNT_ID;
if(!ACCOUNT)throw Error('Set CF_ACCOUNT_ID to your Cloudflare account ID.');
const days=Math.max(1,Math.min(90,Number(process.argv[2])||7));

const config=await readFile(join(homedir(),'Library/Preferences/.wrangler/config/default.toml'),'utf8')
 .catch(()=>{throw Error('wrangler 로그인 정보가 없습니다. `npx wrangler login` 후 다시 실행하세요.')});
const token=config.match(/oauth_token\s*=\s*"([^"]+)"/)?.[1];
if(!token)throw Error('oauth_token을 찾지 못했습니다. `npx wrangler login`을 다시 실행하세요.');

const since=new Date(Date.now()-days*86400000).toISOString();
async function ask(fields){
 const body={query:`query{viewer{accounts(filter:{accountTag:"${ACCOUNT}"}){rumPageloadEventsAdaptiveGroups(limit:200,filter:{datetime_geq:"${since}",bot:0},orderBy:[count_DESC]){count sum{visits} dimensions{${fields}}}}}}`};
 const res=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const json=await res.json();
 if(json.errors)throw Error(JSON.stringify(json.errors));
 return json.data.viewer.accounts[0]?.rumPageloadEventsAdaptiveGroups||[];
}
const total=rows=>rows.reduce((n,r)=>n+r.count,0);
const visits=rows=>rows.reduce((n,r)=>n+r.sum.visits,0);
function table(title,rows,key){
 const by={};
 for(const r of rows)by[r.dimensions[key]??'(미상)']=(by[r.dimensions[key]??'(미상)']||0)+r.count;
 const sorted=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,8);
 const sum=sorted.reduce((n,[,v])=>n+v,0)||1;
 console.log(`\n${title}`);
 for(const [name,n] of sorted)console.log(`  ${String(name).padEnd(16)} ${String(n).padStart(6)}  ${(n/sum*100).toFixed(1)}%`);
}

const daily=await ask('date');
const detail=await ask('deviceType userAgentBrowser userAgentOS countryName refererHost requestPath');
console.log(`가을야구연구소 방문 통계 · 최근 ${days}일 (봇 제외)`);
console.log(`총 페이지 조회 ${total(daily)}회 · 방문 ${visits(daily)}회`);
if(!daily.length){console.log('\n아직 집계된 방문이 없습니다. 반영까지 몇 분 걸립니다.');process.exit(0)}
console.log('\n날짜별');
for(const r of [...daily].sort((a,b)=>a.dimensions.date.localeCompare(b.dimensions.date)))
 console.log(`  ${r.dimensions.date}  조회 ${String(r.count).padStart(5)}  방문 ${String(r.sum.visits).padStart(5)}`);
table('기기',detail,'deviceType');
table('브라우저',detail,'userAgentBrowser');
table('운영체제',detail,'userAgentOS');
table('국가',detail,'countryName');
table('유입 경로',detail,'refererHost');
table('페이지',detail,'requestPath');
