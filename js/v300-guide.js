/* V300 auto guide: highlights one thing at a time, explains it in Hindi (voice + text).
   The same steps are used for the help video and the PDF guide. Customer features only. */
(function(){
'use strict';
/* GUIDE-STEPS-START */
const STEPS=[
 {id:'01',target:'.app-header .v200-hero',title:'स्वागत है',text:'राज एजेंसीज़ लाइव प्राइस बुक में आपका स्वागत है। यहाँ आप सभी ब्रांड के पार्ट्स, उनका रेट, एम आर पी, फोटो और कैटलॉग देख सकते हैं। आइए, एक एक करके सीखते हैं।'},
 {id:'02',target:'.filter-panel .v47-filter-actions',title:'How to use और Reset all',text:'यह गाइड आप कभी भी How to use बटन से देख सकते हैं। नई खोज शुरू करने से पहले Reset all बटन दबाएँ, ताकि पुराने सभी फ़िल्टर हट जाएँ।'},
 {id:'03',target:'.v200-notes',title:'ज़रूरी सूचना',text:'ध्यान रखें, रेट और एम आर पी बदल सकती है। ऑर्डर देने से पहले रेट ज़रूर कन्फर्म करें।'},
 {id:'04',target:'#groupFilter',closest:'label',title:'Brand चुनें',text:'सबसे पहले Group या Brand के बॉक्स पर क्लिक करके अपना ब्रांड चुनें। आप एक से ज़्यादा ब्रांड भी चुन सकते हैं।'},
 {id:'05',target:'.filters-grid',title:'बाकी Filters',text:'फिर ज़रूरत के हिसाब से सब ग्रुप, सेगमेंट, गाड़ी, मॉडल और कैटेगरी चुनें। नीचे की लिस्ट अपने आप छोटी होती जाएगी।'},
 {id:'06',target:'#catalogDownloadBtn',title:'Download Catalog',text:'Download Catalog बटन से चुने हुए ब्रांड का फोटो वाला कैटलॉग पी डी एफ में डाउनलोड होता है। इसके लिए एक समय में एक ही ब्रांड चुनें।'},
 {id:'07',target:'#priceListDownloadBtn',title:'Download Pricelist',text:'Download Pricelist बटन से आपके चुने हुए फ़िल्टर की पूरी प्राइस लिस्ट पी डी एफ में डाउनलोड होती है।'},
 {id:'08',target:'#priceListShareBtn',title:'WhatsApp Share',text:'WhatsApp Share बटन दबाने पर प्राइस लिस्ट और कैटलॉग एक ही पी डी एफ में तैयार होते हैं। फिर WhatsApp पर भेजें बटन दबाकर जिसे चाहें उसे भेजें, या पी डी एफ डाउनलोड करें।'},
 {id:'09',target:'.v102-index-download',title:'Index wise download',text:'यहाँ Price Book Index चुनकर, उस इंडेक्स की सूची पी डी एफ में डाउनलोड कर सकते हैं।'},
 {id:'10',target:'.results-card .results-toolbar',title:'चुना हुआ Price Book',text:'यहाँ चुने हुए ब्रांड का नाम, कंपनी की लिस्ट डेट और कुल प्रोडक्ट की संख्या दिखाई देती है।'},
 {id:'11',target:'#priceTable tbody tr.v115-product-row',title:'Product की जानकारी',text:'नीचे हर प्रोडक्ट का पार्ट कोड, नाम, यूनिट, जी एस टी, रेट, एम आर पी और बाकी जानकारी दिखाई देती है।'},
 {id:'12',target:'#priceTable .v200-thumb.has-img, #priceTable .v200-thumb',title:'Product की फोटो',text:'जहाँ फोटो उपलब्ध है, वहाँ फोटो पर क्लिक करें। फोटो बड़ी होकर खुल जाएगी।'},
 {id:'13',target:'.pagination',title:'अगला पेज',text:'ज़्यादा प्रोडक्ट होने पर यहाँ से अगला या पिछला पेज देखें, और एक पेज पर कितने प्रोडक्ट दिखें, यह भी चुनें।'},
 {id:'14',target:'#universalSearchInput',closest:'.v47-universal-search',demo:'KX 525',title:'Universal Search',text:'Universal Search में पार्ट नंबर, गाड़ी, मॉडल या ब्रांड लिखें। यह पूरे डेटा में खोजता है, चाहे ऊपर कोई भी फ़िल्टर लगा हो। जैसे के एक्स पाँच दो पाँच।'},
 {id:'15',target:'#voiceSearchBtn',demo:'KX 525',title:'बोलकर खोजें',text:'लिखने की जगह माइक बटन दबाकर पार्ट नंबर एक एक अक्षर और अंक साफ़ बोलें। अगर गलत सुनाई दे, तो नीचे दिए गए सुझावों में से सही नंबर चुनें।'},
 {id:'16',target:'a.whatsapp-enquiry',title:'WhatsApp पर पूछें',text:'कोई भी सवाल या ऑर्डर के लिए WhatsApp बटन दबाएँ, या सात शून्य चार छह पाँच, तीन तीन तीन तीन शून्य पर संपर्क करें। धन्यवाद।'}
];
/* GUIDE-STEPS-END */
const AUDIO_DIR='docs/guide-audio/';
const $=s=>document.querySelector(s);
const wait=ms=>new Promise(done=>setTimeout(done,ms));
let box,card,audio,index=-1,auto=true,sound=true,timer=0,token=0,demoOn=false;

function element(step){
  const list=step.target.split(',').map(s=>s.trim());
  let found=null;
  for(const selector of list){found=Array.from(document.querySelectorAll(selector)).find(e=>(step.closest?e.closest(step.closest):e)?.getClientRects().length);if(found)break}
  return found&&step.closest?found.closest(step.closest):found;
}
function demo(value){
  const input=$('#universalSearchInput');
  if(!input)return false;
  if(value){
    if(!demoOn&&input.value.trim())return false;
    if(!demoOn||input.value!==value){demoOn=true;window.runUniversalSearch?.(value);return true}
  }else if(demoOn){
    demoOn=false;input.value='';window.runUniversalSearch?.('');return true;
  }
  return false;
}
function build(){
  if(box)return;
  box=document.createElement('div');box.className='v300-tour-box';box.innerHTML='<span></span>';
  card=document.createElement('div');card.className='v300-tour-card';card.setAttribute('role','dialog');card.setAttribute('aria-label','Auto guide');
  const shield=document.createElement('div');shield.className='v300-tour-shield';
  card.innerHTML='<button type="button" data-act="close" class="x" aria-label="Guide band karein">×</button><small></small><h3></h3><p></p><div class="bar"><i></i></div>'+
    '<div class="btns"><button type="button" data-act="back">← पीछे</button><button type="button" data-act="auto"></button><button type="button" data-act="sound"></button><button type="button" data-act="next" class="main"></button></div>';
  document.body.append(shield,box,card);
  box.shield=shield;
  card.addEventListener('click',e=>{
    const act=e.target.closest('button')?.dataset.act;
    if(act==='close')stop();
    else if(act==='back')go(index-1);
    else if(act==='next')index>=STEPS.length-1?stop():go(index+1);
    else if(act==='auto'){auto=!auto;labels();if(auto)play();else{clearTimeout(timer);audio?.pause()}}
    else if(act==='sound'){sound=!sound;labels();play()}
  });
}
function labels(){
  card.querySelector('[data-act="auto"]').textContent=auto?'⏸ रोकें':'▶ Auto';
  card.querySelector('[data-act="sound"]').textContent=sound?'🔊':'🔇';
  card.querySelector('[data-act="next"]').textContent=index>=STEPS.length-1?'पूरा हुआ ✓':'आगे →';
  card.querySelector('[data-act="back"]').disabled=index<=0;
}
function place(){
  if(index<0)return;
  const target=element(STEPS[index]);
  const phone=innerWidth<=760;
  if(!target){box.style.cssText='left:50%;top:50%;width:0;height:0';card.style.cssText='left:12px;right:12px;top:30%;margin:auto';return}
  const r=target.getBoundingClientRect(),pad=6;
  const left=Math.max(4,r.left-pad),top=Math.max(4,r.top-pad);
  const width=Math.min(innerWidth-8-left,r.width+pad*2),height=Math.max(24,Math.min(innerHeight-8-top,r.bottom+pad-top));
  box.style.cssText='left:'+left+'px;top:'+top+'px;width:'+width+'px;height:'+height+'px';
  const w=phone?innerWidth-16:Math.min(430,innerWidth-24);
  card.style.cssText='width:'+w+'px';
  const h=card.offsetHeight,below=innerHeight-(top+height),above=top;
  let x=phone?8:Math.max(12,Math.min(innerWidth-w-12,left+width/2-w/2)),y;
  if(below>=h+16)y=top+height+12;
  else if(above>=h+16)y=top-h-12;
  else{y=innerHeight-h-10;if(!phone)x=left+width/2>innerWidth/2?12:innerWidth-w-12}
  card.style.left=x+'px';card.style.top=y+'px';
}
function scrollToTarget(){
  const target=element(STEPS[index]);if(!target||getComputedStyle(target).position==='fixed')return;
  const r=target.getBoundingClientRect(),room=innerHeight-r.height;
  const offset=room>360?Math.min(room/2,innerHeight*.3):12;
  window.scrollTo({top:Math.max(0,scrollY+r.top-offset),behavior:'instant'});
}
function play(){
  clearTimeout(timer);
  if(!audio){audio=new Audio();audio.preload='auto'}
  audio.onended=null;audio.pause();
  const mine=token,next=()=>{if(auto&&mine===token&&index<STEPS.length-1)timer=setTimeout(()=>go(index+1),700)};
  const silent=()=>{if(auto)timer=setTimeout(()=>{if(mine===token&&index<STEPS.length-1)go(index+1)},Math.max(4500,STEPS[index].text.length*70))};
  if(!sound)return silent();
  audio.src=AUDIO_DIR+STEPS[index].id+'.mp3';
  audio.onended=next;
  audio.play().catch(e=>{if(e.name!=='AbortError'&&mine===token)silent()});
}
async function go(i){
  if(i<0||i>=STEPS.length)return;
  const mine=++token;index=i;clearTimeout(timer);audio?.pause();
  const step=STEPS[i];
  const changed=demo(step.demo||'');
  if(changed)await wait(700);
  if(mine!==token)return;
  card.querySelector('small').textContent='Step '+(i+1)+' / '+STEPS.length;
  card.querySelector('h3').textContent=step.title;
  card.querySelector('p').textContent=step.text;
  card.querySelector('.bar i').style.width=((i+1)/STEPS.length*100)+'%';
  box.firstChild.textContent=i+1;
  labels();scrollToTarget();place();
  await wait(160);
  if(mine!==token)return;
  scrollToTarget();place();play();
}
function start(options){
  build();
  const o=options||{};
  auto=o.auto!==false;sound=o.sound!==false;
  document.body.classList.add('v300-touring');
  box.hidden=card.hidden=box.shield.hidden=false;
  // Unlock audio inside the click so later steps may play on phones.
  if(sound&&!audio){audio=new Audio(AUDIO_DIR+'01.mp3');audio.play().catch(()=>{})}
  return go(o.from||0);
}
function stop(){
  token++;index=-1;clearTimeout(timer);audio?.pause();
  demo('');
  document.body.classList.remove('v300-touring');
  if(box)box.hidden=card.hidden=box.shield.hidden=true;
}
addEventListener('resize',()=>place());
addEventListener('scroll',()=>place(),{passive:true});
addEventListener('keydown',e=>{
  if(index<0)return;
  if(e.key==='Escape')stop();else if(e.key==='ArrowRight')go(index+1);else if(e.key==='ArrowLeft')go(index-1);
});
window.RAJ_V300_GUIDE={start,go,stop,steps:STEPS};
})();
