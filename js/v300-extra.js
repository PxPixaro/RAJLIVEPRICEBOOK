/* V300: call-centre assistant that peeks out from behind the WhatsApp button. */
(function(){
'use strict';
const ART=`<svg viewBox="0 0 200 230" aria-hidden="true">
<path d="M48 92C40 34 78 8 104 10c36 2 60 30 52 88-3 24 4 40 10 50-22 8-30-4-34-14H70c-6 12-18 20-36 14 12-16 16-32 14-56z" fill="#3a2418"/>
<path d="M86 118h30v32l-15 14-15-14z" fill="#e9ac86"/>
<path d="M20 230c2-50 24-76 62-84l19 24 19-24c40 8 62 34 62 84z" fill="#0b3f8f"/>
<path d="M82 146l19 24 19-24 10 4-17 80H89l-17-80z" fill="#fff"/>
<path d="M82 146l-14 8 14 14-8 8 27 38-5-42zM120 146l14 8-14 14 8 8-27 38 5-42z" fill="#1259b8"/>
<ellipse cx="101" cy="82" rx="43" ry="49" fill="#f6c09c"/>
<path d="M58 78C58 42 78 28 104 30c24 2 40 18 41 46-22-4-40-14-50-30-6 16-20 28-37 32z" fill="#4a2f20"/>
<g fill="#2a1a12"><ellipse class="v300-eye" cx="84" cy="84" rx="4.6" ry="6"/><ellipse class="v300-eye" cx="119" cy="84" rx="4.6" ry="6"/></g>
<path d="M74 73q9-6 18-1M110 72q9-5 18 1" stroke="#3a2418" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<circle cx="74" cy="101" r="7" fill="#f09a8c" opacity=".55"/><circle cx="129" cy="101" r="7" fill="#f09a8c" opacity=".55"/>
<path d="M101 90q-2 9 3 11" stroke="#d9946f" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M85 108q16 17 33 0-16 6-33 0z" fill="#fff" stroke="#c2415a" stroke-width="3" stroke-linejoin="round"/>
<path d="M55 84C52 40 74 20 101 20s50 20 47 64" stroke="#16243d" stroke-width="6" fill="none"/>
<rect x="46" y="74" width="15" height="28" rx="7" fill="#16243d"/><rect x="142" y="74" width="15" height="28" rx="7" fill="#16243d"/>
<path d="M53 100q4 26 34 22" stroke="#16243d" stroke-width="4" fill="none" stroke-linecap="round"/>
<ellipse cx="90" cy="122" rx="8" ry="5" fill="#ffc20e"/>
<rect x="124" y="180" width="44" height="31" rx="5" fill="#fff" stroke="#ffc20e" stroke-width="2"/>
<image href="assets/company-logo/raj-group-logo-optimized.webp" x="126" y="182" width="40" height="27" preserveAspectRatio="xMidYMid meet"/>
</svg>`;
function build(){
  if(document.getElementById('v300Lady'))return;
  const link=document.createElement('a');
  link.id='v300Lady';link.className='v300-lady';
  link.href=document.querySelector('a.whatsapp-enquiry')?.href||'https://wa.me/917046533330';
  link.target='_blank';link.rel='noopener';link.setAttribute('aria-label','May I help you? WhatsApp par baat karein');
  link.innerHTML='<span class="v300-cloud">May I help you?</span><span class="v300-body">'+ART+'</span>';
  document.body.appendChild(link);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build,{once:true});else build();
})();
