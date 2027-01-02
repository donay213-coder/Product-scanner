'use strict';
// Afdelingen in de winkel, in de volgorde van een gewone looproute. Een product komt in een afdeling op
// (1) je eigen keuze, (2) de categorie van Open Food Facts, (3) woorden in de naam. Lukt dat niet: "Overig".
// Woorden: "!" = beslissend (diepvries), "~" = zwak (smaak of ingrediënt, zoals "melk" in "Hagelslag melk").
const AISLES = [
  ['groente', 'Groente en fruit', ['jonagold', 'elstar', 'kanzi', 'pink lady', 'granny smith', 'braeburn', 'junami', 'handappels', 'stoofperen', 'fruitschaal', '~banaan', '~bananen', '~kers', '~kersen', 'komkommer', 'komkommers', 'ui', 'uien', 'tomaat', 'tomaten', '~appel', '~appels', '~peer', '~peren', '~sinaasappel', '~sinaasappels', '~mandarijn', '~mandarijnen', '~citroen', '~citroenen', '~limoen', 'druiven', '~aardbeien', '~blauwe bessen', '~frambozen', '~kiwi', '~mango', '~ananas', '~meloen', 'avocado', 'spinazie', 'sla', 'ijsbergsla', 'rucola', 'andijvie', 'boerenkool', 'champignons', '~paprika', '~paprikas', 'wortel', 'wortels', 'wortelen', 'winterpeen', 'courgette', 'aubergine', 'pompoen', 'pompoenen', 'broccoli', 'bloemkool', 'prei', 'knoflook', 'aardappel', 'aardappelen', 'aardappels', 'kruimige', 'sperziebonen', 'doperwten', 'snijbonen', 'spruitjes', 'gember', 'radijs', 'bleekselderij', 'kruiden', 'peterselie', 'basilicum', 'koriander', 'salade', 'maaltijdsalade', 'rauwkost', 'groente', 'groenten', 'soepgroenten', 'wokgroenten', 'stamppotgroenten', 'fruit', 'fruitsalade']],
  ['brood', 'Brood en gebak', ['taart', 'kruimeltaart', 'brood', 'broden', 'bolletjes', 'bollen', 'pistolets', 'stokbrood', 'baguette', 'croissant', 'croissants', 'beschuit', 'krentenbollen', 'ontbijtkoek', 'tijgerbrood', 'casino', 'afbakbroodjes', 'broodjes', 'pita', 'naan', 'crackers', 'knackebrod', 'rijstwafels', 'muffins', 'appeltaart', 'taart', 'gebak', 'tompouce', 'saucijzenbroodje', 'chocoladebroodjes', 'chocoladebroodje', 'taartjes', 'koffiebroodjes', 'borrelbrood', 'appelflap', 'appelflappen', 'roomboterkoek', 'boterkoek', 'croissantjes', 'saucijzenbroodjes']],
  ['vlees', 'Vlees, vis en vega', ['~kip', 'kipfilet', 'kippendijen', 'kippenpoten', 'filet', 'gehakt', 'gehaktballen', 'hamburger', 'hamburgers', 'burger', 'burgers', 'biefstuk', 'steak', 'schnitzel', 'karbonade', 'karbonades', 'lapjes', 'spek', 'spekjes', 'shoarma', 'gyros', 'braadworst', 'worstjes', 'saucijzen', 'slavink', 'slavinken', 'nuggets', 'vleesvervanger', 'garden gourmet', 'vegetarische slager', 'beyond meat', 'vegaburger', 'vegetarische', 'tofu', 'tempeh', 'zalm', 'tonijnsteak', 'kabeljauw', 'pangasius', 'garnalen', 'mosselen', 'vis', 'visfilet', 'haring', 'makreel', 'kibbeling', 'lekkerbekje', 'rundvlees', 'varkensvlees', 'stoofvlees', 'sukadelappen', 'vlees', 'kotelet', 'koteletten', 'lamskotelet', 'drumsticks', 'kipdijfilet', 'spareribs', 'ossenhaas', 'varkenshaas']],
  ['kaas', 'Kaas en vleeswaren', ['kaas', 'plakken kaas', 'geitenkaas', 'mozzarella', 'brie', 'camembert', 'feta', 'parmezaan', 'parmigiano', 'beemster', 'old amsterdam', 'goudse', 'leerdammer', 'roomkaas', 'smeerkaas', 'zuivelspread', 'ham', 'achterham', 'beenham', 'salami', 'cervelaat', 'boterhamworst', 'leverworst', 'kipfilet plakken', 'rosbief', 'fricandeau', 'ontbijtspek', 'filet americain', 'pate', 'pastei', '~rookworst', 'knakworst', 'knakworstjes', 'hummus', 'tapenade', 'tapas', 'olijven', 'slaatje', 'salade kip', 'eiersalade', 'tonijnsalade', 'zalmslaatje', 'dip', 'dips', 'salsa']],
  ['zuivel', 'Zuivel en eieren', ['optimel', 'almhof', 'danoontje', 'roomyoghurt', '~melk', 'halfvolle', 'volle melk', 'magere melk', 'karnemelk', 'chocolademelk', 'yoghurt', 'kwark', 'skyr', 'vla', 'pudding', 'toetje', 'toetjes', 'boter', 'roomboter', 'margarine', 'halvarine', 'slagroom', 'room', 'kookroom', 'creme fraiche', 'zure room', 'ei', 'eieren', 'scharreleieren', 'koffiemelk', 'koffieroom', 'drinkyoghurt', 'alpro', 'havermelk', 'sojamelk', 'amandelmelk', 'becel', 'blue band', 'zuivel']],
  ['ontbijt', 'Ontbijt en beleg', ['pindakaas', 'hagelslag', 'vlokken', 'chocoladepasta', 'hazelnootpasta', 'nutella', 'speculoospasta', 'jam', 'confiture', 'honing', 'stroop', 'appelstroop', 'muisjes', 'gestampte muisjes', 'vruchtenhagel', 'cruesli', 'muesli', 'granola', 'havermout', 'cornflakes', 'ontbijtgranen', 'brinta', 'pindakaas', 'notenpasta', 'chocoladevlokken', 'de ruijter', 'venz', 'haver', 'havervlokken', 'oats', 'overnight oats', 'ontbijtkoek', 'sandwich spread']],
  ['pasta', 'Pasta, rijst en wereldkeuken', ['pasta', 'spaghetti', 'macaroni', 'penne', 'fusilli', 'tagliatelle', 'lasagne', 'lasagnebladen', 'ravioli', 'tortellini', 'gnocchi', 'rijst', 'zilvervliesrijst', 'mie', 'noedels', 'noodles', 'couscous', 'bulgur', 'quinoa', 'tortilla', 'tortillas', 'wraps', 'taco', 'tacos', 'nachos', 'kokosmelk', 'sojasaus', 'ketjap', 'sambal', 'kroepoek', 'boemboe', 'currypasta', 'woksaus', 'conimex', 'honig', '!mix voor', 'verstegen', 'sriracha', 'trassie', 'atjar', 'matzes', 'go tan', 'santa maria', 'old el paso']],
  ['conserven', 'Soep, saus en conserven', ['!soep', 'bouillon', 'bouillonblokjes', 'tomatenpuree', 'passata', 'jus naturel', 'gezeefde tomaten', 'gepelde tomaten', 'tomatenblokjes', 'gepelde tomaten', 'pastasaus', 'saus', 'sauzen', 'ketchup', 'mayonaise', 'mayo', 'fritessaus', 'mosterd', 'dressing', 'azijn', 'olie', 'olijfolie', 'zonnebloemolie', 'bonen', 'kidneybonen', 'kikkererwten', 'linzen', 'mais', 'appelmoes', 'augurken', 'zilveruitjes', 'tonijn', 'sardines', 'blik', 'zout', 'peper', 'kruidenmix', 'bloem', 'suiker', 'bakmix', 'paneermeel', 'unox', 'heinz', 'calve', 'hak', 'remia', 'bonenschotel', 'balsamico', 'tomato frito', 'zeezout', 'sea salt', 'kruiden en specerijen', 'specerijen', '!pastasaus', '!maggi', '!knorr']],
  ['snoep', 'Koek, snoep en chips', ['knabbels', 'smikkels', 'pretzel', 'pretzels', 'snack', 'snacks', 'tijgernootjes', 'red band', 'venco', 'katja', 'autodrop', 'lonka', 'nougat', 'rotsjes', 'pindarotsjes', 'fruitella', 'mentos', 'skittles', 'smarties', 'spekjes', 'schuimpjes', 'zoete appels', 'dropjes', 'pepsels', 'borrelnoten', 'pindamix', 'cheetos', 'm ms', 'chocos', '!btween', 'cashew', 'pinda mix', 'cashew pinda', 'chips', 'crisps', 'pringles', 'nootjes', 'noten', 'pindas', 'cashewnoten', 'borrelnootjes', 'zoutjes', 'popcorn', 'koek', 'koekjes', 'biscuit', 'biscuits', 'stroopwafels', 'wafels', 'speculaas', 'kano', 'eierkoeken', '~chocolade', '~chocola', 'reep', 'repen', 'chocolonely', 'milka', 'snickers', 'mars', 'twix', 'kitkat', 'm m s', 'snoep', 'drop', 'winegums', 'haribo', 'zuurtjes', 'kauwgom', 'pepermunt', 'marshmallows', 'lays', 'doritos', 'tuc', 'cookies', 'cookie', 'koeken', 'maoam', 'zuurstokken', 'zuurstok', 'uitdeelzak', 'snoepjes', 'lolly', 'lollys', 'toffees', 'bonbons', 'pralines', 'chocoladeletter', 'pepernoten', 'kruidnoten', 'snack mix', 'brownie', 'brownies', 'notenmix', 'studentenhaver', 'gesuikerde', 'gesuikerd', 'toblerone', 'verkade', 'droste', 'lindt', 'ritter sport', 'cote d or', 'spritsen', 'sprits', 'kletskoppen', 'krakelingen', 'cake', 'cakes', 'cakeplakjes', 'plakcake', 'custardcakes', 'kanos', 'digestive', 'mcvities', 'liga', 'milkbreak', 'scholiertje', 'evergreen', 'sultana', 'bastogne', 'lu']],
  ['dranken', 'Frisdrank, sap, koffie en thee', ['van de boom', 'frisfruit', 'drank', 'dubbelfrisss', 'appelsientje', 'flevosap', 'tintelfruit', 'roosvicee', 'karvan cevitam', 'wicky', 'taksi', 'capri sun', 'sourcy', 'crystal clear', 'fruitdrink', 'vitaminwater', 'cider', 'cola', 'coca cola', 'pepsi', 'fanta', 'sprite', '7up', 'frisdrank', 'limonade', 'siroop', 'ranja', 'sap', 'jus', 'jus d orange', 'smoothie', 'water', 'mineraalwater', 'bronwater', 'spa', 'chaudfontaine', 'bar le duc', 'ice tea', 'icetea', 'tea', 'thee', 'koffie', 'koffiebonen', 'koffiepads', 'koffiecups', 'capsules', 'nespresso', 'senseo', 'douwe egberts', 'oploskoffie', 'energiedrank', 'red bull', 'monster', 'lipton', 'pickwick', 'maaza', 'tonic', 'ginger ale', 'cassis', 'fristi', 'chocomel', 'drinken', 'nescafe', 'energy drink', 'energydrink', 'sportdrank', 'aa drink']],
  ['alcohol', 'Bier en wijn', ['bier', 'pils', 'speciaalbier', 'heineken', 'grolsch', 'amstel', 'hertog jan', 'brand', 'bavaria', 'jupiler', 'radler', 'wijn', 'rode wijn', 'witte wijn', 'rose', 'prosecco', 'cava', 'champagne', 'port', 'sherry', 'jenever', 'whisky', 'wodka', 'rum', 'gin', 'likeur', 'cider', 'alcoholvrij bier', 'krat', 'chardonnay', 'sauvignon', 'sauvignon blanc', 'merlot', 'cabernet', 'pinot', 'pinot grigio', 'shiraz', 'syrah', 'malbec', 'tempranillo', 'rioja', 'chablis', 'verdejo', 'riesling', 'primitivo', 'montepulciano', 'chianti', 'bordeaux', 'cotes du rhone', 'lambrusco', 'moscato', 'jopen', 'texels', 'la chouffe', 'leffe', 'affligem', 'hoegaarden', 'westmalle', 'duvel', 'la trappe', 'corona', 'desperados', 'ipa', 'tripel', 'dubbel', 'weizen', 'weissbier', 'witbier', 'bockbier']],
  ['diepvries', 'Diepvries', ['!diepvries', 'bevroren', 'ijs', 'ijsjes', 'roomijs', 'magnum', 'ola', 'cornetto', 'vissticks', 'iglo', 'patat', 'friet', 'frites', 'kroketten', 'kroket', 'frikandel', 'frikandellen', 'bitterballen', 'loempia', 'loempias', 'pizza', 'pizzas', '!ristorante', 'diepvriesgroente', 'spinazie a la creme', 'bladerdeeg', 'pizzadeeg', 'taartdeeg', 'kruimeldeeg']],
  ['drogist', 'Drogisterij en baby', ['bonbebe', 'olvarit', 'knijpfruit', 'tandpasta', 'tandenborstel', 'mondwater', 'shampoo', 'conditioner', 'douchegel', 'deodorant', 'deo', 'zeep', 'handzeep', 'bodylotion', 'dagcreme', 'nachtcreme', 'zonnebrand', 'scheermesjes', 'scheerschuim', 'maandverband', 'tampons', 'inlegkruisjes', 'luiers', 'pampers', 'billendoekjes', 'babyvoeding', 'flesvoeding', 'nutrilon', 'paracetamol', 'ibuprofen', 'pleisters', 'vitamine', 'vitamines', 'wattenschijfjes', 'make up', 'mascara', 'nagellak', 'haargel', 'haarlak', 'tissues', 'zakdoekjes', 'nivea', 'andrelon', 'reinigingsdoekjes', 'vochtige doekjes', 'gezichtsreiniger', 'serum', 'haarverf', 'oral b', 'zendium', 'prodent', 'sensodyne', 'babypap',  'opvolgmelk', 'zuigelingenvoeding', 'zwemluier', 'dextrose', '!olvarit', '!bambix', '!nutrilon', '4m', '6m', '8m', '10m', '12m', 'peuter', 'baby']],
  ['huishouden', 'Huishouden en dieren', ['wc papier', 'wcpapier', 'toiletpapier', 'keukenpapier', 'keukenrol', 'afwasmiddel', 'vaatwastabletten', 'vaatwasmiddel', 'wasmiddel', 'waspoeder', 'wascapsules', 'wasverzachter', 'allesreiniger', 'schoonmaakmiddel', 'bleek', 'glorix', 'wc eend', 'ontkalker', 'sponzen', 'schuursponsjes', 'vaatdoekjes', 'vuilniszakken', 'vuilniszak', 'afvalzakken', 'aluminiumfolie', 'huishoudfolie', 'bakpapier', 'boterhamzakjes', 'diepvrieszakjes', 'batterijen', 'lampen', 'kaarsen', 'waxinelichtjes', 'kattenvoer', 'hondenvoer', 'kattenbakvulling', 'kattengrit', 'hondensnacks', 'voer', 'whiskas', 'felix', 'pedigree', 'brekkies', 'brokjes', 'smuldier', 'kattensnoepjes', 'vogelvoer', 'strooisel']],
];
const OTHER = ['overig', 'Overig'];
const LABEL = Object.fromEntries([...AISLES.map(([k, l]) => [k, l]), OTHER]);
const ORDER = [...AISLES.map(([k]) => k), OTHER[0]];

