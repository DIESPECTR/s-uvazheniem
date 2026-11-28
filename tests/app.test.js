import test from 'node:test';
import assert from 'node:assert/strict';
import {examples,modes,findExample,textForModeSwitch,demoForMode} from '../src/examples.js';
import {translate,validate,systemPrompt,providerLabel,isOpenCodeGo} from '../server/translate.js';
import {createApp} from '../server/index.js';
import {readHistory,saveHistory,readTheme} from '../src/storage.js';
const base={text:'Не буду работать в субботу',mode:'boss',level:2};
const env={AI_API_KEY:'server-secret',AI_BASE_URL:'https://mock.example/v1/',AI_MODEL:'test-model'};
test('TC1: all forty examples are unique, complete and available without AI',async()=>{
 assert.equal(examples.length,40);assert.equal(new Set(examples.map(e=>e.id)).size,40);
 assert.deepEqual(modes.map(m=>examples.filter(e=>e.mode===m.id).length),[10,8,6,16]);
 for(const e of examples){assert.ok(e.input&&e.output&&e.title);assert.equal(findExample(e.input,e.mode).id,e.id);assert.equal(findExample(e.input,'invalid'),undefined);const result=await translate({text:e.input,mode:e.mode,level:2},{env:{}});assert.equal(result.source,'demo');assert.equal(result.text,e.output);}
});
test('TC2: validate empty, oversized, unsupported input and honest no-key errors',async()=>{
 for(const body of [null,{}, {...base,text:' '},{...base,text:'x'.repeat(6001)},{...base,mode:'bad'},{...base,level:4},{...base,action:'bad'}])assert.throws(()=>validate(body),e=>e.status===400);
 assert.equal(validate({...base,text:'x'.repeat(6000)}).text.length,6000);
 await assert.rejects(translate(base,{env:{}}),e=>e.status===503);
 await assert.rejects(translate({text:examples[0].input,mode:'hr',level:3,action:'alternative'},{env:{}}),e=>e.status===503);
});
test('TC2: live AI path uses server key, model, tone and arbitrary input',async()=>{
 let request;
 const result=await translate({...base,level:3,action:'alternative',previous:'Ранее согласовано.'},{env,fetchImpl:async(url,options)=>{request={url,options,body:JSON.parse(options.body)};return {ok:true,json:async()=>({choices:[{message:{content:'  Смогу вернуться к задаче в рабочее время.  '}}]})};}});
 assert.equal(result.source,'ai');assert.equal(result.text,'Смогу вернуться к задаче в рабочее время.');
 assert.equal(request.url,'https://mock.example/v1/chat/completions');assert.equal(request.options.headers.Authorization,'Bearer server-secret');assert.equal(request.body.model,'test-model');assert.equal(request.body.messages[1].content,base.text);assert.equal(request.body.messages.length,4);assert.match(request.body.messages[0].content,/HR-директор 3000/);assert.ok(request.options.signal);assert.ok(!JSON.stringify(result).includes('server-secret'));
 assert.match(systemPrompt('reverse',1),/не чтение мыслей/);
});
test('TC2: provider error, empty AI response, timeout and preset fallback',async()=>{
 for(const fetchImpl of [async()=>({ok:false}),async()=>({ok:true,json:async()=>({choices:[]})}),async()=>{throw Object.assign(new Error('network'),{name:'TimeoutError'});}]){
  await assert.rejects(translate(base,{env,fetchImpl}),e=>e.status===502);
  const e=examples[12];const result=await translate({text:e.input,mode:e.mode,level:3},{env,fetchImpl});assert.equal(result.source,'demo');assert.equal(result.text,e.output);assert.match(result.notice,/не применяется/);
 }
});
test('TC3: local history is bounded, malformed storage is safe',()=>{
 const data=new Map();globalThis.localStorage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 const entry={input:'Оригинал',text:'Перевод',mode:'boss',level:2,source:'demo',time:Date.now()};
 assert.equal(saveHistory(Array.from({length:40},()=>entry)),true);assert.equal(readHistory().length,30);
 data.set('respect.history.v1','not json');assert.deepEqual(readHistory(),[]);
 data.set('respect.history.v1',JSON.stringify([{},null,{...entry,level:99},entry]));assert.equal(readHistory().length,1);
 data.set('respect.theme','dark');assert.equal(readTheme(),'dark');
 globalThis.localStorage={getItem(){throw Error('blocked');},setItem(){throw Error('quota');}};assert.deepEqual(readHistory(),[]);assert.equal(saveHistory([]),false);assert.equal(readTheme(),'light');delete globalThis.localStorage;
});

