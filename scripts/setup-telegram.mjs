// Wires the failure alert to a Telegram bot. Run once, after creating the bot and sending it /start:
//   node scripts/setup-telegram.mjs            (prompts for the token)
//   node scripts/setup-telegram.mjs <token>    (leaves the token in shell history)
// Writes logs/notify.json, which is outside git. The token never needs to go anywhere else.
import {writeFile,mkdir} from 'node:fs/promises';
import {createInterface} from 'node:readline/promises';

const root=new URL('..',import.meta.url);
let token=process.argv[2];
if(!token){
 const rl=createInterface({input:process.stdin,output:process.stdout});
 token=(await rl.question('BotFather가 준 토큰을 붙여넣으세요: ')).trim();
 rl.close();
}
if(!/^\d+:[\w-]{30,}$/.test(token)){console.error('토큰 형식이 아닙니다. 123456789:AA... 형태여야 합니다.');process.exit(1)}

const api=(method,body)=>fetch(`https://api.telegram.org/bot${token}/${method}`,body?{
 method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:undefined).then(r=>r.json());

const me=await api('getMe');
if(!me.ok){console.error('봇을 찾을 수 없습니다:',me.description);process.exit(1)}
console.log(`봇 확인: @${me.result.username}`);

// The chat id only appears once the person has messaged the bot first — bots cannot open a chat.
const updates=await api('getUpdates');
const chat=updates.result?.map(u=>u.message?.chat||u.my_chat_member?.chat).filter(Boolean).at(-1);
if(!chat){
 console.error(`\n텔레그램에서 @${me.result.username} 를 찾아 /start 를 먼저 보내주세요. 그 뒤 이 명령을 다시 실행하면 됩니다.`);
 process.exit(1);
}
console.log(`대화 상대: ${chat.first_name||chat.title||chat.id} (chat_id ${chat.id})`);

await mkdir(new URL('logs/',root),{recursive:true}).catch(()=>{});
await writeFile(new URL('logs/notify.json',root),JSON.stringify({token,chatId:chat.id},null,1));
const sent=await api('sendMessage',{chat_id:chat.id,
 text:'가을야구연구소 알림이 연결됐습니다.\n\n자동 업데이트가 2회 연속 실패하면 이 대화로 사유가 옵니다.'});
console.log(sent.ok?'\n연결 완료. 방금 테스트 메시지를 보냈습니다.':'\n설정은 저장했지만 테스트 전송 실패: '+sent.description);
