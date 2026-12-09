import React from 'react';
const name=import.meta.env.VITE_SPONSOR_NAME;
const target=import.meta.env.VITE_SPONSOR_URL;
const valid=typeof target==='string'&&/^https:\/\//i.test(target);
// Direct sponsorship works without an advertising SDK or third-party cookies.
// Network ad providers can replace this isolated component after approval/consent setup.
// With no sponsor configured the slot renders nothing at all — no placeholder, no
// "ad coming soon" copy — so the layout never advertises that it wants advertising.
export default function AdSlot({label}){
 if(!(name&&valid))return null;
 return <aside className="ad-slot" aria-label="광고 영역" data-ad-placement={label}><span>ADVERTISEMENT</span><a href={target} target="_blank" rel="sponsored noopener noreferrer"><p>{name}</p><small>스폰서 자세히 보기 ↗</small></a></aside>;
}
