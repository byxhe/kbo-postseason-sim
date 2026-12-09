import React,{useState} from 'react';
const key=import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY;
let pending;
export function loadKakao(){
 if(window.Kakao)return Promise.resolve(window.Kakao);
 if(!pending)pending=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://t1.kakaocdn.net/kakao_js_sdk/2.8.3/kakao.min.js';script.async=true;
  const fail=()=>{clearTimeout(timer);script.remove();pending=null;reject(new Error('SDK load failed'))};
  const timer=setTimeout(fail,12000);script.onerror=fail;
  script.onload=()=>{clearTimeout(timer);if(window.Kakao)resolve(window.Kakao);else fail()};
  document.head.appendChild(script);
 });
 return pending;
}
export default function SharePanel({url,rows,count,asOf,onSave}){
 const [message,setMessage]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[name,setName]=useState('');
 const title='내가 그린 가을야구 · 가을야구연구소';
 const text=asOf+' 기준 · '+count+'경기 선택\n'+rows.slice(0,5).map(t=>t.displayRank+'위 '+t.id).join(' / ')+'\n확정 순위가 아닌 나의 시뮬레이션입니다.';
 async function copy(){try{await navigator.clipboard.writeText(url);setMessage('공유 링크를 복사했어요. 카카오톡 대화창에 붙여넣어도 됩니다.')}catch{setMessage('자동 복사가 제한됐어요. 아래 링크를 길게 누르거나 선택해 직접 복사해 주세요.')}}
 async function nativeShare(){try{await navigator.share({title,text,url});setMessage('공유창을 닫았습니다.')}catch(e){if(e.name!=='AbortError')setMessage('공유창을 열지 못했어요. 링크 복사를 이용해 주세요.')}}
 async function prepare(){setBusy(true);try{const sdk=await loadKakao();if(!sdk.isInitialized())sdk.init(key);setReady(true);setMessage('연결됐어요. 카카오톡으로 보내기를 눌러 주세요.')}catch{setMessage('카카오톡 연결에 실패했어요. 다시 시도하거나 링크를 복사해 주세요.')}finally{setBusy(false)}}
 function kakao(){try{window.Kakao.Share.sendDefault({objectType:'text',text:title+'\n'+text,link:{mobileWebUrl:url,webUrl:url},buttonTitle:'시나리오 열기'});setMessage('카카오톡 공유창에서 받을 사람을 선택해 주세요.')}catch{setMessage('카카오톡 공유를 열지 못했어요. 링크 복사를 이용해 주세요.')}}
 return <div className="share-panel"><div className="share-preview"><span>MY FALL BALL</span><strong>{rows.slice(0,5).map(t=>t.id).join(' · ')}</strong><small>{count}경기 선택 · {asOf} 기준 · 시뮬레이션</small></div><p>친구의 가을은 어떨까요? 선택한 승패가 그대로 담긴 링크를 보내보세요.</p><div className="share-options"><button className="kakao-share" disabled={!key||busy} onClick={ready?kakao:prepare}>{busy?'카카오톡 연결 중…':ready?'카카오톡으로 보내기':key?'카카오톡 연결':'카카오톡 · 서비스 연결 준비 중'}</button><button onClick={copy}>공유 링크 복사</button>{typeof navigator.share==='function'&&<button onClick={nativeShare}>다른 앱으로 공유</button>}</div>{!key&&<p className="share-hint">전용 공유는 서비스 설정 후 제공됩니다. 지금은 링크를 복사해 카카오톡에 붙여넣을 수 있어요.</p>}<form className="share-save" onSubmit={e=>{e.preventDefault();if(!count){setMessage('저장할 예측이 없습니다. 경기를 먼저 선택해 주세요.');return}if(onSave?.(name))setName('')}}><label>예측 이름<input value={name} onChange={e=>setName(e.target.value)} maxLength={40} placeholder={asOf+' 내 예측'}/></label><button type="submit" disabled={!count}>이 예측 저장하기</button><small>이 브라우저에만 저장됩니다. 실제 경기 결과가 갱신되면 자동으로 채점돼요.</small></form><label className="share-link-label">내 시나리오 링크<textarea aria-label="내 시나리오 링크" readOnly value={url} onFocus={e=>e.target.select()}/></label><p role="status">{message}</p><small>링크는 경기 하나하나를 가리키므로 나중에 결과가 갱신돼도 남은 경기 예측은 그대로 복원됩니다. 이미 치러진 경기는 예측에서 빠지고 보관함에서 채점 결과로 볼 수 있어요. 날짜가 미정인 경기는 일정이 확정되면 다시 골라야 합니다.</small></div>
}
