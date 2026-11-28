import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {translate, providerLabel} from './translate.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function createApp({env=process.env}={}){
 const app=express();app.disable('x-powered-by');
 // Set TRUST_PROXY=1 only behind one trusted reverse proxy.
 if(env.TRUST_PROXY==='1')app.set('trust proxy',1);
 app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Content-Security-Policy',"frame-ancestors 'self' https://web.telegram.org");next();});
 app.use('/api',express.json({limit:'48kb'}));
 app.get('/api/status',(_req,res)=>res.json({ai:Boolean(env.AI_API_KEY),provider:providerLabel(env)}));
 const requests=new Map();
 const sweep=setInterval(()=>{const now=Date.now();for(const [key,value] of requests)if(now>value.reset)requests.delete(key);},60000);sweep.unref();
 app.post('/api/translate',async(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  const site=req.get('sec-fetch-site');if(site==='cross-site')return res.status(403).json({error:'Запросы доступны только из приложения.'});
  const key=req.ip;const now=Date.now();let bucket=requests.get(key);
  if(!bucket||now>bucket.reset){bucket={count:0,reset:now+60000};requests.set(key,bucket);}
  if(++bucket.count>20){res.setHeader('Retry-After','60');return res.status(429).json({error:'Слишком много синергии. Подождите минуту и попробуйте ещё раз.'});}
  try{res.json(await translate(req.body,{env}));}catch(error){next(error);}
 });
 app.use('/api',(_req,res)=>res.status(404).json({error:'Такого API-маршрута нет.'}));
 app.use((error,_req,res,_next)=>{
  if(error.type==='entity.parse.failed')return res.status(400).json({error:'Некорректный JSON в запросе.'});
  if(error.type==='entity.too.large')return res.status(413).json({error:'Запрос слишком большой. Максимум — 48 КБ.'});
  return res.status(error.status||500).json({error:error.status?error.message:'Ошибка сервера. Попробуйте ещё раз.'});
 });
 return app;
}
async function start(){
 const app=createApp();
 if(process.argv.includes('--production')||process.env.NODE_ENV==='production'){
  app.use(express.static(path.join(root,'dist')));
  app.get('/{*path}',(_req,res)=>res.sendFile(path.join(root,'dist/index.html')));
 }else{
  const {createServer}=await import('vite');const vite=await createServer({root,server:{middlewareMode:true},appType:'spa'});app.use(vite.middlewares);
 }
 const port=Number(process.env.PORT)||3000;
 app.listen(port,'0.0.0.0',()=>console.log(`С УВАЖЕНИЕМ. http://localhost:${port} · AI ${process.env.AI_API_KEY?'настроен':'не настроен (демопримеры доступны)'}`));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))start();
