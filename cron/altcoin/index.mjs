import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import {initializeBiasRenderer,renderBiasSvgPng} from '../../lib/telegram-bias-wasm.mjs';
import {makeAltcoinService,runAltcoinAuto} from '../../lib/altcoin-auto-service.mjs';

const CHAT='@alfatraderspublic', THREAD=4;
export default {
  async scheduled(controller,env) {
    if(env.ALTCOIN_AUTO_ENABLED!=='1')return;
    await initializeBiasRenderer(wasm);
    const send=async({png,caption,replyTo,token})=>{
      const form=new FormData();
      form.append('chat_id',CHAT);
      form.append('message_thread_id',String(THREAD));
      if(replyTo)form.append('reply_to_message_id',String(replyTo));
      form.append('photo',new Blob([png],{type:'image/png'}),'okx-15m.png');
      form.append('caption',caption);
      const response=await fetch(`https://api.telegram.org/bot${token}/sendPhoto`,{
        method:'POST',body:form,signal:AbortSignal.timeout(30000)});
      return response.json().catch(()=>({ok:false}));
    };
    const service=await makeAltcoinService(env,{render:renderBiasSvgPng,send});
    const result=await runAltcoinAuto(env,{now:controller.scheduledTime,service});
    console.log('altcoin_cycle',JSON.stringify({posted:result.posted,results:result.results,skipped:result.skipped}));
  },
  async fetch(){return new Response('Not found',{status:404});},
};
