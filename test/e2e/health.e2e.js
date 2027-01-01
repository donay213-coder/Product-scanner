const fs=require('fs'),vm=require('vm');
const setup=require('./harness'); // voor het nagemaakte antwoord van KoopWizer
const html=fs.readFileSync(process.env.HTML||require('path').join(__dirname,'../../dist/index.html'),'utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const cjbData=[
 {n:'jumbo',d:[{n:'Jumbo Pindakaas 100% noten',l:'a',p:2.49,s:'350 g'},{n:'Calvé Pindakaas zonder zout',l:'b',p:3.29,s:'350 g'},{n:'Calvé Pindakaas',l:'c',p:3.09,s:'650 g'}]},
 {n:'ah',d:[{n:'Calvé Pindakaas',l:'d',p:3.19,s:'650 g'},{n:'Calvé Pindakaas zonder zout',l:'e',p:1.99,s:''}]}];
const OFFP={
 '8712100000000':{product_name:'Pindakaas',brands:'Calvé',quantity:'650 g',nutriscore_grade:'d',categories_tags:['en:plant-based-foods-and-beverages','en:spreads','en:chocolate-spreads'],ingredients_analysis_tags:['en:vegan','en:vegetarian'],allergens_tags:['en:peanuts'],traces_tags:['en:nuts'],states_tags:['en:ingredients-completed']},
 '8710000000077':{product_name:'Hazelnootpasta',brands:'Merk',quantity:'400 g',nutriscore_grade:'e',categories_tags:['en:spreads','en:hazelnut-spreads'],ingredients_analysis_tags:['en:non-vegan'],allergens_tags:['en:milk'],states_tags:[]},
 '8710000000066':{product_name:'Koekjes',brands:'Merk',quantity:'200 g',nutriscore_grade:'d',categories_tags:['en:snacks','en:cookies'],ingredients_analysis_tags:['en:vegan'],states_tags:['en:ingredients-completed']},
 '8710000000099':{product_name:'Pure pindakaas',brands:'Merk',quantity:'350 g',nutriscore_grade:'a',categories_tags:['en:spreads','en:peanut-butters']},
 '8710000000088':{product_name:'Mysterie',brands:'',quantity:'',nutriscore_grade:'c'},
 '8710000000055':{product_name:'Muesli',brands:'Merk',quantity:'500 g',nutriscore_grade:'c',categories_tags:['en:breakfast-cereals','en:mueslis']},
 '8710000000044':{product_name:'Crackers',brands:'Merk',quantity:'250 g',nutriscore_grade:'d',categories_tags:['en:biscuits-and-crackers','en:crackers']}};
const SRC=[
 {code:'3000000000011',product_name:'Pindakaas 100% noten',brands:'Jumbo',quantity:'350 g',nutriscore_grade:'b',ingredients_analysis_tags:['en:vegan'],allergens_tags:['en:peanuts'],states_tags:['en:ingredients-completed'],image_front_small_url:'https://img/11.jpg'},
 {code:'3000000000028',product_name:'Biologische pindakaas',brands:'Alnatura',quantity:'250 g',nutriscore_grade:'a',ingredients_analysis_tags:['en:vegan'],allergens_tags:['en:peanuts'],states_tags:[]},
 {code:'3000000000035',product_name:'Pindakaas met stukjes',brands:'Jumbo',quantity:'350 g',nutriscore_grade:'c',ingredients_analysis_tags:['en:non-vegan'],allergens_tags:['en:peanuts','en:milk'],states_tags:['en:ingredients-completed']},
 {code:'3000000000063',product_name:'Pindakaas klassiek',brands:'Merk',quantity:'350 g',nutriscore_grade:'d',ingredients_analysis_tags:['en:vegan'],allergens_tags:['en:peanuts'],states_tags:['en:ingredients-completed']},
 {code:'3000000000042',product_name:'Zoete pasta',brands:'X',quantity:'300 g',nutriscore_grade:'e',ingredients_analysis_tags:['en:vegan'],states_tags:['en:ingredients-completed']},
 {code:'8712100000000',product_name:'Pindakaas',brands:'Calvé',quantity:'650 g',nutriscore_grade:'d',states_tags:[]},
 {code:'3000000000059',product_name:'Pindakaas zonder zout',brands:'Calvé',quantity:'350 g',nutriscore_grade:'a',ingredients_analysis_tags:['en:vegan'],allergens_tags:['en:peanuts'],states_tags:['en:ingredients-completed']}];
