/* Voice / typed commands: "RKI ka catalog do", "Fenner price list", "main index", "AA7015 ki photo".
   Works without any key. If a Gemini key is saved on this device, Gemini listens and understands instead.
   The key stays in this browser only; never write a key into the website files. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const KEY='raj_gemini_key';
const MODEL='gemini-flash-latest';
const norm=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const getKey=()=>{try{return localStorage.getItem(KEY)||''}catch(e){return ''}};
const status=t=>{const el=$('#voiceStatus');if(el)el.textContent=t};

const WORDS={
  catalog:/catalog|catalogue|catlog|कैटल[ॉाो]ग|कैटेलॉग|केटल[ॉाो]ग|कैटलॉक/i,
  price:/price\s*-?\s*(list|book)|pricelist|rate\s*list|प्राइस\s*(लिस्ट|बुक)|रेट\s*लिस्ट|भाव\s*पत्रक/i,
  index:/\bindex\b|इंडेक्स|इन्डेक्स/i,
  image:/\b(image|images|photo|photos|picture|pic|foto)\b|इमेज|फोटो|फ़ोटो|तस्वीर/i
};
const FILLER=/(^|\s)(ka|ke|ki|ko|do|de|dikhao|dikha|dijiye|chahiye|mujhe|mera|please|download|karo|kar|show|open|the|of|me|का|के|की|को|दो|दे|दिखाओ|दिखा|दीजिए|चाहिए|मुझे|डाउनलोड|करो|कर)(?=\s|$)/gi;

let brandList=null;
function brands(){
  if(!brandList){
    const found=new Map();
    allData.forEach(r=>{const g=clean(getField(r,'GROUP')).replace(/\s*-\s*OK$/i,'');if(g&&!found.has(norm(g)))found.set(norm(g),g)});
    brandList=[...found.values()];
  }
  return brandList;
}
const HI={'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','े':'e','ै':'e','ो':'o','ौ':'o','ॉ':'o',
  'क':'k','ख':'kh','ग':'g','घ':'gh','च':'ch','छ':'chh','ज':'j','झ':'jh','ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'f','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h','ं':'n','ँ':'n'};
const latin=v=>String(v).replace(/[\u0900-\u097F]/g,ch=>HI[ch]||'');
// "AAYUB", "ayyub", "अय्यूब" all become AYUB
const sound=v=>latin(v).toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/OO/g,'U').replace(/EE/g,'I').replace(/PH/g,'F').replace(/(.)\1+/g,'$1');
function findBrand(text){
  const padded=' '+String(text).toUpperCase().replace(/[^A-Z0-9]+/g,' ')+' ';
  let best='';
  for(const b of brands()){
    const spaced=' '+b.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()+' ';
    if((padded.includes(spaced)||(norm(b).length>4&&norm(text).includes(norm(b))))&&b.length>best.length)best=b;
  }
  if(best)return best;
  const words=String(text).split(/[\s,.]+/).map(sound).filter(w=>w.length>2);
  const pairs=words.concat(words.slice(1).map((w,i)=>words[i]+w));
  return brands().find(b=>{const t=sound(b);return t.length>2&&pairs.includes(t)})||'';
}
function indexTags(){return [...($('#indexPriceBookFilter')?.options||[])].map(o=>o.value).filter(Boolean)}
function findIndexTag(text){
  const t=norm(String(text).replace(/यूनिट/g,'unit').replace(/थ्री|तीन/g,'3').replace(/मेन|मैन/g,'main').replace(/नासिक/g,'nasik').replace(/ट्रैक्टर/g,'tractor').replace(/कार/g,'car').replace(/unit\s*three/i,'unit3'));
  return indexTags().filter(tag=>t.includes(norm(tag))).sort((a,b)=>b.length-a.length)[0]||'';
}

// Rules that need no AI. Returns null when the words are an ordinary product search.
function parse(spoken){
  const raw=String(spoken||'').trim();
  const code=window.RAJ_V300_VOICE?window.RAJ_V300_VOICE.asPartNumber(raw):raw;
  const both=raw+' '+code;
  const brand=findBrand(code)||findBrand(raw)||(window.RAJ_SMART?window.RAJ_SMART.understand(raw).brand:'');
  if(WORDS.catalog.test(both))return {action:'catalog',brand};
  if(WORDS.index.test(both))return {action:WORDS.price.test(both)?'indexbook':'index',index:findIndexTag(raw)||findIndexTag(code)};
  if(WORDS.price.test(both)){
    const tag=findIndexTag(raw);
    return !brand&&tag?{action:'indexbook',index:tag}:{action:'pricelist',brand};
  }
  if(WORDS.image.test(both)){
    const bare=raw.replace(new RegExp(WORDS.image.source,'gi'),' ').replace(FILLER,' ').replace(/\s+/g,' ').trim();
    const q=window.RAJ_V300_VOICE?window.RAJ_V300_VOICE.asPartNumber(bare):bare;
    return {action:'image',query:(q||bare).toUpperCase()};
  }
  return null;
}

function panel(title,note,blob,name){
  let box=$('#v340Box');
  if(!box){box=document.createElement('div');box.id='v340Box';box.className='v340-box';document.body.appendChild(box)}
  box.innerHTML='<button type="button" class="v340-x" aria-label="Band karein">×</button><b></b><span></span><div></div>';
  box.querySelector('b').textContent=title;box.querySelector('span').textContent=note;
  box.querySelector('.v340-x').onclick=()=>box.remove();
  if(blob){
    const url=URL.createObjectURL(blob),row=box.querySelector('div');
    row.innerHTML='<a target="_blank" rel="noopener">📄 PDF Kholein</a><a>⬇ Download</a>';
    const [open,save]=row.querySelectorAll('a');
    open.href=save.href=url;save.download=name;
    save.click();
  }
}
async function makePricePdf(rows,label,onlyIndex){
  const previous=V102_PDF_CONTEXT;
  V102_PDF_CONTEXT={rows,forceAllGroupsIndex:!!label.isIndex,indexLabel:label.text,docTitle:label.text+' Price Book',fileName:label.file,onlyIndex:!!onlyIndex};
  try{await new Promise(r=>setTimeout(r,30));return await createCompletePriceListPdfBlob()}
  finally{V102_PDF_CONTEXT=previous}
}
const brandRows=b=>allData.filter(r=>norm(clean(getField(r,'GROUP')).replace(/\s*-\s*OK$/i,''))===norm(b));

async function run(cmd){
  const wantsBrand=cmd.action==='catalog'||cmd.action==='pricelist';
  let brand=wantsBrand?(brands().find(b=>norm(b)===norm(cmd.brand))||''):'';
  if(wantsBrand&&!brand){
    const chosen=v103MultiValues('groupFilter');
    if(chosen.length===1)brand=brands().find(b=>norm(b)===norm(chosen[0]))||'';
    else if(cmd.action==='pricelist'){window.RAJ_REPLY?.say('प्राइस लिस्ट बना रहा हूँ।');downloadSelectedPriceList();return}
  }
  if(wantsBrand&&!brand){window.RAJ_REPLY?.say('किस ब्रांड का चाहिए? ब्रांड का नाम भी बोलिए।');panel('Kaunsa brand?','Brand ka naam bhi boliye, jaise "RKI ka catalog".');return}
  try{
    if(brand){
      // show the chosen brand on screen too
      USER_FILTER_SCOPE_ACTIVE=true;RAJ_V103_CLEAR_MULTI_FILTERS();RAJ_V103_SET_MULTI_SELECTIONS('groupFilter',[brand]);
      $('#groupFilter').value='';$('#universalSearchInput').value='';applyFilters(true);
    }
    if(cmd.action==='catalog'){
      panel(brand+' catalog ban raha hai…','Thoda rukiye');
      window.RAJ_REPLY?.say(brand+' का कैटलॉग बना रहा हूँ, थोड़ा रुकिए।');
      const out=await window.RAJ_V300_CATALOGUE(brand);
      panel(brand+' Catalogue taiyar',out.rows.length+' products',out.blob,brand+' CATALOGUE.pdf');
      window.RAJ_REPLY?.say(brand+' का कैटलॉग तैयार है।');
    }else if(cmd.action==='pricelist'){
      panel(brand+' price list ban rahi hai…','Thoda rukiye');
      window.RAJ_REPLY?.say(brand+' की प्राइस लिस्ट बना रहा हूँ, थोड़ा रुकिए।');
      const rows=brandRows(brand),name=brand+' PRICE LIST.pdf';
      const blob=await makePricePdf(rows,{text:brand,file:name});
      panel(brand+' Price List taiyar',rows.length+' products',blob,name);
      window.RAJ_REPLY?.say(brand+' की प्राइस लिस्ट तैयार है।');
    }else if(cmd.action==='index'||cmd.action==='indexbook'){
      const tag=indexTags().find(t=>norm(t)===norm(cmd.index))||'MAIN';
      const only=cmd.action==='index',name=tag+(only?' INDEX ONLY.pdf':' PRICE BOOK.pdf');
      panel(tag+(only?' index':' price book')+' ban raha hai…','Bade PDF me thoda time lagta hai');
      window.RAJ_REPLY?.say(tag+(only?' इंडेक्स':' प्राइस बुक')+' बना रहा हूँ, थोड़ा रुकिए।');
      const blob=await makePricePdf(v102IndexRows(tag),{text:tag,file:name,isIndex:true},only);
      panel(tag+(only?' Index':' Price Book')+' taiyar','',blob,name);
      window.RAJ_REPLY?.say(tag+(only?' इंडेक्स':' प्राइस बुक')+' तैयार है।');
    }else if(cmd.action==='image'){
      const wanted=norm(cmd.query);
      let row=wanted&&allData.find(r=>norm(getField(r,'CODE','PART NUMBER','PART NO'))===wanted);
      const input=$('#universalSearchInput');input.value=cmd.query||'';runUniversalSearch(cmd.query||'');
      if(!row){await new Promise(r=>setTimeout(r,700));row=filtered[0]}
      if(!wanted||!row){window.RAJ_REPLY?.say('प्रोडक्ट नहीं मिला। पार्ट नंबर साफ़ बोलिए।');panel('Product nahi mila','Part number saaf boliye, jaise "AA7015 ki photo".');return}
      openProductImage(row);
      if(window.RAJ_REPLY)window.RAJ_REPLY.say('ये रही फ़ोटो। '+window.RAJ_REPLY.describe(row));
    }else{
      const input=$('#universalSearchInput');input.value=cmd.query;runUniversalSearch(cmd.query);window.RAJ_REPLY?.results();
    }
  }catch(e){console.warn('Assistant:',e);window.RAJ_REPLY?.say('नहीं हो पाया, दोबारा कोशिश करें।');panel('Nahi ho paya','Dobara try karein.')}
}

/* ---------------- Gemini ---------------- */
function instructions(){
  return 'You turn a spoken or typed request from an Indian auto-parts shop customer (Hindi, Gujarati, Hinglish or English) into JSON for a price book website. '+
  'Reply with JSON only: {"heard":string,"action":"search"|"catalog"|"pricelist"|"index"|"indexbook"|"image","brand":string,"index":string,"query":string}. '+
  'catalog = picture catalogue PDF of one brand. pricelist = price list PDF of one brand. index = index-only PDF. indexbook = full price book of one index. image = show the photo of a product. search = anything else. '+
  'query is for search and image: the part number with no spaces (letters and digits spoken one by one belong together) or short English search words such as vehicle, model and part name; leave out words like rate, price, batao, dikhao. '+
  'brand must be exactly one of: '+brands().join(', ')+'. index must be exactly one of: '+indexTags().join(', ')+'.';
}
const PROXY=()=>String(window.RAJ_AI_PROXY_URL||'').trim();
const aiOn=()=>!!(PROXY()||getKey());
// Gemini is sometimes busy (503): try a second model before giving up.
const MODELS=['gemini-flash-latest','gemini-flash-lite-latest'];
async function askGemini(part){
  const body={systemInstruction:{parts:[{text:instructions()}]},contents:[{role:'user',parts:[part]}],generationConfig:{responseMimeType:'application/json',temperature:0}};
  let failure;
  for(const model of MODELS){
    try{
      const response=PROXY()
        ?await fetch(PROXY(),{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({model,body})})
        :await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':getKey()},body:JSON.stringify(body)});
      const data=await response.json();
      if(!response.ok||data.error)throw new Error('Gemini '+(data.error?.code||response.status));
      return JSON.parse(data.candidates[0].content.parts.map(p=>p.text||'').join(''));
    }catch(e){failure=e}
  }
  throw failure;
}
function apply(cmd){
  if(cmd.action==='search'){
    const q=String(cmd.query||cmd.heard||'');
    if(window.RAJ_SMART&&window.RAJ_SMART.run([cmd.brand,q].filter(Boolean).join(' ')))return;
    $('#universalSearchInput').value=q;runUniversalSearch(q);window.RAJ_REPLY?.results();return}
  run(cmd);
}
// Only used when the plain search finds nothing; if Gemini is unavailable the plain result stays.
function askAboutNothingFound(text){
  if(!aiOn())return;
  setTimeout(async()=>{
    if(filtered.length)return;
    status('AI samajh raha hai…');
    try{apply(await askGemini({text}))}catch(e){console.warn(e);status('Kuch nahi mila. Part number ya naam dobara boliye.')}
  },900);
}

