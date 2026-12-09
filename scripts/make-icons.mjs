// Renders the home-screen icons from the same mark as the favicon. Run after changing it:
//   node scripts/make-icons.mjs
// Android masks icons to a circle or squircle, so the maskable version keeps the mark inside the
// central 80% safe zone and lets the background bleed to the edges. iOS never masks, so its icon
// is the plain square.
import {chromium} from '@playwright/test';

const mark=`<g transform="translate(SHIFT,SHIFT) scale(SCALE)">
 <path d="M6 52 26 20q6-9 12 0l20 32z" fill="#aac295"/>
 <path d="M26 20q6-9 12 0l6 9-8-2-5 5-5-4-6 3z" fill="#fffdf0"/>
 <circle cx="32" cy="41" r="11" fill="#fffefb"/>
 <path d="M25 34q5 7 0 14M39 34q-5 7 0 14" stroke="#d4525b" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</g>`;

// scale: how much of the canvas the mark fills. 1 = edge to edge, 0.76 keeps clear of the mask.
const icon=(size,scale,radius)=>{
 const shift=64*(1-scale)/2;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="#3f634b"/>
  ${mark.replaceAll('SHIFT',shift.toFixed(2)).replace('SCALE',scale)}
 </svg>`;
};

const targets=[
 ['icon-192.png',192,icon(192,1,14)],
 ['icon-512.png',512,icon(512,1,114)],
 ['icon-maskable-512.png',512,icon(512,.76,0)],
 ['apple-touch-icon.png',180,icon(180,1,0)],
];

const browser=await chromium.launch({channel:'chrome',headless:true});
for(const [name,size,svg] of targets){
 const tab=await browser.newPage({viewport:{width:size,height:size},deviceScaleFactor:1});
 await tab.setContent(`<style>*{margin:0}body{width:${size}px;height:${size}px}svg{display:block;width:100%;height:100%}</style>${svg}`);
 await tab.screenshot({path:new URL('../public/'+name,import.meta.url).pathname,omitBackground:true});
 await tab.close();
 console.log(name,size+'x'+size);
}
await browser.close();
process.exit(0);
