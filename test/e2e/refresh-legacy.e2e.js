// Oude lijstjes (vóór mq): eerste verversing vraagt OFF eenmaal en bewaart mq; daarna niet meer.
const fs=require('fs'),vm=require('vm');
const setup=require('./harness'); // voor het nagemaakte antwoord van KoopWizer
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'../../dist/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const data=JSON.parse(fs.readFileSync(require('path').join(__dirname,'../fixtures/fake.json'),'utf8'));
const calls=[];const H=3600e3,clock={t:Date.UTC(2026,10,20,8,0,0)};
class FD extends Date{constructor(...a){a.length?super(...a):super(clock.t)}static now(){return clock.t}}
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,checked:false,disabled:false,dataset:{},style:{},addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},closest(){return null}},{get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={lists:JSON.stringify({Jumbo:[{id:'old1',ean:'8712100000000',name:'Calvé Pindakaas',price:3.09,qty:1,done:false,alt:null,pm:{Jumbo:3.09,'Albert Heijn':3.19},upd:clock.t-30*H}]})};
const ctx={console,setTimeout,clearTimeout,Intl,Date:FD,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,parseFloat,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},
 fetch:async(u)=>{calls.push(u);const j=o=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o),clone(){return this}});
  if(u.includes('world.openfoodfacts'))return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g'}});
  if(u.includes('prices.openfoodfacts'))return j({items:[]});
  if(setup.isKw(u))return j(setup.kw(data, u, clock.t));
  return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);for(const s of scripts)vm.runInContext(s,ctx);
const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
const count=(sub,from=0)=>calls.slice(from).filter(u=>u.includes(sub)).length;
(async()=>{
  handlers.refreshBtn.click({target:{dataset:{}}});await wait(600);
  ok(count('world.openfoodfacts')===1,'oud item zonder mq: één OFF-opvraging bij de eerste verversing ('+count('world.openfoodfacts')+')');
  const it=JSON.parse(ls.lists).Jumbo[0];
  ok(it.mq&&it.mq.name==='Pindakaas'&&it.mq.brand==='Calvé'&&it.mq.qty==='650 g','mq aangevuld uit het antwoord: '+JSON.stringify(it.mq));
  ok(it.upd===clock.t,'tijdstip vernieuwd');
  clock.t+=13*H;const n0=calls.length;
  handlers.refreshBtn.click({target:{dataset:{}}});await wait(600);
  ok(count('world.openfoodfacts',n0)===0&&count('prices.openfoodfacts',n0)===1,'tweede verversing: geen OFF meer, wel Open Prices (OFF '+count('world.openfoodfacts',n0)+', OP '+count('prices.openfoodfacts',n0)+')');
})();
