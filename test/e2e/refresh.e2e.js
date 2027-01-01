const fs=require('fs'),vm=require('vm');
const setup=require('./harness'); // voor het nagemaakte antwoord van KoopWizer
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'../../dist/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let data=JSON.parse(fs.readFileSync(require('path').join(__dirname,'../fixtures/fake.json'),'utf8'));
let cdnFail=false;
const calls=[];
const H=3600e3,clock={t:Date.UTC(2026,10,20,8,0,0)};
class FD extends Date{constructor(...a){a.length?super(...a):super(clock.t)}static now(){return clock.t}}
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,checked:false,disabled:false,dataset:{},style:{},
  addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},closest(){return null}},
  {get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={};
const ctx={console,setTimeout,clearTimeout,Intl,Date:FD,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,parseFloat,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},
 navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},
 fetch:async(u)=>{calls.push(u);const j=(o)=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o),clone(){return this}});
   if(u.includes('world.openfoodfacts'))return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g'}});
   if(u.includes('prices.openfoodfacts'))return j({items:[{price:3.49,currency:'EUR',date:'2026-11-01',location:{osm_name:'Lidl',osm_address_city:'Zwolle'}}]});
   if(setup.isKw(u)){if(cdnFail)return {ok:false,status:503,json:async()=>({})};return j(setup.kw(data, u, clock.t))}
   return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const s of scripts)vm.runInContext(s,ctx);