// Categorieën van Open Food Facts; de eerste regel die past, wint (specifiek vóór algemeen).
const CAT_RULES = [
  ['diepvries', ['en:frozen-foods', 'en:ice-creams', 'en:frozen-desserts']],
  ['alcohol', ['en:alcoholic-beverages', 'en:beers', 'en:wines']],
  ['drogist', ['en:baby-foods', 'en:baby-milks']],
  ['huishouden', ['en:pet-food', 'en:cat-food', 'en:dog-food']],
  ['kaas', ['en:cheeses', 'en:prepared-meats', 'en:hams']],
  ['ontbijt', ['en:nut-butters', 'en:peanut-butters', 'en:hazelnut-spreads', 'en:sweet-spreads', 'en:jams', 'en:honeys', 'en:breakfast-cereals', 'en:chocolate-sprinkles']],
  ['brood', ['en:breads']],
  ['conserven', ['en:canned-foods', 'en:soups', 'en:sauces', 'en:condiments']],
  ['pasta', ['en:pastas', 'en:rices', 'en:noodles']],
  ['zuivel', ['en:milks', 'en:yogurts', 'en:eggs', 'en:butters', 'en:creams', 'en:dairy-desserts', 'en:dairies']],
  ['vlees', ['en:meats', 'en:fishes', 'en:seafood', 'en:meat-analogues']],
  ['groente', ['en:fresh-vegetables', 'en:fresh-fruits', 'en:fruits', 'en:vegetables']],
  ['snoep', ['en:biscuits', 'en:cakes', 'en:chocolates', 'en:confectioneries', 'en:candies', 'en:crisps', 'en:salty-snacks', 'en:sweet-snacks', 'en:snacks']],
  ['dranken', ['en:coffees', 'en:teas', 'en:waters', 'en:sodas', 'en:juices', 'en:beverages']],
];

