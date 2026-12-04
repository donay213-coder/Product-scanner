const fs=require('fs'),vm=require('vm');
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
   if(u.includes('world.openfoodfacts')){if(u.includes('9999999999999'))return j({status:0});return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g'}})}
   if(u.includes('prices.openfoodfacts'))return j({items:[]});
   if(u.includes('cdn.jsdelivr.net'))return j(JSON.parse(fake));
   return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);
for(const s of scripts)vm.runInContext(s,ctx);
const strip=s=>s.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const wait=()=>new Promise(r=>setTimeout(r,250));
const click=(id,dataset)=>handlers[id].click({target:{dataset}});
const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
const addIdx=(shop)=>{const m=els.prices.innerHTML.match(new RegExp('data-add="(\\d+)" aria-label="Op lijstje '+shop+'"'));return m?m[1]:null};
(async()=>{
  // basket zonder lijstje: verborgen
  handlers.tabList.click();
  ok(els.basketCard.hidden===true,'mandje verborgen als er niets op het lijstje staat');
  handlers.tabScan.click();
  // A: pindakaas via barcode, op lijstje Jumbo
  mk('eanInput').value='8712100000000';handlers.eanForm.submit({preventDefault(){}});await wait();
  const ja=addIdx('Jumbo');ok(ja!==null,'Jumbo-rij met knop gevonden voor pindakaas');
  click('prices',{add:ja});
  // B: melk via naam, op lijstje Jumbo
  mk('nameInput').value='halfvolle melk 1 l';handlers.nameForm.submit({preventDefault(){}});await wait();
  const jb=addIdx('Jumbo');ok(jb!==null,'Jumbo-rij met knop gevonden voor melk');
  click('prices',{add:jb});
  handlers.tabList.click();
  const items=JSON.parse(ls.lists).Jumbo||[];
  ok(items.length===2,'2 producten op lijstje Jumbo ('+items.length+')');
  ok(items.every(x=>x.pm&&Object.keys(x.pm).length>=2),'elk product heeft prijzen per winkel opgeslagen: '+items.map(x=>x.name+' '+JSON.stringify(x.pm)).join(' | '));
  ok(els.basketCard.hidden===false,'mandje zichtbaar');
  const t=strip(els.basket.innerHTML);console.log('MANDJE:',t);
  ok(/Goedkoopst bij Jumbo\s*: € 4,14/.test(t),'Jumbo goedkoopste complete winkel, € 4,14');
  ok(/Albert Heijn alle 2 producten € 4,34/.test(t),'AH € 4,34');
  ok(/Dirk.*1 van 2.*mist: Calvé Pindakaas.*€ 0,99/.test(t),'Dirk onvolledig (1 van 2), mist pindakaas, € 0,99');
  ok(t.indexOf('Jumbo alle')<t.indexOf('Albert Heijn alle')&&t.indexOf('Albert Heijn alle')<t.indexOf('Dirk 1 van'),'volgorde: Jumbo, AH, Dirk');
  // Eén winkel of meer: 2 winkels scheelt € 0,06 (onder de drempel van € 3), maar staat er wel bij
  ok(/Advies Alles bij Jumbo € 4,14/.test(t)&&/2 winkels \(Jumbo en Dirk\): € 4,08, € 0,06 goedkoper/.test(t),'mix € 4,08 over 2 winkels, besparing € 0,06');
  ok(/Wat koop je dan waar/.test(t)&&/Dirk: halfvolle melk 1 l/i.test(t)&&/Jumbo: Calvé Pindakaas/.test(t),'uitsplitsing wat je waar koopt');
  // handmatig item zonder prijs telt niet mee
  mk('liName').value='bruine bonen';mk('liPrice').value='';handlers.listAdd.submit({preventDefault(){}});
  ok(/1 product zonder prijs is niet meegeteld/.test(strip(els.basket.innerHTML)),'item zonder prijs gemeld als niet meegeteld');
  // aantal ophogen via de UI: melk x2 -> Jumbo 3,09+2,10=5,19; mix 3,09+1,98=5,07; besparing 0,12
  const mid=(JSON.parse(ls.lists).Jumbo.find(x=>/melk/i.test(x.name))).id;
  click('listItems',{act:'inc',id:mid});
  let t2=strip(els.basket.innerHTML);
  ok(/Goedkoopst bij Jumbo\s*: € 5,19/.test(t2)&&/€ 5,07, € 0,12 goedkoper/.test(t2),'aantal 2 melk telt mee in totaal, mix en besparing');
  // afvinken via de UI haalt melk uit de berekening: alleen pindakaas, Jumbo 3,09 en geen mix-blok
  click('listItems',{act:'done',id:mid});
  let t3=strip(els.basket.innerHTML);
  ok(/Goedkoopst bij Jumbo\s*: € 3,09/.test(t3)&&!/Elk product bij de goedkoopste/.test(t3),'afgevinkt product telt niet mee, geen mix bij 1 product');
  click('listItems',{act:'done',id:mid});
  // lijstje bij AH met pindakaas: "alle lijstjes" ontdubbelt hetzelfde product
  mk('eanInput').value='8712100000000';handlers.eanForm.submit({preventDefault(){}});await wait();
  click('prices',{add:addIdx('Albert Heijn')});
  const all=JSON.parse(ls.lists);ok(all['Albert Heijn']&&all['Albert Heijn'].length===1,'pindakaas ook op lijstje Albert Heijn');
  handlers.tabList.click();
  mk('basketAll').checked=false;handlers.basketAll.change();
  ok(ls.basketAll==='false','keuze uit bewaard');
  const mine=strip(els.basket.innerHTML);
  ok(els.listShop.value==='Albert Heijn'||true,'(info) huidige lijst: '+els.listShop.value);
  ok(/Goedkoopst bij Jumbo\s*: € 3,09/.test(mine)&&!/Dirk/.test(mine)&&/Jumbo 1 product /.test(mine),'alleen dit lijstje (1 product): Jumbo 3,09, Dirk komt niet voor, got: '+mine.slice(0,90));
  mk('basketAll').checked=true;handlers.basketAll.change();
  const ta=strip(els.basket.innerHTML);
  ok(ls.basketAll==='true','keuze "alle lijstjes" bewaard');
  ok(/Goedkoopst bij Jumbo\s*: € 5,19/.test(ta),'alle lijstjes: pindakaas niet dubbel geteld (Jumbo 3,09 + 2 melk = 5,19), got: '+ta.slice(0,80));
})();
