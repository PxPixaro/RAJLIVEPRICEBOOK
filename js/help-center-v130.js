(function(){
  'use strict';
  const $=(s,r=document)=>r.querySelector(s);

  // New guide: put the new files in docs/ and write their paths here, e.g. 'docs/new-guide.pdf'.
  const HELP_PDF='docs/RAJ-PriceBook-Customer-Guide-Hindi.pdf';
  const HELP_VIDEO='docs/RAJ-PriceBook-Customer-Guide-Hindi.mp4';

  // Hindi female voice (same on every device). The device voice is only used if this file cannot play.
  const RATE_WARNING_AUDIO='docs/RAJ-Rate-MRP-Warning-Female.mp3';
  const RATE_WARNING_TEXT='रेट और एम आर पी पुरानी हो सकती है। ऑर्डर से पहले कन्फर्म करके ही ऑर्डर दें। धन्यवाद।';
  let rateWarningAudio=null,rateWarningTimer=null;
  const synth=window.speechSynthesis;
  synth?.getVoices();

  function inject(){
    if($('#v200Help'))return;
    const body='<button type="button" class="v300-tour-start">▶ Auto Guide शुरू करें <small>Step by step, Hindi आवाज़ के साथ</small></button>'+
      (HELP_VIDEO?'<video controls playsinline preload="none" poster="docs/RAJ-PriceBook-Guide-Poster.jpg" src="'+HELP_VIDEO+'"></video>':'')+
      (HELP_PDF?'<a class="v200-help-link" href="'+HELP_PDF+'" target="_blank" rel="noopener">📄 PDF Guide खोलें / download करें</a>':'');
    document.body.insertAdjacentHTML('beforeend','<div id="v200Help" class="v200-help" hidden role="dialog" aria-modal="true" aria-label="How to use this platform"><div class="v200-help-card"><button type="button" class="v200-help-close" aria-label="Close">×</button><h2>How to use this platform</h2>'+body+'</div></div>');
    const modal=$('#v200Help');
    modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.v200-help-close'))close();else if(e.target.closest('.v300-tour-start')){close();window.RAJ_V300_GUIDE?.start()}});
  }
  function open(){inject();$('#v200Help').hidden=false}
  function close(){const m=$('#v200Help');if(!m)return;m.hidden=true;$('video',m)?.pause()}

  function showRateWarningToast(){
    let toast=$('#v130RateWarningToast');
    if(!toast){
      toast=document.createElement('div');
      toast.id='v130RateWarningToast';
      toast.className='v130-rate-warning-toast';
      toast.setAttribute('role','status');
      document.body.appendChild(toast);
    }
    toast.textContent=RATE_WARNING_TEXT;
    clearTimeout(rateWarningTimer);
    requestAnimationFrame(()=>toast.classList.add('show'));
    rateWarningTimer=setTimeout(()=>toast.classList.remove('show'),7000);
  }
  function femaleHindiVoice(){
    const hindi=(synth?.getVoices()||[]).filter(v=>/^hi([-_]|$)/i.test(v.lang)||/hindi|हिन्दी/i.test(v.name));
    const women=[/swara/i,/ananya|aarti|kavya/i,/google/i,/kalpana/i,/lekha/i,/female/i];
    for(const name of women){const hit=hindi.find(v=>name.test(v.name));if(hit)return hit}
    return hindi.find(v=>!/hemant|madhur|\bmale\b/i.test(v.name))||hindi[0]||null;
  }
  function speak(){
    if(!synth)return;
    synth.cancel();
    const u=new SpeechSynthesisUtterance(RATE_WARNING_TEXT);
    const voice=femaleHindiVoice();
    if(voice)u.voice=voice;
    u.lang=voice?voice.lang:'hi-IN';u.rate=.92;u.pitch=1.12;
    synth.speak(u);
  }
  function playRateMrpWarning(){
    showRateWarningToast();
    if(!RATE_WARNING_AUDIO)return speak();
    rateWarningAudio=rateWarningAudio||new Audio(RATE_WARNING_AUDIO);
    rateWarningAudio.currentTime=0;
    rateWarningAudio.play().catch(speak);
  }

  function bind(){
    document.addEventListener('click',e=>{
      const trigger=e.target.closest?.('#priceListDownloadBtn,#indexPriceBookDownloadBtn');
      if(trigger&&!trigger.disabled)playRateMrpWarning();
    },true);
    $('#v129HelpBtn')?.addEventListener('click',e=>{e.preventDefault();open()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
    window.RAJ_HELP_CENTER_OPEN=open;window.RAJ_RATE_MRP_WARNING=playRateMrpWarning;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();