const strip=s=>String(s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const wait=(ms=250)=>new Promise(r=>setTimeout(r,ms));
const fire=(id,ev,arg)=>handlers[id]&&handlers[id][ev]?handlers[id][ev](arg):undefined;
const tik=(id,dataset)=>fire(id,'click',{target:{dataset}});
const click=(id,dataset)=>{if(id==='prices'&&dataset.add!=null){tik('prices',{row:dataset.add});tik('sSheet',{s:'radd'})}else tik(id,dataset)}; // een winkel: tik op de regel, dan "Zet op mijn lijstje"
const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
const addIdx=(shop)=>{const m=els.prices.innerHTML.match(new RegExp('data-row="(\\d+)" data-shop="'+shop+'"'));return m?m[1]:null};
const count=(sub,from=0)=>calls.slice(from).filter(u=>u.includes(sub)).length;
const lists=()=>JSON.parse(ls.lists||'{}');
// Eén lijstje: alles staat erop; de vergelijking per winkel staat in "Waar haal je het?" (tik op de kop).
const showList=async()=>{fire('tabList','click');if(els.basketCard.hidden)click('listPickHead',{});await wait(50)};
(async()=>{
  // 0. beginstand: knop verborgen zonder lijstje, automatisch verversen staat standaard aan
  fire('tabList','click');
  ok(els.refreshBar&&els.refreshBar.hidden===true,'ververs-balk verborgen zolang er niets verversbaars op een lijstje staat');
  ok(els.autoRefresh&&els.autoRefresh.checked===true,'automatisch verversen staat standaard aan');
  fire('tabScan','click');
  // 1. opbouw: handmatig item (nog zonder winkel), pindakaas (barcode) en melk (naam) met de plusknop bij Jumbo
  mk('liName').value='bruine bonen';fire('listAdd','submit',{preventDefault(){}});
  {const k=Object.values(lists()).flat().find(x=>x.name==='bruine bonen');click('listItems',{act:'price',id:k.id});mk('priceVal').value='2,5';click('listItems',{act:'priceSave',id:k.id})} // eigen prijs bij het product
  mk('eanInput').value='8712100000000';fire('eanForm','submit',{preventDefault(){}});await wait();
  click('prices',{add:addIdx('Jumbo')});
  mk('nameInput').value='halfvolle melk 1 l';fire('nameForm','submit',{preventDefault(){}});await wait();
  click('prices',{add:addIdx('Jumbo')});
  let L=lists();
  ok(L.Jumbo&&L.Jumbo.length===2&&(L['']||[]).length===1,'opbouw: Jumbo 2 items, handmatig nog zonder winkel');
  ok(L.Jumbo.every(x=>x.upd===clock.t),'bij toevoegen wordt het ververs-tijdstip (upd) gezet');
  ok(L.Jumbo[1].q&&L.Jumbo[1].q===L.Jumbo[1].name,'item uit naamzoekopdracht onthoudt zoektekst (q): '+L.Jumbo[1].q);
  ok(JSON.stringify(L.Jumbo[0].mq)===JSON.stringify({name:'Pindakaas',brand:'Calvé',qty:'650 g'}),'bij toevoegen worden naam, merk en inhoud bewaard (mq): '+JSON.stringify(L.Jumbo[0].mq));
  ok(L.Jumbo[1].mq===undefined,'item uit naamzoekopdracht heeft geen mq (gebruikt q)');
  const manual=()=>Object.values(lists()).flat().find(x=>x.name==='bruine bonen');
  ok(manual().upd===undefined,'handmatig item heeft geen ververs-tijdstip');
  ok(els.refreshBar.hidden===false,'ververs-balk zichtbaar zodra er verversbare items zijn');
  // 2. verse prijzen: lijst openen haalt niets op
  let n0=calls.length;fire('tabList','click');await wait();
  ok(calls.length===n0,'verse prijzen (< 12 uur): openen van lijstje haalt niets op');
  // 3. +13 uur, automatisch UIT: lijstje openen haalt niets op; knop wel
  clock.t+=13*H;
  data[1].d[0].p=2.79;   // Jumbo pindakaas 3,09 -> 2,79
  data[2].d[0].p=1.09;   // Dirk melk 0,99 -> 1,09
  mk('autoRefresh').checked=false;fire('autoRefresh','change');
  ok(ls.autoRefresh==='false','instelling "automatisch" uit wordt bewaard');
  fire('tabScan','click');fire('tabList','click');await wait();
  ok(calls.length===n0,'automatisch uit: geen ophaalacties bij openen');
  ok(/13 uur geleden/.test(strip(els.refreshInfo.textContent+els.refreshInfo.innerHTML)),'toont leeftijd van de prijzen: '+strip(els.refreshInfo.textContent+els.refreshInfo.innerHTML));
  click('refreshBtn',{});await wait(600);
  ok(count('world.openfoodfacts',n0)===0,'verversen vraagt Open Food Facts niet om het product (limiet 15/min): '+count('world.openfoodfacts',n0)+' opvragingen');
  ok(count('prices.openfoodfacts',n0)===1,'Open Prices één keer gevraagd ('+count('prices.openfoodfacts',n0)+')');
  const kwQ=calls.slice(n0).filter(setup.isKw).map(u=>new URL(u).searchParams).map(p=>p.get('q')+(p.get('sort')?' (goedkoopste)':''));
  ok(kwQ.length===new Set(kwQ).size&&kwQ.includes('Calvé Pindakaas')&&kwQ.includes('halfvolle melk'),'supermarktprijzen na 12 uur opnieuw gevraagd, per product één keer: '+kwQ.join(', '));
  await showList();
  let t=strip(els.listItems.innerHTML);
  ok(/Calvé Pindakaas\s*€ 2,79 per stuk/.test(t),'Jumbo-pindakaas bijgewerkt naar € 2,79: '+t.slice(0,160));
  ok(!/was €/.test(t),'geen "was €…" meer (geen prijshistorie)');
  ok(/halfvolle melk 1 l\s*€ 1,05 per stuk/.test(t),'ongewijzigde melk blijft € 1,05');
  ok(/Jumbo € 3,84 laagste/.test(strip(els.basket.innerHTML)),'keuzescherm rekent met verse prijzen: Jumbo € 3,84');
  ok(/zojuist/.test(strip(els.refreshInfo.textContent+els.refreshInfo.innerHTML)),'info zegt zojuist');
  ok(/1 prijs gewijzigd/.test(els.toast.textContent),'melding: '+els.toast.textContent);
  ok(manual().price===2.5&&manual().upd===undefined,'handmatig item met eigen prijs blijft onaangeroerd');
  // 4. +13 uur, automatisch AAN: openen ververst zonder klik
  clock.t+=13*H;data[1].d[0].p=2.59;
  mk('autoRefresh').checked=true;fire('autoRefresh','change');
  ok(ls.autoRefresh==='true','instelling "automatisch" aan wordt bewaard');
  n0=calls.length;fire('tabScan','click');fire('tabList','click');await wait(600);
  ok(calls.length>n0,'automatisch aan: openen van lijstje haalt prijzen op');
  await showList();t=strip(els.listItems.innerHTML);
  ok(/Calvé Pindakaas\s*€ 2,59 per stuk/.test(t)&&!/was €/.test(t),'automatisch bijgewerkt naar € 2,59 (zonder "was")');
  // 5. bron valt uit: oude prijzen blijven, niets wordt gewist
  clock.t+=13*H;cdnFail=true;n0=calls.length;
  click('refreshBtn',{});await wait(600);
  L=lists();
  ok(L.Jumbo[0].price===2.59&&Object.keys(L.Jumbo[0].pm).length>=2&&Object.keys(L.Jumbo[1].pm).length>=3,'bron onbereikbaar: prijzen en winkelprijzen blijven staan');
  ok(/niet gelukt/.test(els.toast.textContent),'melding over mislukken: '+els.toast.textContent);
  ok(/13 uur geleden/.test(strip(els.refreshInfo.textContent+els.refreshInfo.innerHTML)),'tijdstip niet vernieuwd bij mislukken');
  await showList();
  ok(/Jumbo € 3,64 laagste/.test(strip(els.basket.innerHTML)),'keuzescherm blijft kloppen na mislukte verversing: Jumbo € 3,64');
  // 6. winkel heeft product niet meer + dubbel klikken = één run
  cdnFail=false;data[1].d=data[1].d.filter(x=>!/Calv/.test(x.n));clock.t+=13*H;n0=calls.length;
  click('refreshBtn',{});click('refreshBtn',{});await wait(700);
  ok(count('prices.openfoodfacts',n0)===1,'dubbel klikken start één verversing ('+count('prices.openfoodfacts',n0)+')');
  await showList();t=strip(els.listItems.innerHTML);
  ok(/Calvé Pindakaas\s*€ 2,59 per stuk/.test(t)&&/niet meer gevonden/.test(t),'product niet meer bij Jumbo: oude prijs blijft, gemarkeerd als niet meer gevonden: '+t.slice(0,200));
  ok(/Jumbo 1 van 2, geen Calvé Pindakaas € [\d,]+/.test(strip(els.basket.innerHTML)),'keuzescherm telt Jumbo nu als onvolledig (1 van 2): '+strip(els.basket.innerHTML).slice(0,300));
})();
