/* Phone: up / down buttons, so the page can be moved without dragging past the product list. */
(function(){
'use strict';
const nav=document.createElement('div');nav.className='v330-nav';
nav.innerHTML='<button type="button" data-go="-1" aria-label="Upar jaiye">▲</button><button type="button" data-go="1" aria-label="Niche jaiye">▼</button>';
document.body.appendChild(nav);
// stops: top of page, the filters, the product list, end of page
function stops(){
  const y=el=>el?Math.max(0,el.getBoundingClientRect().top+window.scrollY-8):null;
  const filters=document.getElementById('groupFilter')?.closest('label')?.parentElement;
  const list=document.getElementById('priceTable');
  return [0,y(filters),y(list),document.documentElement.scrollHeight-window.innerHeight].filter(v=>v!==null).sort((a,b)=>a-b);
}
nav.addEventListener('click',e=>{
  const button=e.target.closest('button');if(!button)return;
  const up=button.dataset.go==='-1',now=window.scrollY,list=stops();
  const next=up?[...list].reverse().find(v=>v<now-30):list.find(v=>v>now+30);
  window.scrollTo({top:next===undefined?(up?0:list[list.length-1]):next,behavior:'smooth'});
});
})();
