/* Universal search that understands a whole sentence: "Fenner group dikhao", "HCV segment ke product",
   "thread locker dikhao", "MEKO ka water pump Mahindra Peugeot". Picks the filters above and lists the parts.
   Runs on this device, no AI needed. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const HI={'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','े':'e','ै':'ai','ो':'o','ौ':'au','ॉ':'o','ृ':'ri',
 'क':'k','ख':'kh','ग':'g','घ':'gh','च':'ch','छ':'chh','ज':'j','झ':'jh','ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'f','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h','ज़':'z','ं':'n','ँ':'n'};
const latin=v=>String(v).replace(/[\u0900-\u097F]/g,c=>HI[c]||'');
const words=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9\u0900-\u097F]+/g,' ').trim().split(' ').filter(Boolean);
// consonant outline, so that फैनर = FENNER, मीको = MEKO, लोकर = LOCKER
const bones=v=>{const t=latin(v).toUpperCase().replace(/[^A-Z]/g,'').replace(/PH/g,'F').replace(/CK/g,'K').replace(/C(?=[EIY])/g,'S').replace(/C(?!H)/g,'K');
  return t.slice(0,1).replace(/[EIOU]/,'A')+t.slice(1).replace(/[AEIOUY]/g,'').replace(/(.)\1+/g,'$1')};

const SAID={'वाटर':'WATER','वॉटर':'WATER','पंप':'PUMP','पम्प':'PUMP','महिंद्रा':'MAHINDRA','महिन्द्रा':'MAHINDRA','टाटा':'TATA','अशोक':'ASHOK','लेलैंड':'LEYLAND','मारुति':'MARUTI',
 'पीजियोट':'PEUGEOT','पिजियोट':'PEUGEOT','प्यूजो':'PEUGEOT','पीजो':'PEUGEOT','पिजो':'PEUGEOT','PIJO':'PEUGEOT','PIJIOT':'PEUGEOT','PEJO':'PEUGEOT','PEUGOT':'PEUGEOT','PEGEOT':'PEUGEOT',
 'थ्रेड':'THREAD','थ्रेट':'THREAD','लॉकर':'LOCKER','लोकर':'LOCKER','LOKAR':'LOCKER','LOKER':'LOCKER','क्लच':'CLUTCH','ब्रेक':'BRAKE','बेल्ट':'BELT','बेयरिंग':'BEARING','बियरिंग':'BEARING',
 'फिल्टर':'FILTER','फ़िल्टर':'FILTER','ऑयल':'OIL','आयल':'OIL','सील':'SEAL','प्लेट':'PLATE','कॉइल':'COIL','क्रॉस':'CROSS','पैड':'PAD','डिस्क':'DISC','शू':'SHOE','केबल':'CABLE','होज़':'HOSE','होज':'HOSE',
 'ट्रैक्टर':'TRACTOR','कार':'CAR','सेगमेंट':'SEGMENT','कैटेगरी':'CATEGORY','ब्रांड':'BRAND','ग्रुप':'GROUP','एचसीवी':'HCV','एलसीवी':'LCV'};
const BRAND_ALIAS={MEKO:['MIKO','MIKKO','MICO','MECO','MEECO','MIIKO','MI KO','ME KO','MEKKO'],FENNER:['FENAR','PHENNER','FENER'],Aayub:['AYUB','AYYUB','AYUBH','AYOOB','AYUP','AYUG','YUG','YUB','AIYUB']};
// words that only ask for something
const FILLER=new Set(('MUJHE MUZE MUJE MERA MERE KO KA KI KE HAI HE NA VAHAN WAHAN PER PAR PE ME MEIN MAIN JO AUR OR SE TAK BHI TO YE VO WO IS US EK KUCH SAB SARA SARE SAARE '+
 'DO DE DIJIYE DIKHAO DIKHA DIKHADO DIKHAIYE BATAO BATA BATAIYE CHAHIYE CHAIYE DEKHNA DEKHNI DEKHO LAO LA KAR KARO KARKE KARDO SELECT FILTER OPEN SHOW ME MY THE OF FOR AND ALL ONLY SIRF KEVAL PLEASE '+
 'PRODUCT PRODUCTS ITEM ITEMS PART PARTS GROUP BRAND COMPANY KAMPANI SEGMENT CATEGORY CATAGORY VEHICLE MODEL GADI GAADI GADDI WALA WALI WALE ANDAR DATA LIST SEARCH FIND NEED WANT I HAVE '+
 'मुझे मेरा को का की के है ना वहां वहाँ पर पे में जो और से भी तो ये वो कुछ सब सारे दो दे दीजिए दिखाओ दिखा बताओ बताइए चाहिए देखना है लाओ कर करो करके करदो सिलेक्ट ओनली सिर्फ केवल प्रोडक्ट प्रोडक्ट्स आइटम पार्ट कंपनी गाड़ी वाला वाली वाले अंदर').split(/\s+/));
const ASK=/\b(dikha\w*|show|chahiye|chaiye|select|filter|dekhna|products?|segment|categor\w*|group|brand)\b|दिखा|चाहिए|सिलेक्ट|देखना|प्रोडक्ट|सेगमेंट|कैटेगरी|ग्रुप|ब्रांड/i;

let cache=null;
function data(){
  if(cache&&cache.source===allData)return cache;
  const brands=new Map(),categories=new Map(),vehicles=new Set(),vocab=new Map(),blobs=new Array(allData.length);
  allData.forEach((row,i)=>{
    const group=clean(getField(row,'GROUP')).replace(/\s*-\s*OK$/i,'');
    if(group&&!brands.has(group.toUpperCase()))brands.set(group.toUpperCase(),group);
    const category=clean(getField(row,'CATAGORIES','CATEGORIES','CATEGORY'));
    if(category)categories.set(category,words(category).join(' '));
    words(getField(row,'VEHICLE')).forEach(w=>vehicles.add(w));
    const text=words([getField(row,'CODE','PART NUMBER'),getField(row,'PRODUCT NAME','DESCRIPTION'),category,getField(row,'VEHICLE'),getField(row,'MODEL'),
      getField(row,'OE. PART NO.'),getField(row,'CROSS REFERNCE NO.'),getField(row,'COMPANY PART NUMBER')].join(' '));
    text.forEach(w=>{if(w.length>2&&!/\d/.test(w))vocab.set(w,(vocab.get(w)||0)+1)});
    blobs[i]=' '+text.join(' ')+' ';
  });
  const byBones=new Map();
  [...vocab].sort((a,b)=>b[1]-a[1]).forEach(([w])=>{const k=bones(w);if(!byBones.has(k))byBones.set(k,w)});
  return cache={source:allData,brands:[...brands.values()],categories,vehicles,vocab,byBones,blobs};
}
function pickBrand(list){
  const d=data(),used=new Set();
  const joined=i=>[[list[i],[i]],i+1<list.length?[list[i]+' '+list[i+1],[i,i+1]]:null,i+1<list.length?[list[i]+list[i+1],[i,i+1]]:null].filter(Boolean);
  const norm=v=>String(v).toUpperCase().replace(/[^A-Z0-9]/g,'');
  for(const pass of ['exact','alias','sound']){
    for(let i=0;i<list.length;i++)for(const [text,at] of joined(i).reverse()){
      let hit=null;
      if(pass==='exact')hit=d.brands.find(b=>norm(b)===norm(text));
      else if(pass==='alias'){const key=Object.keys(BRAND_ALIAS).find(k=>BRAND_ALIAS[k].includes(text));hit=key&&d.brands.find(b=>norm(b)===norm(key))}
      else if(/[\u0900-\u097F]/.test(text)&&bones(text).length>1)hit=d.brands.find(b=>bones(b)===bones(text));
      if(hit){at.forEach(x=>used.add(x));return {brand:hit,used}}
    }
  }
  return {brand:'',used};
}
function understand(sentence){
  const d=data();
  let list=words(String(sentence).replace(/एच\s*सी\s*वी/g,' HCV ').replace(/एल\s*सी\s*वी/g,' LCV ').replace(/\bH\s+C\s+V\b/gi,' HCV ').replace(/\bL\s+C\s+V\b/gi,' LCV '));
  const {brand,used}=pickBrand(list);
  list=list.filter((w,i)=>!used.has(i)).map(w=>SAID[w]||w);
  const segments=[];
  const asSegment=/SEGMENT|सेगमेंट/i.test(sentence);
  list=list.filter(w=>{
    const s=w==='HCV'||w==='LCV'||w==='TRACTOR'?w:/^EARTH ?MOVERS?$/.test(w)?'EARTHMOVERS':asSegment&&w==='CAR'?'CAR':'';
    if(s){segments.push(s);return false}return true;
  });
  const rest=[];
  for(const word of list){
    if(FILLER.has(word))continue;
    let w=word;
    if(!/\d/.test(w)&&!d.vocab.has(w)){const near=d.byBones.get(bones(w));if(near&&bones(w).length>1)w=near;else if(/[\u0900-\u097F]/.test(w))continue}
    rest.push(w);
  }
  return {brand,segments,rest};
}
function find(q){
  const d=data(),brand=q.brand.toUpperCase();
  const pool=[];
  allData.forEach((row,i)=>{
    if(brand&&clean(getField(row,'GROUP')).replace(/\s*-\s*OK$/i,'').toUpperCase()!==brand)return;
    if(q.segments.length){const have=segmentTokens(getField(row,'SEGMENT'));if(!q.segments.some(s=>have.includes(s)))return}
    pool.push(i);
  });
  if(!q.rest.length)return {rows:pool.map(i=>allData[i]),matched:0};
  const needles=q.rest.map(w=>w.length>4&&w.endsWith('S')?w.slice(0,-1):w);
  let best=0,hits=[];
  for(const i of pool){
    let score=0;for(const n of needles)if(d.blobs[i].includes(' '+n))score++;
    if(score>best){best=score;hits=[i]}else if(score&&score===best)hits.push(i);
  }
  if(best<Math.ceil(needles.length/2))hits=q.brand&&!best?pool:[];
  return {rows:hits.map(i=>allData[i]),matched:best};
}
// The sentence result stays until the person changes a filter or the search box,
// even if the page refreshes the table on its own in between.
let pin=null;
const signature=()=>JSON.stringify([window.RAJ_V103_GET_ALL_MULTI_SELECTIONS(),$('#universalSearchInput').value,$('#searchInput').value]);
function keepResult(){
  const base=render;
  render=function(){
    if(pin){
      if(pin.sign===signature()){if(filtered!==pin.rows){filtered=pin.rows;visibleColumns=visibleColumnsForRows(filtered)}}
      else pin=null;
    }
    return base.apply(this,arguments);
  };
}
if(document.readyState==='complete')setTimeout(keepResult,0);else window.addEventListener('load',()=>setTimeout(keepResult,0),{once:true});
const frame=()=>new Promise(r=>setTimeout(r,450));
async function show(q,result){
  USER_FILTER_SCOPE_ACTIVE=true;pin=null;
  RAJ_V103_CLEAR_MULTI_FILTERS();
  ['groupFilter','subGroupFilter','segmentFilter','vehicleFilter','modelFilter','categoryFilter'].forEach(id=>{const el=$('#'+id);if(el)el.value=''});
  $('#searchInput').value='';$('#universalSearchInput').value='';
  if(q.brand)RAJ_V103_SET_MULTI_SELECTIONS('groupFilter',[q.brand]);
  if(q.segments.length)RAJ_V103_SET_MULTI_SELECTIONS('segmentFilter',q.segments);
  applyFilters(true);
  await frame();
  if(q.rest.length){
    // tick the categories that were asked for by name
    const d=data(),phrase=' '+q.rest.join(' ')+' ';
    const asked=[...d.categories].filter(([,c])=>c.length>3&&phrase.includes(' '+c+' ')).map(([,c])=>c);
    if(asked.length){
      const wanted=[...new Set(result.rows.map(r=>clean(getField(r,'CATAGORIES','CATEGORIES','CATEGORY'))))].filter(c=>asked.some(a=>(' '+d.categories.get(c)+' ').includes(' '+a+' ')));
      if(wanted.length&&wanted.length<=8)RAJ_V103_SET_MULTI_SELECTIONS('categoryFilter',wanted);
    }
    filtered=result.rows;visibleColumns=visibleColumnsForRows(filtered);page=1;
    pin={rows:result.rows,sign:signature()};render();
  }
  document.getElementById('priceTable')?.scrollIntoView({behavior:'smooth',block:'start'});
  const label=[q.brand,q.segments.join(' + '),q.rest.join(' ')].filter(Boolean).join(' · ');
  const status=$('#voiceStatus');if(status)status.textContent=label+' — '+filtered.length.toLocaleString('en-IN')+' products';
  window.RAJ_REPLY?.results();
}
/* true when the sentence was understood and shown; a bare part number is left to the normal search */
function run(sentence){
  const text=String(sentence||'').trim();
  if(!text)return false;
  const q=understand(text);
  const asked=ASK.test(text)||q.brand||q.segments.length||/[\u0900-\u097F]/.test(text);
  if(!asked||!(q.brand||q.segments.length||q.rest.length))return false;
  const result=find(q);
  if(!result.rows.length)return false;
  show(q,result).catch(e=>console.warn('Smart search:',e));
  return true;
}
window.RAJ_SMART={run,understand,find};
})();