const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/['’‘`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

const KW = AISLES.map(([key, , words]) => [key, words.map((w) => {
  const strong = w[0] === '!', weak = w[0] === '~', k = norm(w.replace(/^[!~]/, ''));
  return { k, f: strong ? 3 : weak ? 0.5 : 1 };
})]);

// Korte woorden alleen als laatste deel van een samenstelling als ze daar echt zo gebruikt worden (appelsap, roomijs),
// anders vangt 'rum' ook 'serum' en 'ola' ook 'Bessola'.
const SHORT_HEADS = new Set(['sap', 'jam', 'ham', 'ijs', 'sla']);
function hit(k, words, padded) {
  if (k.includes(' ')) return padded.includes(` ${k} `) ? k.length + 5 : 0;
  let best = 0;
  for (const w of words) {
    if (w === k) best = Math.max(best, k.length + 5);
    else if ((k.length >= 4 || SHORT_HEADS.has(k)) && w.length >= k.length + 2 && w.endsWith(k)) best = Math.max(best, k.length); // samenstelling: volkorenbrood
  }
  return best;
}

// Dezelfde namen komen steeds terug (elke aanbieding bij elk product op het lijstje): onthouden scheelt seconden.
const seen = new Map();
function byName(name) {
  const k = String(name == null ? '' : name), had = seen.get(k);
  if (had !== undefined) return had;
  const a = aisleOf(k);
  if (seen.size > 20000) seen.clear();
  seen.set(k, a);
  return a;
}
function aisleOf(name) {
  const s = norm(name);
  if (!s) return null;
  const words = s.split(' '), padded = ` ${s} `;
  let best = null, top = 0, weakOnly = false;
  for (const [key, kws] of KW) for (const { k, f } of kws) {
    const sc = hit(k, words, padded) * f;
    if (sc > top) { top = sc; best = key; weakOnly = f < 1; }
  }
  // Alleen een smaakwoord als fruit ("Van de Boom Appel 1 l") en een inhoud in liters: dan is het drinken.
  if (best === 'groente' && weakOnly && /\d\s*(l|liter|ml|cl)( |$)/.test(s)) return 'dranken';
  return best;
}

function byCats(cats) {
  if (!Array.isArray(cats) || !cats.length) return null;
  const set = new Set(cats);
  for (const [key, tags] of CAT_RULES) if (tags.some((t) => set.has(t))) return key;
  return null;
}

// Indeling van de winkels zelf, zoals KoopWizer die meegeeft ("Aardappelen, groente & fruit", "vers > groente"). Elke naam is één
// stem voor een afdeling (de eerste regel die past); de meeste stemmen winnen. Veel zekerder dan de naam: schuurmiddel met
// citroen is geen fruit en ketchup geen groente. Staat het gelijk, dan beslist de naam.
const SHOP_RULES = [
  ['drogist', /\b(baby|peuter|dreumes|drogist|gezondheid|verzorging|haarverzorging|cosmetica|zelfzorg|geneesmiddel|keel|supplement|shampoo|douche)|vanaf \d+ maanden/],
  ['huishouden', /\b(huishoud|huisdier|dieren|kat\b|katten|hond|toilet)|wasmiddel|afwas|vaatwas|schoonmaak|natvoer/],
  ['diepvries', /diepvries|\b(room|schep|hand)?ijs\b/],
  ['conserven', /conserven|soep|saus|sauzen|tomatenblokjes|\bolie|ketchup|\bzuren|azijn|bouillon|tomatenpuree|gepelde|peulvruchten|\bbonen\b|dressing/],
  ['ontbijt', /ontbijt(?!drank|koek)|beleg\b|pindakaas|hazelnoot|choco(lade)?pasta|hagelslag|\bjam\b|jam\b|muesli|havermout|bakproducten|bakmix/],
  ['snoep', /\bkoek|snoep|chocolade(?!melk)|chips|zoutjes|\bnoten|nootjes|\bdrop\b|biscuit|borrel|\brepen|\bsnacks?\b/],
  ['alcohol', /\b(bier|wijn|pils|radler|sterke drank|aperitie|cider)/],
  ['zuivel', /zuivel|yoghurt|kwark|\bmelk\b|karnemelk|chocolademelk|\beieren|boter|margarine|halvarine|\bvla\b|toetje|slagroom|skyr/],
  ['groente', /^(verse )?(groenten?|fruit|aardappel(s|en)?)(,| en | & |$)|^f v$|^(tomaat|tomaten|paprika|sla|ui|uien|prei|knoflook|appels|peren|bananen|citrus|sinaasappels|druiven|kiwi|avocado|komkommers?|champignons|wortel|wortels|wortelen|bloemkool|broccoli)(,| en | & |$)/],
  ['dranken', /frisdrank|\b(frisse?|dranken|koffie|thee|cola|water|limonade|energy)\b|sap\b|sappen|siroop|siropen|drankjes|smoothie|thee$/],
  ['kaas', /kaas|kazen|vleeswaren|leverworst/],
  ['vlees', /\b(vlees|vis|kip|kipfilet|gehakt|rund|varkens|vegetarisch|worst)|rookworst|gehakt\b/],
  ['pasta', /\b(pasta|rijst|wereldkeuken|spaghetti|macaroni|wraps|mie|noedels)|keukens?\b|maaltijdpakket|maaltijdmix/],
  ['brood', /brood|broden|bakkerij|gebak|taart|croissant/],
];
function byShop(cats, name) {
  const votes = new Map();
  for (const c of Array.isArray(cats) ? cats : []) {
    const s = String(c).toLowerCase().split('>').pop().replace(/&amp;/g, '&').replace(/[^a-zà-ÿ0-9,&]+/g, ' ').trim();
    const r = SHOP_RULES.find(([, re]) => re.test(s));
    if (r) votes.set(r[0], (votes.get(r[0]) || 0) + 1);
  }
  const top = Math.max(0, ...votes.values()), best = [...votes.keys()].filter((k) => votes.get(k) === top);
  const own = best.length > 1 ? byName(name) : null;
  return best.includes(own) ? own : best[0] || null;
}

const valid = (k) => !!k && Object.prototype.hasOwnProperty.call(LABEL, k);
const fixKey = (name) => norm(name);

function of(item, fixes) {
  if (!item) return OTHER[0];
  if (valid(item.ai)) return item.ai;
  const f = fixes && fixes[fixKey(item.name)];
  if (valid(f)) return f;
  if (valid(item.ac)) return item.ac;
  return byName(item.name) || OTHER[0];
}

function group(items, fixes) {
  const by = new Map();
  for (const it of items || []) { const k = of(it, fixes); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
  return ORDER.filter((k) => by.has(k)).map((k) => ({ key: k, label: LABEL[k], items: by.get(k) }));
}

const LIST = ORDER.map((k) => ({ key: k, label: LABEL[k] }));
const API = { byName, byCats, byShop, of, group, fixKey, LIST, label: (k) => LABEL[k] || OTHER[1] };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.Aisles = API;
