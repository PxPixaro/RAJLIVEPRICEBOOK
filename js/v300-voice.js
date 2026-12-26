/* V300 voice search: understands spoken part numbers ("K X five two five", "के एक्स 525", "KX 525"). */
(function(){
'use strict';
const $=s=>document.querySelector(s);

const LETTERS={ay:'a',ey:'a',bee:'b',be:'b',see:'c',sea:'c',si:'c',dee:'d',di:'d',ee:'e',ef:'f',eff:'f',gee:'g',ji:'g',jee:'g',aitch:'h',ech:'h',eye:'i',jay:'j',jey:'j',kay:'k',key:'k',ke:'k',el:'l',ell:'l',em:'m',am:'m',en:'n',oh:'o',pee:'p',pi:'p',cue:'q',queue:'q',are:'r',aar:'r',ar:'r',es:'s',ess:'s',tee:'t',ti:'t',you:'u',yu:'u',vee:'v',vi:'v',dablu:'w',ex:'x',eks:'x',axe:'x',why:'y',vai:'y',zed:'z',zee:'z',jed:'z',
  'ए':'a','बी':'b','सी':'c','डी':'d','ई':'e','एफ':'f','जी':'g','एच':'h','आई':'i','जे':'j','के':'k','एल':'l','एम':'m','एन':'n','ओ':'o','पी':'p','क्यू':'q','आर':'r','एस':'s','टी':'t','यू':'u','वी':'v','डब्ल्यू':'w','एक्स':'x','वाई':'y','जेड':'z','ज़ेड':'z'};
const ONES={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,shunya:0,ek:1,teen:3,tin:3,char:4,chaar:4,paanch:5,panch:5,chhe:6,chah:6,saat:7,aath:8,aanth:8,nau:9,
  'ज़ीरो':0,'जीरो':0,'शून्य':0,'एक':1,'दो':2,'तीन':3,'चार':4,'पांच':5,'पाँच':5,'छह':6,'छः':6,'सात':7,'आठ':8,'नौ':9,'वन':1,'टू':2,'थ्री':3,'फोर':4,'फाइव':5,'सिक्स':6,'सेवन':7,'एट':8,'नाइन':9};
const TEENS={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const TENS={twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const NOISE=new Set(['dash','hyphen','minus','space','slash','डैश','स्पेस']);

// Turns number words into digits, the way people read part numbers aloud.
function digitsFromWords(words){
  const out=[];
  for(let i=0;i<words.length;i++){
    const w=words[i],next=words[i+1];
    if((w==='double'||w==='डबल'||w==='triple'||w==='ट्रिपल')&&next!==undefined){
      const times=(w==='double'||w==='डबल')?2:3;
      const unit=next in ONES?String(ONES[next]):(/^\d$/.test(next)?next:(next in LETTERS?LETTERS[next]:next.length===1?next:''));
      if(unit){out.push(unit.repeat(times));i++;continue}
    }
    if(w in TENS){if(next in ONES&&ONES[next]){out.push(String(TENS[w]+ONES[next]));i++}else out.push(String(TENS[w]));continue}
    if(w in TEENS){out.push(String(TEENS[w]));continue}
    if((w==='hundred'||w==='sau'||w==='सौ')&&/^\d$/.test(out[out.length-1]||'')){
      const head=out.pop();let tail=0;
      const rest=digitsFromWords(words.slice(i+1,i+3));
      if(/^\d{2}$/.test(rest[0]||'')){tail=+rest[0];i+=words[i+1] in TENS&&words[i+2] in ONES?2:1}
      out.push(head+String(tail).padStart(2,'0'));continue;
    }
    if(w in ONES){out.push(String(ONES[w]));continue}
    out.push(w);
  }
  return out;
}
function splitWords(text){
  return String(text||'').toLowerCase().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d))
    .replace(/[^a-z0-9ऀ-ॿ]+/g,' ').trim().split(' ').filter(w=>w&&!NOISE.has(w));
}
// "k x 5 2 5" / "kx 525" / "के एक्स फाइव टू फाइव" -> "kx525"
function asPartNumber(text){
  const converted=digitsFromWords(splitWords(text)).map(w=>LETTERS[w]||w);
  const pieces=[];let code='',letters=0;
  const flush=()=>{if(code){pieces.push(code);code='';letters=0}};
  for(const w of converted){
    const isNumber=/^\d+$/.test(w),isShort=/^[a-z]{1,3}$/.test(w),isMixed=/^[a-z]{0,4}\d+[a-z]{0,3}$/.test(w);
    if(isNumber||isMixed){code+=w}
    else if(isShort&&(w.length===1||!/\d/.test(code))){
      if(/\d/.test(code)&&w.length>1)flush();
      code+=w;letters+=w.length;if(letters>6){flush()}
    }else{flush();pieces.push(w)}
  }
  flush();
  return pieces.join(' ');
}
const FILLER=/(^|\s)(ka|ke|ki|rate|price|mrp|batao|bataiye|chahiye|dikhao|का|के|की|रेट|भाव|बताओ|चाहिए|दिखाओ)(?=\s|$)/gi;
function readings(alternatives){
  const list=[];
  const add=v=>{v=String(v||'').trim();if(v&&!list.some(x=>x.toLowerCase()===v.toLowerCase()))list.push(v)};
  alternatives.forEach(text=>{
    const code=asPartNumber(text);
    if(/\d/.test(code))add(code.toUpperCase());
    add(text);
    const bare=String(text).replace(FILLER,' ').replace(/\s+/g,' ').trim();
    if(bare&&bare!==text&&/\d/.test(asPartNumber(bare)))add(asPartNumber(bare).toUpperCase());
  });
  return list.slice(0,8);
}
// Part numbers that differ only a little, for words the microphone misheard.
function nearCodes(wanted){
  const squash=v=>String(v).toUpperCase().replace(/[^A-Z0-9]/g,'');
  const target=squash(wanted),digits=target.replace(/\D/g,'');
  if(digits.length<3||target.length>14)return [];
  const found=new Map();
  for(const row of allData){
    const code=clean(getField(row,'CODE','PART NUMBER','PART NO'));
    const c=squash(code);
    if(!c.includes(digits)||Math.abs(c.length-target.length)>2||found.has(c))continue;
    found.set(c,{code,score:similarity(c,target)});
  }
  return [...found.values()].filter(x=>x.score>=.55).sort((a,b)=>b.score-a.score).slice(0,5).map(x=>x.code);
}
function best(alternatives){
  const options=readings(alternatives);
  let winner=null;
  options.forEach((text,order)=>{
    const rows=window.RAJ_V200.search(text),s=window.RAJ_V200.stats();
    const score=(s.exact?1e6:0)+(s.starts?1e5:0)+(s.phrase?1e4:0)+(rows.length&&!s.partial?1e3:rows.length?10:0)-order;
    if(!winner||score>winner.score)winner={text,score,count:rows.length,stats:s};
  });
  const strong=winner&&(winner.stats.exact||winner.stats.starts||winner.stats.phrase);
  const others=options.filter(o=>!winner||o!==winner.text).slice(0,3);
  if(!strong){const code=options.find(o=>/\d{3}/.test(o));if(code)others.unshift(...nearCodes(code))}
  return {text:winner?winner.text:alternatives[0],others:[...new Set(others)].slice(0,6)};
}

function suggestions(list){
  let box=$('#v300Heard');
  if(!box){
    box=document.createElement('div');box.id='v300Heard';box.className='v300-heard';
    $('#voiceStatus').insertAdjacentElement('afterend',box);
    box.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;e.preventDefault();runUniversalSearch(b.dataset.q)});
  }
  box.innerHTML=list.length?'<span>Kya aapne ye bola?</span>'+list.map(t=>'<button type="button" data-q="'+escapeHtml(t)+'">'+escapeHtml(t)+'</button>').join(''):'';
}

