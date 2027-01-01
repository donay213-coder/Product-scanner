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
   if(u.includes('world.openfoodfacts')){if(u.includes('9999999999999'))return j({status:0});return j({status:1,product:{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g'}})}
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
  // 1. onbekende barcode (bv. snack bij tankstation): naam onthouden
  mk('eanInput').value='9999999999999';handlers.eanForm.submit({preventDefault(){}});await wait();
  ok(/Onbekend product/.test(strip(els.prod.innerHTML)),'onbekend product wordt als onbekend getoond');
  mk('nameInput').value='Chocoladereep melk 45 g';handlers.nameForm.submit({preventDefault(){}});await wait();
  ok(/Chocoladereep melk 45 g/.test(strip(els.prod.innerHTML))&&(/EAN 9999999999999/.test(strip(els.prod.innerHTML))||(els.foodBox.hidden===false&&/EAN 9999999999999/.test(els.eanLine.textContent))),'naam gekoppeld aan barcode, barcode blijft zichtbaar (onder de naam of in "Wat zit erin?")');
  ok(JSON.parse(ls.names)['9999999999999']==='Chocoladereep melk 45 g','naam bewaard op apparaat');
  // 2. prijs bij een nieuwe eigen winkel
  mk('shop').value='__new';handlers.shop.change();
  ok(els.newShop.hidden===false,'invoerveld voor nieuwe winkel verschijnt');
  mk('newShop').value='Buurtsuper Jansen';mk('price').value='1,50';handlers.addForm.submit({preventDefault(){}});await wait();
  ok(JSON.parse(ls.customShops).includes('Buurtsuper Jansen'),'eigen winkel bewaard');
  ok(/Buurtsuper Jansen/.test(strip(els.prices.innerHTML))&&/€ 1,50/.test(strip(els.prices.innerHTML)),'eigen prijs staat in de vergelijking');
  ok(els.shop.innerHTML.includes('Eigen winkels')&&els.shop.innerHTML.includes('Buurtsuper Jansen'),'eigen winkel in keuzelijst');
  ok(els.shop.innerHTML.includes('Tankstations')&&els.shop.innerHTML.includes('>Shell<'),'tankstations in keuzelijst');
  // 3. prijs bij tankstation + op lijstje
  mk('shop').value='Shell';handlers.shop.change();mk('price').value='1,89';handlers.addForm.submit({preventDefault(){}});await wait();
  ok(/Buurtsuper Jansen/.test(strip(els.best.innerHTML)),'goedkoopste = Buurtsuper Jansen');
  const bj=(els.prices.innerHTML.match(/data-row="(\d+)" data-shop="Buurtsuper Jansen"/)||[])[1];
  click('prices',{add:bj}); // tik op de rij van Buurtsuper Jansen
  handlers.tabList.click();
  ok(/Chocoladereep/.test(strip(els.listItems.innerHTML))&&els.listShop.value==='Buurtsuper Jansen','op lijstje van de eigen winkel');
  // 4. winkel toevoegen in lijsttab, verwijderen alleen als leeg
  mk('shopName').value='Tabak & Zo';handlers.shopAdd.submit({preventDefault(){}});
  ok(els.listShop.value==='Tabak & Zo'&&els.shopDel.hidden===false,'nieuwe winkel in lijsttab, verwijderknop zichtbaar');
  mk('shopName').value='shell';handlers.shopAdd.submit({preventDefault(){}});
  ok(JSON.parse(ls.customShops).filter(x=>x.toLowerCase()==='shell').length===0,'bestaande winkel (Shell) niet dubbel toegevoegd');
  mk('listShop').value='Buurtsuper Jansen';handlers.listShop.change({target:{value:'Buurtsuper Jansen'}});
  handlers.shopDel.click();
  ok(JSON.parse(ls.customShops).includes('Buurtsuper Jansen'),'winkel met lijstje wordt niet verwijderd');
  // eerst het lijstje leeg (anders gaat het mee naar de gekozen winkel), dan de lege winkel kiezen en verwijderen
  handlers.listClearAll.click();handlers.listClearAll.click();
  mk('listShop').value='Tabak & Zo';handlers.listShop.change({target:{value:'Tabak & Zo'}});
  handlers.shopDel.click();
  ok(!JSON.parse(ls.customShops).includes('Tabak & Zo'),'lege eigen winkel wel verwijderd');
  // 5. naam blijft bij volgende scan van dezelfde barcode
  handlers.tabScan.click();
  mk('eanInput').value='9999999999999';handlers.eanForm.submit({preventDefault(){}});await wait();
  ok(/Chocoladereep melk 45 g/.test(strip(els.prod.innerHTML)),'onthouden naam bij opnieuw scannen');
})();