const flags={rate429:false,filterBroken:false,sal:'',v2throw:false};const calls=[];
const handlers={},els={};
const mk=(id)=>els[id]||(els[id]=new Proxy({id,innerHTML:'',textContent:'',value:'',hidden:false,checked:false,disabled:false,open:false,dataset:{},style:{},addEventListener(t,f){(handlers[id]=handlers[id]||{})[t]=f},setAttribute(){},scrollIntoView(){},focus(){},appendChild(){},closest(){return null}},{get:(t,k)=>k in t?t[k]:undefined,set:(t,k,v)=>{t[k]=v;return true}}));
const ls={};
const ctx={console,setTimeout,clearTimeout,Intl,Date,URL,URLSearchParams,JSON,Math,Promise,Map,Set,Number,String,Array,Object,RegExp,Error,parseFloat,
 document:{addEventListener(){},getElementById:mk,createElement:()=>mk('x'+Math.random()),head:{appendChild(){}},querySelector:()=>null},navigator:{},location:{protocol:'https:'},
 localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v)}},
 fetch:async(u)=>{calls.push(u);const j=o=>({ok:true,status:200,json:async()=>o,text:async()=>JSON.stringify(o),clone(){return this}});
  if(u.startsWith('https://search.openfoodfacts.org/')){
   if(flags.sal==='throw')throw new TypeError('Load failed');
   if(flags.sal==='ok'){
    if(!/categories%3A%22/.test(u)||/_tags%3A/.test(u))return {ok:false,status:400,json:async()=>({errors:[{title:'UnknownFieldError'}]})}; // zoals de echte dienst
    return j({hits:SRC.map(o=>({code:o.code,product_name:o.product_name,brands:[o.brands],quantity:o.quantity,nutriscore_grade:o.nutriscore_grade,ingredients_analysis:o.ingredients_analysis_tags,allergens:o.allergens_tags,states:o.states_tags,countries:['en:netherlands']})),count:SRC.length});
   }
   return {ok:false,status:404,json:async()=>({})}}
  if(u.includes('api/v2/search')){
   if(flags.v2throw)throw new TypeError('Load failed');
   if(flags.rate429)return {ok:false,status:429,json:async()=>({})};
   if(flags.filterBroken&&u.includes('nutrition_grades_tags'))return j({products:[],count:0});
   if(u.includes('chocolate-spreads'))return j({products:[SRC[0]],count:1});
   return j({products:SRC,count:SRC.length})}
  if(u.includes('world.openfoodfacts.org/api/v2/product/')){const c=u.match(/product\/(\d+)/)[1];return OFFP[c]?j({status:1,product:OFFP[c]}):j({status:0})}
  if(u.includes('prices.openfoodfacts'))return j({items:[]});
  if(setup.isKw(u))return j(setup.kw(cjbData, u));
  return {ok:false,status:404,json:async()=>({})}}};
