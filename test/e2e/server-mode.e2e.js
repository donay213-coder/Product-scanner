const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(require('path').join(__dirname,'../../public/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,checked:false,dataset:{},style:{},addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},closest(){return null}},{get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={lists:JSON.stringify({Jumbo:[{id:'a',ean:'8712',name:'Pindakaas',price:3.09,qty:1,done:false,alt:null,pm:{Jumbo:3.09}}]})};
const ctx={console,setTimeout,clearTimeout,Intl,Date,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,parseFloat,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},fetch:async()=>({ok:false,status:500,json:async()=>({})})};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
try{for(const s of scripts)vm.runInContext(s,ctx);
 handlers.tabList.click();handlers.refreshBtn.click();handlers.autoRefresh.change();
 console.log('OK   servermodus start en lijst-tab zonder fouten; ververs-balk verborgen =',els.refreshBar.hidden,'; basket verborgen =',els.basketCard.hidden)}
catch(e){console.log('FAIL',e.message);process.exitCode=1}
