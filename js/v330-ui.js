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

/* RKI table: three reference columns stay out of view (still searchable), so the photo column fits.
   Plus left / right buttons under the table when it is wider than the screen. */
(function(){
'use strict';
const HIDE=new Set(['CROSSREFERNCENO','COMPANYPARTNUMBER','RELATEDCODE','STATUSNOTE']);
const isRki=row=>String(getField(row,'GROUP')).trim().toUpperCase()==='RKI';
function install(){
  const base=render;
  render=function(){
    if(filtered.length&&filtered.every(isRki))visibleColumns=visibleColumns.filter(c=>!HIDE.has(String(keyOf(c)).replace(/[^A-Z0-9]/g,'')));
    const out=base.apply(this,arguments);
    requestAnimationFrame(check);
    return out;
  };
  const table=document.getElementById('priceTable');
  let box=table.parentElement;
  while(box&&box!==document.body&&!/(auto|scroll)/.test(getComputedStyle(box).overflowX))box=box.parentElement;
  if(!box||box===document.body)box=table.parentElement;
  const bar=document.createElement('div');bar.className='v330-side';
  bar.innerHTML='<button type="button" data-x="-1">◀ Left</button><button type="button" data-x="1">Right ▶</button>';
  box.insertAdjacentElement('afterend',bar);
  bar.addEventListener('click',e=>{const b=e.target.closest('button');if(b)box.scrollBy({left:Number(b.dataset.x)*Math.max(240,box.clientWidth*.6),behavior:'smooth'})});
  function check(){bar.classList.toggle('show',box.scrollWidth>box.clientWidth+8)}
  if('ResizeObserver' in window){const ro=new ResizeObserver(check);ro.observe(box);ro.observe(table)}
  addEventListener('resize',check);
  render();
}
// after the other scripts have finished replacing render()
if(document.readyState==='complete')setTimeout(install,0);else window.addEventListener('load',()=>setTimeout(install,0),{once:true});
})();

/* The year in the heading and footer follows the calendar. */
(function(){
  const year=String(new Date().getFullYear());
  document.querySelectorAll('.badge, footer').forEach(el=>el.childNodes.forEach(n=>{if(n.nodeType===3)n.nodeValue=n.nodeValue.replace(/20\d\d(?= LIVE PRICE)|(?<=© )20\d\d/,year)}));
})();
