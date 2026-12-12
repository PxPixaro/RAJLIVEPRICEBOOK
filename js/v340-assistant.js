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
function findBrand(text){
  const padded=' '+String(text).toUpperCase().replace(/[^A-Z0-9]+/g,' ')+' ';
  let best='';
  for(const b of brands()){
    const spaced=' '+b.toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()+' ';
    if((padded.includes(spaced)||(norm(b).length>4&&norm(text).includes(norm(b))))&&b.length>best.length)best=b;
  }
  return best;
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
  const brand=findBrand(code)||findBrand(raw);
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
  const brand=wantsBrand?(brands().find(b=>norm(b)===norm(cmd.brand))||''):'';
  if(wantsBrand&&!brand){panel('Kaunsa brand?','Brand ka naam bhi boliye, jaise "RKI ka catalog".');return}
  try{
    if(cmd.action==='catalog'){
      panel(brand+' catalog ban raha hai…','Thoda rukiye');
      const out=await window.RAJ_V300_CATALOGUE(brand);
      panel(brand+' Catalogue taiyar',out.rows.length+' products',out.blob,brand+' CATALOGUE.pdf');
    }else if(cmd.action==='pricelist'){
      panel(brand+' price list ban rahi hai…','Thoda rukiye');
      const rows=brandRows(brand),name=brand+' PRICE LIST.pdf';
      const blob=await makePricePdf(rows,{text:brand,file:name});
      panel(brand+' Price List taiyar',rows.length+' products',blob,name);
    }else if(cmd.action==='index'||cmd.action==='indexbook'){
      const tag=indexTags().find(t=>norm(t)===norm(cmd.index))||'MAIN';
      const only=cmd.action==='index',name=tag+(only?' INDEX ONLY.pdf':' PRICE BOOK.pdf');
      panel(tag+(only?' index':' price book')+' ban raha hai…','Bade PDF me thoda time lagta hai');
      const blob=await makePricePdf(v102IndexRows(tag),{text:tag,file:name,isIndex:true},only);
      panel(tag+(only?' Index':' Price Book')+' taiyar','',blob,name);
    }else if(cmd.action==='image'){
      const wanted=norm(cmd.query);
      let row=wanted&&allData.find(r=>norm(getField(r,'CODE','PART NUMBER','PART NO'))===wanted);
      const input=$('#universalSearchInput');input.value=cmd.query||'';runUniversalSearch(cmd.query||'');
      if(!row){await new Promise(r=>setTimeout(r,700));row=filtered[0]}
      if(!wanted||!row){panel('Product nahi mila','Part number saaf boliye, jaise "AA7015 ki photo".');return}
      openProductImage(row);
    }else{
      const input=$('#universalSearchInput');input.value=cmd.query;runUniversalSearch(cmd.query);
    }
  }catch(e){console.warn('Assistant:',e);panel('Nahi ho paya','Dobara try karein.')}
}

/* ---------------- Gemini ---------------- */
function instructions(){
  return 'You turn a spoken or typed request from an Indian auto-parts shop customer (Hindi, Gujarati, Hinglish or English) into JSON for a price book website. '+
  'Reply with JSON only: {"heard":string,"action":"search"|"catalog"|"pricelist"|"index"|"indexbook"|"image","brand":string,"index":string,"query":string}. '+
  'catalog = picture catalogue PDF of one brand. pricelist = price list PDF of one brand. index = index-only PDF. indexbook = full price book of one index. image = show the photo of a product. search = anything else. '+
  'query is for search and image: the part number with no spaces (letters and digits spoken one by one belong together) or short English search words such as vehicle, model and part name; leave out words like rate, price, batao, dikhao. '+
  'brand must be exactly one of: '+brands().join(', ')+'. index must be exactly one of: '+indexTags().join(', ')+'.';
}
async function askGemini(part){
  const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+MODEL+':generateContent',{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':getKey()},
    body:JSON.stringify({systemInstruction:{parts:[{text:instructions()}]},contents:[{role:'user',parts:[part]}],generationConfig:{responseMimeType:'application/json',temperature:0}})
  });
  if(!response.ok)throw new Error('Gemini '+response.status);
  const data=await response.json();
  return JSON.parse(data.candidates[0].content.parts.map(p=>p.text||'').join(''));
}
function apply(cmd){
  status('Aapne bola: "'+(cmd.heard||cmd.query||'')+'"');
  if(cmd.action==='search'){const q=String(cmd.query||cmd.heard||'');$('#universalSearchInput').value=q;runUniversalSearch(q);return}
  run(cmd);
}
// 16 kHz mono WAV: every phone records a different format, Gemini reads this one.
async function toWav(blob){
  const Ctx=window.AudioContext||window.webkitAudioContext,ctx=new Ctx();
  const audio=await ctx.decodeAudioData(await blob.arrayBuffer());ctx.close();
  const rate=16000,offline=new OfflineAudioContext(1,Math.ceil(audio.duration*rate),rate),src=offline.createBufferSource();
  src.buffer=audio;src.connect(offline.destination);src.start();
  const pcm=(await offline.startRendering()).getChannelData(0),view=new DataView(new ArrayBuffer(44+pcm.length*2));
  const text=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))};
  text(0,'RIFF');view.setUint32(4,36+pcm.length*2,true);text(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,pcm.length*2,true);
  pcm.forEach((v,i)=>view.setInt16(44+i*2,Math.max(-1,Math.min(1,v))*32767,true));
  let bin='';new Uint8Array(view.buffer).forEach(b=>bin+=String.fromCharCode(b));
  return btoa(bin);
}
let recorder=null;
async function recordForGemini(button){
  if(recorder){recorder.stop();return}
  let stream;
  try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){status('Mic ki permission dijiye.');return}
  const chunks=[],rec=new MediaRecorder(stream);recorder=rec;
  const timer=setTimeout(()=>rec.state==='recording'&&rec.stop(),8000);
  rec.ondataavailable=e=>chunks.push(e.data);
  rec.onstop=async()=>{
    clearTimeout(timer);recorder=null;button.classList.remove('listening');stream.getTracks().forEach(t=>t.stop());
    status('AI samajh raha hai…');
    try{apply(await askGemini({inlineData:{mimeType:'audio/wav',data:await toWav(new Blob(chunks,{type:rec.mimeType}))}}))}
    catch(e){console.warn(e);status('AI se jawab nahi mila ('+e.message+'). Key aur internet check karein.')}
  };
  button.classList.add('listening');status('Boliye… khatam hone par mic dobara dabaiye');
  rec.start();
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
  const normal=mic.onclick;
  mic.onclick=e=>{e.preventDefault();if(getKey()&&window.MediaRecorder&&navigator.mediaDevices)recordForGemini(mic);else normal&&normal.call(mic,e)};
  input.addEventListener('keydown',async e=>{
    if(e.key!=='Enter'||!input.value.trim())return;
    const text=input.value.trim(),cmd=parse(text);
    if(cmd){e.preventDefault();run(cmd);return}
    if(getKey()&&text.split(/\s+/).length>2){status('AI samajh raha hai…');try{apply(await askGemini({text}))}catch(err){status('AI se jawab nahi mila.')}}
  });
}
window.RAJ_ASSIST={parse,run,handle:heard=>{const cmd=parse(heard);if(!cmd)return false;run(cmd);return true}};
if(document.readyState==='complete')setTimeout(bind,0);else window.addEventListener('load',()=>setTimeout(bind,0),{once:true});
})();
