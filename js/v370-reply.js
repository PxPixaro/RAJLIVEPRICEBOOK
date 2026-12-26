/* V370: a question asked by voice is answered by voice (the device's own speech, no key needed).
   Typed searches stay silent. The customer can switch the spoken reply off. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const synth=window.speechSynthesis;
const KEY='raj_voice_reply';
const on=()=>{try{return localStorage.getItem(KEY)!=='off'}catch(e){return true}};
let armed=false;

function hindiVoice(){
  const list=(synth.getVoices()||[]).filter(v=>/^hi([-_]|$)/i.test(v.lang));
  return list.find(v=>/swara|kalpana|lekha|google|female/i.test(v.name))||list[0]||null;
}
function say(text){
  if(!armed||!synth||!on())return;
  synth.cancel();
  const u=new SpeechSynthesisUtterance(String(text));
  const voice=hindiVoice();
  if(voice)u.voice=voice;
  u.lang=voice?voice.lang:'hi-IN';u.rate=.95;
  synth.speak(u);
}
// Called from the mic button: stops any reply so the mic does not hear it,
// and unlocks speech on phones, which allow it only after a tap.
function listening(){
  armed=true;
  if(synth&&on()){synth.cancel();const u=new SpeechSynthesisUtterance(' ');u.volume=0;synth.speak(u)}
}

const field=(row,...names)=>clean(getField(row,...names));
const code=row=>field(row,'CODE','PART NUMBER','PART NO');
// part numbers are read one character at a time
const spell=v=>String(v).toUpperCase().replace(/[^A-Z0-9]/g,'').split('').join(' ');
function money(value){
  const n=Number(String(value).replace(/[₹,\s]/g,''));
  return value&&Number.isFinite(n)&&n>0?Math.round(n*100)/100:0;
}
function describe(row){
  const rate=money(field(row,'RATE')),mrp=money(field(row,'MRP'));
  const price=[rate?'रेट '+rate+' रुपये':'',mrp?'एम आर पी '+mrp+' रुपये':''].filter(Boolean).join(', ');
  return [field(row,'GROUP').replace(/\s*-\s*OK$/i,''),field(row,'PRODUCT NAME').replace(/[*#_]+/g,' '),'पार्ट नंबर '+spell(code(row)),price||'रेट उपलब्ध नहीं है'].filter(Boolean).join(', ')+'।';
}
// Reads out what is on screen after a voice search.
function results(){
  if(!armed)return;
  const rows=filtered,typed=String($('#universalSearchInput')?.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!rows.length){say('कुछ नहीं मिला। पार्ट नंबर या प्रोडक्ट का नाम दोबारा बोलिए।');return}
  const exact=typed?rows.filter(r=>code(r).toUpperCase().replace(/[^A-Z0-9]/g,'')===typed):[];
  const count=rows.length.toLocaleString('en-IN')+' प्रोडक्ट मिले।';
  if(exact.length)say(exact.slice(0,3).map(describe).join(' '));
  else if(rows.length<=3)say((rows.length>1?count+' ':'')+rows.map(describe).join(' '));
  else say(count+' पहला है: '+describe(rows[0])+' बाकी स्क्रीन पर देखिए।');
}
function button(){
  if(!synth||$('#v370Reply')||!$('#voiceStatus'))return;
  const b=document.createElement('button');b.type='button';b.id='v370Reply';b.className='v300-lang';
  const show=()=>{b.textContent=on()?'🔊 बोलकर जवाब: चालू':'🔇 बोलकर जवाब: बंद'};
  b.onclick=e=>{e.preventDefault();try{localStorage.setItem(KEY,on()?'off':'on')}catch(err){}if(!on())synth.cancel();show()};
  show();$('#voiceStatus').insertAdjacentElement('afterend',b);
}
function bind(){
  button();synth?.getVoices();
  // typing means the person is no longer talking
  $('#universalSearchInput')?.addEventListener('input',e=>{if(e.isTrusted){armed=false;synth?.cancel()}});
}
if(document.readyState==='complete')bind();else window.addEventListener('load',bind,{once:true});
window.RAJ_REPLY={say,results,listening,describe};
})();
