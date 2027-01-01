const fs=require('fs'),vm=require('vm');
const setup=require('./harness'); // voor het nagemaakte antwoord van KoopWizer
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'../../dist/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const fake=fs.readFileSync(require('path').join(__dirname,'../fixtures/fake.json'),'utf8');
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{},
  addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},
  closest(){return null}},{get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={};
const calls=[];
const ctx={console,setTimeout,clearTimeout,Intl,Date,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},
 navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},
 fetch:async(u)=>{calls.push(u);
   const j=(o)=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o),clone(){return this}});
   if(u.includes('world.openfoodfacts'))return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé, Unilever',quantity:'650 g',nutriscore_grade:'c',nova_group:4,ecoscore_grade:'b'}});
   if(u.includes('prices.openfoodfacts'))return j({items:[{price:3.5,currency:'EUR',date:'2026-11-01',location:{osm_name:'Spar Centrum',osm_address_city:'Utrecht'}}]});
   if(setup.isKw(u))return j(setup.kw(JSON.parse(fake), u));
   return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const s of scripts)vm.runInContext(s,ctx);
(async()=>{
  mk('eanInput').value='8712100000000';
  handlers.eanForm.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,300));
  const strip=s=>s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
  const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
  ok(calls.filter(u=>u.includes('api/lookup')).length===0,'statische versie vraagt geen server');
  ok(/Pindakaas/.test(strip(els.prod.innerHTML))&&/EAN 8712100000000/.test(els.eanLine.textContent)&&els.foodBox.hidden===false,'product getoond, barcode onder "Wat zit erin?"');
  ok(/Jumbo/.test(strip(els.best.innerHTML))&&/€ 3,09/.test(strip(els.best.innerHTML)),'goedkoopste: Jumbo € 3,09');
  ok(/Spar Centrum/.test(strip(els.prices.innerHTML)),'Open Prices-prijs staat in de lijst');
  ok(/g-c on/.test(els.grades.innerHTML)&&/NOVA/.test(els.grades.innerHTML)&&/Eco-Score/.test(els.grades.innerHTML),'Nutri-Score C, NOVA en Eco-Score getoond');
  ok(/Supermarktprijzen kunnen een dag oud zijn/.test(els.pricesNote.textContent)&&!/KoopWizer/.test(els.pricesNote.textContent),'onder de prijzen staat hoe oud ze kunnen zijn, zonder bron');
  ok((els.promos.innerHTML.match(/<a /g)||[]).length>0&&(els.chips.innerHTML.match(/<a /g)||[]).length>0&&(els.webshops.innerHTML.match(/<a /g)||[]).length>0,'links naar acties, supermarkten en webshops');
  mk('nameInput').value='halfvolle melk 1 l';
  handlers.nameForm.submit({preventDefault(){}});
  await new Promise(r=>setTimeout(r,300));
  ok(/^D Dirk/.test(strip(els.prices.innerHTML))&&/€ 0,99/.test(strip(els.prices.innerHTML)),'zoeken op naam: Dirk € 0,99 bovenaan');
})();
