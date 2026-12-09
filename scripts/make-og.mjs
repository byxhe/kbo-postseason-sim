// Renders the link-preview card to public/og.png. Re-run after changing the wording or palette:
//   node scripts/make-og.mjs
// Kept as a script rather than a hand-drawn file so the card stays in step with the site's palette.
import {chromium} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const data=JSON.parse(await readFile(new URL('../src/postseason/snapshot.json',import.meta.url),'utf8'));
const clubs=[['KT','#000000'],['삼성','#074ca1'],['LG','#c30452'],['KIA','#ea0029'],['두산','#1a1748'],['NC','#315288'],['한화','#fc4e00'],['SSG','#ce0e2d'],['롯데','#041e42'],['키움','#570514']];

const page=`<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;700;900&family=Outfit:wght@600;800&display=swap">
<style>
 *{box-sizing:border-box;margin:0}
 body{width:1200px;height:630px;background:#f8f9f5;font-family:'Noto Sans KR',sans-serif;color:#283f34;position:relative;overflow:hidden}
 .hill{position:absolute;inset:auto 0 0 0;height:330px}
 .copy{position:relative;padding:74px 78px}
 .eyebrow{font:600 20px Outfit;letter-spacing:4px;color:#7d9a68}
 h1{font-size:74px;font-weight:900;letter-spacing:-3px;line-height:1.15;margin:20px 0 0}
 h1 em{font-style:normal;color:#3f634b}
 p{font-size:25px;color:#6f7d66;margin-top:22px;line-height:1.6}
 .chips{position:absolute;left:78px;bottom:58px;display:flex;gap:9px}
 .chips span{display:flex;align-items:center;gap:7px;background:#fffefb;border:1px solid #e0e5d6;border-radius:22px;padding:9px 15px;font-size:18px;font-weight:700;color:#4b5a44}
 .chips i{width:11px;height:11px;border-radius:50%}
 .stamp{position:absolute;right:78px;top:74px;text-align:right}
 .stamp b{display:block;font:800 27px Outfit;color:#3f5334}
 .stamp small{font-size:17px;color:#8b9380}
</style></head><body>
 <svg class="hill" viewBox="0 0 1200 330" preserveAspectRatio="none">
  <path d="M0 330L500 40Q600 -32 700 44L1200 330Z" fill="#c3d4ae" opacity=".55"/>
  <path d="M0 330Q300 250 600 312T1200 268V330Z" fill="#aac295" opacity=".5"/>
 </svg>
 <div class="copy">
  <div class="eyebrow">2026 KBO POSTSEASON</div>
  <h1>우리 팀의 가을은,<br><em>내 손으로.</em></h1>
  <p>남은 ${data.games.length}경기 승패를 직접 골라<br>가을야구 순위를 바꿔보세요</p>
 </div>
 <div class="stamp"><b>가을야구연구소</b><small>${data.asOf.replaceAll('-','.')} 기준</small></div>
 <div class="chips">${clubs.slice(0,6).map(([n,c])=>`<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>
</body></html>`;

const browser=await chromium.launch({channel:'chrome',headless:true});
const tab=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
await tab.setContent(page,{waitUntil:'networkidle'});
await tab.waitForTimeout(700);
await tab.screenshot({path:new URL('../public/og.png',import.meta.url).pathname});
await tab.close();await browser.close();
console.log('public/og.png 생성 완료 (1200x630)');
process.exit(0);