const PHONE=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const PAUSE_MS=2000;
// A phone returns one sentence in several pieces. Android often repeats the earlier
// words inside the next piece, so that one replaces the text instead of being added.
function joinPieces(results){
  const count=Math.max(0,...results.map(r=>r.length)),out=[];
  for(let k=0;k<count;k++){
    let all='';
    for(const r of results){
      const piece=String((r[k]||r[0]).transcript||'').trim();
      if(!piece)continue;
      const a=all.toLowerCase(),b=piece.toLowerCase();
      if(!all||b===a||b.startsWith(a+' '))all=piece;
      else all+=' '+piece;
    }
    if(all&&!out.includes(all))out.push(all);
  }
  return out;
}

let active=null;
// The phone's recogniser mangles Hindi words when set to English, so phones listen in Hindi
// unless the person picks English with the button under the search box.
const LANG_KEY='raj_voice_lang';
const voiceLang=()=>{let v='';try{v=localStorage.getItem(LANG_KEY)||''}catch(e){}return v||(PHONE?'hi-IN':'en-IN')};
function langButton(){
  if(!PHONE||$('#v300Lang'))return;
  const b=document.createElement('button');b.type='button';b.id='v300Lang';b.className='v300-lang';
  const show=()=>{b.textContent=voiceLang()==='hi-IN'?'🎤 बोली: हिंदी (बदलें)':'🎤 Voice: English (change)'};
  b.onclick=e=>{e.preventDefault();try{localStorage.setItem(LANG_KEY,voiceLang()==='hi-IN'?'en-IN':'hi-IN')}catch(err){}show()};
  show();$('#voiceStatus').insertAdjacentElement('afterend',b);
}
function listen(){
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  const button=$('#voiceSearchBtn'),status=$('#voiceStatus'),input=$('#universalSearchInput');
  if(!Recognition){toast('Voice search ke liye Chrome ya Edge browser use karein.');return}
  if(active){active.stop();return}
  const rec=new Recognition();active=rec;
  window.RAJ_REPLY?.listening();
  // Phone mic closes at the first small pause, so keep it open and stop it ourselves.
  // one sentence per tap: keeping the phone mic open made Android abort and repeat words
  rec.lang=voiceLang();rec.maxAlternatives=8;rec.interimResults=true;rec.continuous=false;
  button.classList.add('listening');suggestions([]);
  status.textContent='Sun raha hoon… part number ek-ek akshar boliye, jaise "K X 5 2 5"';
  let results=[],done=false,failed=false,timer=0;
  const wait=ms=>{clearTimeout(timer);timer=setTimeout(()=>rec.stop(),ms)};
  const finish=()=>{
    if(done||failed)return;
    const heard=PHONE?joinPieces(results):results.length?Array.from(results[results.length-1],a=>a.transcript.trim()).filter(Boolean):[];
    if(!heard.length)return;
    done=true;
    if(window.RAJ_ASSIST&&window.RAJ_ASSIST.handle(heard)){status.textContent='Aapne bola: "'+heard[0]+'"';return}
    const pick=best(heard);
    input.value=pick.text;
    runUniversalSearch(pick.text);
    status.textContent='Aapne bola: "'+heard[0]+'"  →  search: '+pick.text+'  ('+filtered.length.toLocaleString('en-IN')+' products)';
    suggestions(pick.others);
    window.RAJ_REPLY?.results();
  };
  rec.onresult=event=>{
    results=Array.from(event.results);
    const result=results[results.length-1];
    if(PHONE){
      status.textContent='Sun raha hoon: '+joinPieces(results)[0];
      if(result.isFinal)finish();else wait(PAUSE_MS*2);
    }else if(!result.isFinal)status.textContent='Sun raha hoon: '+result[0].transcript;
    else finish();
  };
  rec.onerror=e=>{
    if(done||(results.length&&(e.error==='no-speech'||e.error==='aborted')))return;
    if(e.error==='aborted'){status.textContent='Mic band ho gaya, dobara dabaiye.';failed=true;return}
    failed=true;
    const why={'not-allowed':'Mic ki permission dijiye.','no-speech':'Awaaz nahi aayi, dobara mic dabaiye.','network':'Voice search ke liye internet chahiye.'}[e.error];
    status.textContent=why||('Voice error: '+e.error);
  };
  rec.onend=()=>{clearTimeout(timer);if(PHONE)finish();button.classList.remove('listening');active=null};
  rec.start();
  if(PHONE)wait(8000);
}
function bind(){
  langButton();
  const button=$('#voiceSearchBtn');
  if(button){button.onclick=e=>{e.preventDefault();listen()};button.title='Bolkar search karein'}
  $('#universalSearchInput')?.addEventListener('input',e=>{if(e.isTrusted)suggestions([])});
}
if(document.readyState==='complete')bind();else window.addEventListener('load',bind,{once:true});
window.RAJ_V300_VOICE={asPartNumber,readings,best,joinPieces};
})();