ctx.window=ctx;ctx.globalThis=ctx;vm.createContext(ctx);for(const s of scripts)vm.runInContext(s,ctx);
const strip=s=>String(s).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const wait=(ms=300)=>new Promise(r=>setTimeout(r,ms));
const fire=(id,ev,arg)=>handlers[id]&&handlers[id][ev]?handlers[id][ev](arg):undefined;
const ok=(c,m)=>{console.log((c?'OK  ':'FAIL')+' '+m);if(!c)process.exitCode=1};
const scan=async c=>{mk('eanInput').value=c;fire('eanForm','submit',{preventDefault(){}});await wait()};
const searches=()=>calls.filter(u=>u.includes('api/v2/search'));
const alt=()=>strip(els.altOut?els.altOut.innerHTML:'');
const pos=(t,s)=>t.indexOf(s);
(async()=>{
  // 1. zonder voorkeuren: knop, volgorde, prijs
  await scan('8712100000000');
  ok(els.altWrap&&els.altWrap.hidden===false,'knop "Gezondere keuzes" zichtbaar bij product met categorie en score D');
  ok(strip(els.prefBadge?els.prefBadge.innerHTML:'x')==='','geen voorkeur-badge zolang er geen voorkeuren zijn');
  fire('altBtn','click',{});await wait(700);
  let t=alt();console.log('ALT1:',t.slice(0,420));
  const s1=searches();
  ok(s1.length===2&&s1[0].includes('categories_tags=en%3Achocolate-spreads')&&s1[1].includes('categories_tags=en%3Aspreads'),'eerst meest specifieke categorie, daarna één niveau breder omdat er te weinig waren ('+s1.length+' zoekopdrachten)');
  ok(s1.every(u=>u.includes('countries_tags_en=netherlands'))&&s1.every(u=>/nutrition_grades_tags=a%7Cb%7Cc(&|$)/.test(u)),'alleen NL en alleen betere scores (a|b|c) gevraagd');
  ok(!/Zoete pasta/.test(t)&&!/Pindakaas klassiek/.test(t),'producten met slechtere (E) of gelijke (D) score niet getoond');
  ok(pos(t,'Pindakaas 100% noten')>=0&&pos(t,'Pindakaas 100% noten')<pos(t,'Pindakaas zonder zout')&&pos(t,'Pindakaas zonder zout')<pos(t,'Biologische pindakaas')&&pos(t,'Biologische pindakaas')<pos(t,'Pindakaas met stukjes'),'volgorde: prijs van laag naar hoog (2,49 · 3,29), zonder prijs achteraan (gezondst eerst)');
  ok(/goedkoopste eerst/.test(t),'kop zegt: goedkoopste eerst');
  ok(/€ 3,29/.test(t)&&/€ 2,49/.test(t)&&/Jumbo/.test(t)&&!/€ 1,99/.test(t),'winkelprijzen bij de alternatieven (3,29 en 2,49 bij Jumbo)');
  ok(/prijs onbekend/.test(t),'zonder zekere koppeling: "prijs onbekend"');
  ok(/Controleer altijd de verpakking/.test(t),'waarschuwing "controleer altijd de verpakking"');
  ok(/data-alt="3000000000011"/.test(els.altOut.innerHTML),'elk alternatief heeft een knop om het product te openen');
  // 2. voorkeuren instellen: vegan + melk
  mk('prefVegan').checked=true;fire('prefVegan','change');
  fire('prefAlg','change',{target:{dataset:{alg:'en:milk'},checked:true}});
  const pr=JSON.parse(ls.prefs||'{}');
  ok(pr.vegan===true&&(pr.allergens||[]).includes('en:milk'),'voorkeuren bewaard: '+ls.prefs);
  ok(strip(els.altOut.innerHTML)==='','alternatievenlijst wordt gewist als voorkeuren veranderen');
  ok(/Past bij je voorkeuren/.test(strip(els.prefBadge.innerHTML)),'badge bij gescand product: past bij voorkeuren (vegan, compleet, geen melk)');
  ok(/Controleer altijd de verpakking/.test(strip(els.prefBadge.innerHTML)),'badge bevat ook de waarschuwing');
  const n1=searches().length;
  fire('altBtn','click',{});await wait(700);
  t=alt();console.log('ALT2:',t.slice(0,300));
  ok(searches().length===n1,'zoekresultaten uit het geheugen: geen nieuwe zoekopdrachten ('+(searches().length-n1)+')');
  ok(pos(t,'Pindakaas zonder zout')>=0&&pos(t,'Pindakaas 100% noten')>=0,'passende alternatieven blijven');
  ok(!/Biologische pindakaas/.test(t),'alternatief met onvolledige ingrediënten wordt overgeslagen');
  ok(!/Pindakaas met stukjes/.test(t),'niet-vegan alternatief met melk wordt niet getoond');
  ok(/1 product overgeslagen omdat gegevens ontbreken/.test(t),'melding over overgeslagen producten: '+t.slice(-140));
  // 3. allergeen noten: sporen bij het gescande product
  fire('prefAlg','change',{target:{dataset:{alg:'en:nuts'},checked:true}});
  let b=strip(els.prefBadge.innerHTML);
  ok(/Past niet bij je voorkeuren/.test(b)&&/kan sporen van noten bevatten/.test(b),'badge waarschuwt voor sporen van noten: '+b);
  fire('prefAlg','change',{target:{dataset:{alg:'en:nuts'},checked:false}});
  ok(/Past bij je voorkeuren/.test(strip(els.prefBadge.innerHTML)),'allergeen uitzetten haalt de waarschuwing weg');
  // 4. te weinig gegevens: onbekend
  mk('prefVegan').checked=false;fire('prefVegan','change');
  await scan('8710000000077');
  fire('prefAlg','change',{target:{dataset:{alg:'en:milk'},checked:false}});
  mk('prefVegan').checked=true;fire('prefVegan','change');
  b=strip(els.prefBadge.innerHTML);
  ok(/Past niet bij je voorkeuren/.test(b)&&/niet vegan/.test(b),'niet-vegan product: waarschuwing: '+b);
  // 5. zonder scorefilter-ondersteuning (filter geeft niets): terugval zonder filter
  mk('prefVegan').checked=false;fire('prefVegan','change');
  flags.filterBroken=true;const n2=searches().length;
  fire('altBtn','click',{});await wait(700);
  const s2=searches().slice(n2);
  ok(s2.length===2&&s2[0].includes('nutrition_grades_tags')&&!s2[1].includes('nutrition_grades_tags'),'filter levert niets: tweede poging zonder scorefilter ('+s2.length+')');
  ok(/Pindakaas zonder zout/.test(alt()),'resultaten komen er alsnog via filteren in de browser');
  flags.filterBroken=false;
  // 6. limiet bereikt
  await scan('8712100000000');
  mk('prefVegan').checked=false;fire('prefVegan','change');
  flags.rate429=true;const n3=searches().length;
  await scan('8710000000066'); // categorie die nog niet in het geheugen staat
  fire('altBtn','click',{});await wait(500);
  t=alt();
  ok(/even druk.*over een minuut/.test(t),'limietmelding: '+t.slice(0,160));
  ok(!/Bekijk/.test(t),'geen resultaten bij limiet');
  flags.rate429=false;
  fire('altBtn','click',{});await wait(700);
  ok(/Pindakaas zonder zout/.test(alt()),'na de limiet opnieuw proberen werkt (mislukte zoekopdracht is niet bewaard)');
  // 7. geen knop als er niets te verbeteren of te zoeken valt
  await scan('8710000000099');
  ok(els.altWrap.hidden===true,'geen knop bij Nutri-Score A');
  await scan('8710000000088');
  ok(els.altWrap.hidden===true,'geen knop zonder categorie');
  // 8. alternatief openen
  await scan('8712100000000');fire('altBtn','click',{});await wait(700);
  const n4=calls.length;
  fire('altOut','click',{target:{dataset:{alt:'3000000000011'}}});await wait(400);
  ok(calls.slice(n4).some(u=>u.includes('product/3000000000011')),'tikken op een alternatief zoekt dat product op');
  // 9. voorkeurenpaneel
  ok(els.prefAlg&&els.prefAlg.innerHTML.includes('data-alg="en:milk"')&&els.prefAlg.innerHTML.includes('Melk')&&els.prefAlg.innerHTML.includes('Pinda'),'allergenenlijst bevat Melk en Pinda\'s');
  const note=(html.match(/<p class="mut" id="prefsNote">([\s\S]*?)<\/p>/)||[])[1]||'';
  ok(/ingevuld door vrijwilligers/.test(note)&&/controleer altijd de verpakking/i.test(note)&&/geen medisch advies/.test(note),'voorkeurenpaneel: door vrijwilligers, "geen medisch advies" en "controleer altijd de verpakking"');
  // 10. oude zoekfunctie weigert (Load failed, zoals op de iPhone): de nieuwe zoekdienst gaat eerst
  flags.sal='ok';flags.v2throw=true;
  fire('prefAlg','change',{target:{dataset:{alg:'en:milk'},checked:true}}); // melk-allergie: test dat de nieuwe veldnamen (allergens, states) gelezen worden
  await scan('8710000000055');const n5=calls.length;
  fire('altBtn','click',{});await wait(700);
  t=alt();const c5=calls.slice(n5);
  const sal=c5.filter(u=>u.startsWith('https://search.openfoodfacts.org/'));
  ok(sal.length>=1&&/categories%3A%22en%3Amueslis%22/.test(sal[0])&&/nutriscore_grade/.test(sal[0]),'nieuwe zoekdienst gevraagd, met categorie en scorefilter: '+(sal[0]||'').slice(0,160));
  ok(!c5.some(u=>u.includes('api/v2/search')),'oude zoekfunctie niet nodig als de nieuwe werkt');
  ok(/Pindakaas zonder zout/.test(t)&&!/Zoeken lukt nu niet/.test(t),'gezondere keuzes uit de nieuwe zoekdienst: '+t.slice(0,140));
  ok(!/Pindakaas met stukjes/.test(t),'product met melk valt weg bij melk-allergie (allergenen uit de nieuwe veldnamen)');
  fire('prefAlg','change',{target:{dataset:{alg:'en:milk'},checked:false}});
  // 11. nieuwe zoekdienst stuk: terugvallen op de oude
  flags.sal='throw';flags.v2throw=false;
  await scan('8710000000044');const n6=calls.length;
  fire('altBtn','click',{});await wait(700);
  ok(calls.slice(n6).some(u=>u.includes('api/v2/search')),'valt terug op de oude zoekfunctie');
  ok(/Pindakaas zonder zout/.test(alt()),'en toont dan toch alternatieven');
  flags.sal='';
})();