/* ---------------- wiring ---------------- */
function settings(){
  let box=$('#v340Key');
  if(box){box.remove();return}
  box=document.createElement('div');box.id='v340Key';box.className='v340-box';
  box.innerHTML='<button type="button" class="v340-x" aria-label="Band karein">×</button><b>AI voice (Gemini)</b><span>Apni Gemini API key yahan daaliye. Ye sirf isi phone/computer me save hoti hai. AI chalu hone par aapki awaaz Google ko bheji jati hai.</span><input type="password" autocomplete="off" placeholder="Gemini API key"><div><button type="button" data-k="save">Save</button><button type="button" data-k="off">AI band karein</button></div>';
  document.body.appendChild(box);
  box.onclick=e=>{
    if(e.target.classList.contains('v340-x'))box.remove();
    const k=e.target.dataset.k;if(!k)return;
    const value=box.querySelector('input').value.trim();
    if(k==='save'&&!value)return;
    try{if(k==='save')localStorage.setItem(KEY,value);else localStorage.removeItem(KEY)}catch(err){}
    box.remove();mark();status(k==='save'?'AI voice chalu. Mic dabakar boliye.':'AI voice band. Normal voice search chalu hai.');
  };
}
function mark(){$('#v340AiBtn')?.classList.toggle('on',!!getKey())}
function bind(){
  const mic=$('#voiceSearchBtn'),input=$('#universalSearchInput');
  if(!mic||!input)return;
  const ai=document.createElement('button');ai.type='button';ai.id='v340AiBtn';ai.className='v340-ai';ai.textContent='🤖 AI voice setting';ai.title='Gemini AI voice settings';
  ai.onclick=e=>{e.preventDefault();settings()};$('#voiceStatus').insertAdjacentElement('afterend',ai);mark();
  if(/[?&]ai=1/.test(location.search))document.documentElement.classList.add('v340-owner');
  input.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||!input.value.trim())return;
    const text=input.value.trim(),cmd=parse(text);
    if(cmd){e.preventDefault();run(cmd)}
    else if(window.RAJ_SMART&&window.RAJ_SMART.run(text))e.preventDefault();
    else askAboutNothingFound(text);
  });
}
function handle(heard){
  const list=(Array.isArray(heard)?heard:[heard]).filter(Boolean);
  // any of the microphone's guesses may hold the command
  const cmds=list.map(parse).filter(Boolean);
  const cmd=cmds.find(x=>x.brand||x.index||x.query)||cmds[0];
  if(cmd){run(cmd);return true}
  if(window.RAJ_SMART&&list.some(t=>window.RAJ_SMART.run(t)))return true;
  askAboutNothingFound(list[0]||'');
  return false;
}
window.RAJ_ASSIST={parse,run,handle};
if(document.readyState==='complete')setTimeout(bind,0);else window.addEventListener('load',()=>setTimeout(bind,0),{once:true});
})();
