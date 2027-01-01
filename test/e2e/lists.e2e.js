const fs=require('fs'),vm=require('vm');
const setup=require('./harness'); // voor het nagemaakte antwoord van KoopWizer
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'../../dist/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const fake=fs.readFileSync(require('path').join(__dirname,'../fixtures/fake.json'),'utf8');
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,dataset:{},style:{},
  addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},closest(){return null}},
  {get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={};
const ctx={console,setTimeout,clearTimeout,Intl,Date,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,parseFloat,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},
 navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},
 fetch:async(u)=>{const j=(o)=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o),clone(){return this}});
   if(u.includes('world.openfoodfacts'))return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g'}});
   if(u.includes('prices.openfoodfacts'))return j({items:[]});
   if(setup.isKw(u))return j(setup.kw(JSON.parse(fake), u));
   return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const s of scripts)vm.runInContext(s,ctx);
const strip=s=>s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const wait=()=>new Promise(r=>setTimeout(r,250));
const tik=(id,dataset)=>handlers[id].click({target:{dataset}});
const click=(id,dataset)=>{if(id==='prices'&&dataset.add!=null){tik('prices',{row:dataset.add});tik('sSheet',{s:'radd'})}else tik(id,dataset)}; // een winkel: tik op de regel, dan "Zet op mijn lijstje"
const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
(async()=>{
  mk('eanInput').value='8712100000000';handlers.eanForm.submit({preventDefault(){}});await wait();
  // rijen: [0]=Jumbo 3,09 [1]=Albert Heijn 3,19
  click('prices',{add:'1'});                       // AH-prijs op AH-lijstje
  click('prices',{add:'1'});                       // zelfde product: aantal 2
  click('best',{add:'0'});                         // "Op je lijstje": bij de gekozen winkel (AH), aantal 3
  ok((JSON.parse(ls.lists)['Albert Heijn']||[]).length===1&&!JSON.parse(ls.lists).Jumbo,'één regel per product, bij Albert Heijn');
  handlers.tabList.click();
  let t=strip(els.listItems.innerHTML);
  ok(/Calvé Pindakaas/.test(t)&&/€ 3,19 per stuk/.test(t),'AH-lijstje bevat product met prijs');
  ok(/goedkoper bij Jumbo/.test(t)&&/€ 0,10/.test(t),'hint: goedkoper bij Jumbo');
  ok(/9,57/.test(strip(els.listTotal.innerHTML)),'totaal = 3 x 3,19 = 9,57');
  const id=els.listItems.innerHTML.match(/data-act="done" data-id="([^"]+)"/)[1];
  click('listItems',{act:'dec',id});
  ok(/6,38/.test(strip(els.listTotal.innerHTML))&&!/9,57/.test(strip(els.listTotal.innerHTML)),'aantal verlagen -> totaal 6,38');
  // handmatig toevoegen zonder prijs
  mk('liName').value='bruine bonen';handlers.listAdd.submit({preventDefault(){}});
  ok(/bruine bonen/.test(strip(els.listItems.innerHTML))&&/prijs onbekend/.test(strip(els.listItems.innerHTML)),'handmatig item zonder prijs');
  ok(/1 product heeft geen prijs/.test(els.listNote.textContent),'notitie over ontbrekende prijs');
  mk('liName').value='kaas';handlers.listAdd.submit({preventDefault(){}});
  {const k=Object.values(JSON.parse(ls.lists)).flat().find(x=>x.name==='kaas');click('listItems',{act:'price',id:k.id});mk('priceVal').value='4,5';click('listItems',{act:'priceSave',id:k.id})} // eigen prijs bij het product
  ok(/€ 4,50 per stuk/.test(strip(els.listItems.innerHTML)),'prijs met komma');
  click('listItems',{act:'done',id});
  ok(/✓/.test(els.listItems.innerHTML),'afvinken');
  ok(!/3,19/.test(strip(els.listTotal.innerHTML)),'afgevinkt telt niet meer mee');
  handlers.listClearDone.click();
  ok(!/Calvé/.test(strip(els.listItems.innerHTML)),'gekochte weggehaald');
  // andere winkel kiezen: het hele lijstje gaat mee; wat Jumbo niet heeft, zegt waar het wel is
  mk('listShop').value='Jumbo';handlers.listShop.change({target:{value:'Jumbo'}});
  t=strip(els.listItems.innerHTML);
  ok((JSON.parse(ls.lists).Jumbo||[]).length===2&&/bruine bonen/.test(t)&&/Niet bij Jumbo gevonden · bij Albert Heijn € 4,50/.test(t),'alles naar Jumbo; kaas: niet bij Jumbo, wel bij AH: '+t);
  ok(/\(\d\)/.test(els.listShop.innerHTML),'aantallen in winkelkeuze');
  console.log('opgeslagen lijsten:',Object.keys(JSON.parse(ls.lists)).join(', '),'| badge:',els.listCount.textContent);
  // leegmaken: twee tikken
  handlers.listClearAll.click();
  ok(els.listClearAll.textContent==='Zeker weten?','leegmaken vraagt bevestiging');
  handlers.listClearAll.click();
  ok(!/Calvé/.test(strip(els.listItems.innerHTML)),'lijstje leeg na tweede tik');
  // delen zonder share/clipboard: geen crash
  await handlers.listShare.click();
  ok(true,'delen zonder share-API crasht niet');
})();