test('TC7: Luna defaults and legacy model request contracts',async()=>{
 for(const model of [undefined,'gpt-6-luna-2026-09-22','gpt-4o-mini']){
  let request;
  const providerEnv={AI_API_KEY:'server-secret',...(model?{AI_MODEL:model}:{})};
  const result=await translate(base,{env:providerEnv,fetchImpl:async(_url,options)=>{
   request=JSON.parse(options.body);
   return {ok:true,json:async()=>({choices:[{message:{content:'Вернусь к задаче в рабочее время.'}}]})};
  }});
  assert.equal(result.source,'ai');
  assert.equal(request.model,model||'gpt-6-luna');
  assert.equal(request.messages[1].content,base.text);
  if(model==='gpt-4o-mini'){
   assert.equal(request.temperature,0.65);assert.equal(request.max_tokens,1800);
   assert.ok(!('reasoning_effort' in request));assert.ok(!('max_completion_tokens' in request));
  }else{
   assert.equal(request.reasoning_effort,'none');assert.equal(request.max_completion_tokens,1800);
   assert.ok(!('temperature' in request));assert.ok(!('max_tokens' in request));
  }
 }
});

test('TC8: OpenCode Go base URL adds required headers, model and errors',async()=>{
 const goEnv={AI_API_KEY:'oc_sk_test',AI_BASE_URL:'https://opencode.ai/inference/go/openai/v1'};
 let request;
 const ok=async(url,options)=>{request={url,headers:options.headers,body:JSON.parse(options.body)};return {ok:true,json:async()=>({choices:[{message:{content:'Смогу вернуться к задаче в рабочее время.'}}]})};};
 const result=await translate({...base,session:'ses_test-session-1234'},{env:goEnv,fetchImpl:ok});
 assert.equal(result.source,'ai');
 assert.equal(request.url,'https://opencode.ai/inference/go/openai/v1/chat/completions');
 assert.equal(request.headers.Authorization,'Bearer oc_sk_test');
 assert.equal(request.headers['x-opencode-session'],'ses_test-session-1234');
 assert.equal(request.headers['User-Agent'],'s-uvazheniem/1.0');
 assert.equal(request.body.model,'gpt-6-luna');
 assert.equal(providerLabel(goEnv),'OpenCode Go');
 assert.equal(providerLabel({AI_BASE_URL:'https://mock.example/v1'}),'AI');
 for(const status of [401,403])await assert.rejects(translate(base,{env:goEnv,fetchImpl:async()=>({ok:false,status})}),e=>/ключ|подписк/i.test(e.message));
 const preset=examples[0];
 await assert.rejects(translate({text:preset.input,mode:preset.mode,level:2},{env:goEnv,fetchImpl:async()=>({ok:false,status:403})}),e=>/ключ|подписк/i.test(e.message));
 await translate(base,{env:goEnv,fetchImpl:ok});
 assert.match(request.headers['x-opencode-session'],/^ses_[A-Za-z0-9-]{8,80}$/);
 await translate(base,{env:{...goEnv,AI_BASE_URL:'https://mock.example/v1'},fetchImpl:ok});
 assert.ok(!('x-opencode-session' in request.headers));
});

test('TC9: switching mode keeps custom text and replaces a preset',()=>{
 const custom='Мой произвольный текст';
 assert.equal(textForModeSwitch(custom,'boss','hr'),custom);
 const old=examples.find(e=>e.mode==='boss');
 assert.equal(textForModeSwitch(old.input,'boss','hr'),demoForMode('hr').input);
});

test('TC10: OpenCode Go detection is exact and case-insensitive',()=>{
 assert.equal(isOpenCodeGo('HTTPS://OPENCODE.AI/inference/go/openai/v1'),true);
 assert.equal(isOpenCodeGo('https://opencode.ai/inference/go/openai/v1'),true);
 assert.equal(isOpenCodeGo('https://gateway.example/opencode.ai/inference/go'),false);
 assert.equal(isOpenCodeGo('https://opencode.ai.evil.example/inference/go'),false);
});

test('TC11: provider URL requires HTTPS unless loopback',async()=>{
 const env={AI_API_KEY:'server-secret',AI_BASE_URL:'http://example.com/v1'};
 await assert.rejects(translate(base,{env,fetchImpl:async()=>{throw Error('must not call');}}),e=>e.status===500&&/HTTPS/.test(e.message));
 let called=false;
 await translate(base,{env:{...env,AI_BASE_URL:'http://127.0.0.1:11434/v1'},fetchImpl:async()=>{called=true;return {ok:true,json:async()=>({choices:[{message:{content:'ok'}}]})};}});
 assert.equal(called,true);
});

test('TC12: HTTP status, validation, CSRF, rate limit and Russian parser errors',async()=>{
 const server=createApp({env:{}}).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 const origin=`http://127.0.0.1:${server.address().port}`;
 try{
  let response=await fetch(`${origin}/api/status`);
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{ai:false,provider:'AI'});
  response=await fetch(`${origin}/api/translate`,{method:'POST',headers:{'content-type':'application/json'},body:'{'});
  assert.equal(response.status,400);assert.match((await response.json()).error,/JSON/);
  response=await fetch(`${origin}/api/translate`,{method:'POST',headers:{'content-type':'application/json','sec-fetch-site':'cross-site'},body:JSON.stringify(base)});
  assert.equal(response.status,403);
  response=await fetch(`${origin}/api/translate`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...base,text:'x'.repeat(50000)})});
  assert.equal(response.status,413);assert.match((await response.json()).error,/больш/i);
  const request=()=>fetch(`${origin}/api/translate`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(base)});
  for(let i=0;i<20;i++)assert.equal((await request()).status,503);
  response=await request();assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'60');
 }finally{await new Promise(resolve=>server.close(resolve));}
});

test('TC13: report route has 15 honest demos and its own prompt',async()=>{
 const {reportExamples}=await import('../src/reportExamples.js');
 assert.equal(reportExamples.length,15);
 assert.equal(new Set(reportExamples.map(e=>e.input)).size,15);
 for(const e of reportExamples){
  const response=await translate({target:'report',text:e.input},{env:{}});
  assert.equal(response.source,'demo');assert.equal(response.text,e.output);assert.match(response.notice,/не AI/);
 }
 const body={...base,target:'report',action:'translate'};
 assert.throws(()=>validate({...body,target:null}),e=>e.status===400);
 assert.throws(()=>validate({...body,action:'alternative'}),e=>e.status===400);
 await assert.rejects(translate(body,{env:{}}),e=>e.status===503);
 const prompts=[];
 const fetchImpl=async(_url,options)=>{const {model,messages}=JSON.parse(options.body);assert.equal(model,'gpt-6-luna');assert.equal(messages[0].role,'system');prompts.push(messages[0].content);assert.equal(messages[1].content,base.text);return {ok:true,json:async()=>({choices:[{message:{content:'Формулировка'}}]})};};
 const provider={env:{AI_API_KEY:'mock-only'},fetchImpl};
 assert.equal((await translate(body,provider)).source,'ai');
 assert.equal((await translate({...base,target:'chat'},provider)).source,'ai');
 assert.notEqual(prompts[0],prompts[1]);
 assert.match(prompts[0],/Я\.БЛАН/);assert.match(prompts[0],/не выдумывай действия/);assert.match(prompts[1],/меняй только тон/);
 const fallback=await translate({target:'report',text:reportExamples[0].input},{env,fetchImpl:async()=>({ok:false})});
 assert.equal(fallback.source,'demo');assert.match(fallback.notice,/AI недоступен/);
});
