/* RAJ LIVE PRICE BOOK V200 - fast universal search over all data, product image mapping, image viewer.
   Loaded last, so it sits on top of the older layers.

   HOW TO ADD PRODUCT PHOTOS
   Put the file in  assets/Products Images/<GROUP NAME IN CAPITALS>/  and name it exactly
   as written in that product's IMAGES column in Excel (example: assets/Products Images/CI/CI1001.webp). */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const squash=v=>String(v==null?'':v).toUpperCase().replace(/[^A-Z0-9]/g,'');
const words=v=>String(v==null?'':v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

/* ------------------------------------------------------------------ search index */
let index=null,job=null,lastStats={},ranked=false;
const current=()=>index&&index.data===allData&&index.size===allData.length;

function* buildIndex(data){
  const names=dataColumns();
  const compact=Array.isArray(data[0])&&COMPACT_DICTIONARIES.length>0;
  const columns=[];
  names.forEach((name,at)=>{if(!['INDEX','IMAGES','LIST DATE'].includes(keyOf(name)))columns.push({name,at,key:keyOf(name),n:[],c:[],ids:null})});
  const add=(col,value)=>{const n=words(value);col.n.push(n);col.c.push(n.replace(/ /g,''))};
  let done=0;
  for(const col of columns){
    if(compact){
      for(const value of COMPACT_DICTIONARIES[col.at]||['']){add(col,value);if(++done%1500===0)yield}
      col.ids=null;
    }else{
      const seen=new Map();col.ids=new Int32Array(data.length);
      for(let r=0;r<data.length;r++){
        const value=clean(getField(data[r],col.name));
        let id=seen.get(value);
        if(id===undefined){id=col.n.length;seen.set(value,id);add(col,value)}
        col.ids[r]=id;
        if(++done%1500===0)yield;
      }
    }
  }
  index={data,size:data.length,columns,compact};
}
function finishIndex(){
  if(current())return;
  if(!job||job.data!==allData)job={data:allData,steps:buildIndex(allData)};
  while(!job.steps.next().done){}
  job=null;
}
function warmIndex(){
  if(current()||!allData.length)return;
  if(!job||job.data!==allData)job={data:allData,steps:buildIndex(allData)};
  const mine=job;
  (function slice(){
    if(job!==mine)return;
    const until=performance.now()+8;
    while(performance.now()<until){if(mine.steps.next().done){job=null;return}}
    setTimeout(slice,12);
  })();
}

function queryTokens(raw){
  let phrase=words(raw);
  try{phrase=words(canonicalVoice(raw))||phrase}catch(e){}
  let list=phrase.split(' ').filter(Boolean);
  const useful=list.filter(w=>{try{return !VOICE_FILLER_WORDS.has(w.toUpperCase())}catch(e){return true}});
  if(useful.length)list=useful;
  return list.slice(0,8);
}

function search(raw){
  finishIndex();
  const tokens=queryTokens(raw);
  if(!tokens.length)return [];
  const whole=tokens.join('');
  const full=(1<<tokens.length)-1,PHRASE=1<<12;
  const {columns,compact,data}=index;
  const masks=columns.map(col=>{
    const m=new Uint16Array(col.n.length);
    for(let i=0;i<col.n.length;i++){
      const n=col.n[i],c=col.c[i];if(!n)continue;
      let bits=0;
      for(let t=0;t<tokens.length;t++){
        const tok=tokens[t];
        if(tok.length<3?(' '+n).includes(' '+tok):(n.includes(tok)||c.includes(tok)))bits|=1<<t;
      }
      if(whole.length>2&&c.includes(whole))bits|=PHRASE|full;
      m[i]=bits;
    }
    return m;
  });
  const codeAt=columns.findIndex(c=>c.key==='CODE');
  const nameAt=columns.findIndex(c=>c.key==='PRODUCT NAME');
  const buckets=[[],[],[],[],[]],partial=[];
  const need=tokens.length>2?tokens.length-1:99;
  for(let r=0;r<data.length;r++){
    const row=data[r];
    let bits=0;
    for(let k=0;k<columns.length;k++){
      const col=columns[k];
      bits|=masks[k][compact?row[col.at]:col.ids[r]];
    }
    if((bits&full)!==full){
      if(need<99){let hit=0;for(let t=0;t<tokens.length;t++)if(bits&(1<<t))hit++;if(hit>=need)partial.push(row)}
      continue;
    }
    let rank=4;
    if(codeAt>=0){
      const col=columns[codeAt],code=col.c[compact?row[col.at]:col.ids[r]]||'';
      if(code===whole)rank=0;else if(whole.length>2&&code.startsWith(whole))rank=1;
    }
    if(rank===4&&(bits&PHRASE)){
      rank=3;
      if(nameAt>=0){const col=columns[nameAt];if(masks[nameAt][compact?row[col.at]:col.ids[r]]&PHRASE)rank=2}
    }
    buckets[rank].push(row);
  }
  // A part number ("KX 525" = "KX525") shows only rows that really contain it, best code first.
  const codeLike=/^[a-z]{0,4}\d{2,}[a-z0-9]{0,4}$/.test(whole)&&tokens.every(t=>t.length<=3||/\d/.test(t));
  const strong=[].concat(buckets[0],buckets[1],buckets[2],buckets[3]);
  const out=codeLike&&strong.length?strong:[].concat(strong,buckets[4]);
  ranked=codeLike&&strong.length>0;
  lastStats={exact:buckets[0].length,starts:buckets[1].length,phrase:buckets[2].length+buckets[3].length,partial:!out.length};
  return out.length?out:partial;
}

/* ------------------------------------------------------------------ universal search always covers ALL data */
let activeQuery='';
// Only the customer touching an upper filter ends a search. Background refreshes never do.
function leaveSearch(e){
  if(!e.isTrusted&&!e.target.closest?.('.v103-multi-wrap'))return;
  const input=$('#universalSearchInput');
  if(input?.value&&e.target.closest?.('.v46-primary-filters')&&!e.target.matches('.v104-panel-search'))input.value='';
}
document.addEventListener('change',leaveSearch,true);
document.addEventListener('click',e=>{if(e.target.closest?.('.v107-multi-clear'))leaveSearch(e)},true);
function say(text){const el=$('#voiceStatus');if(el)el.textContent=text}
const IDLE_HINT='Part number, company code, vehicle, model, brand - type ya bolkar search karein';

function install(){
  const baseApply=applyFilters,baseRender=render,baseSorted=currentSortedFiltered;
  const input=$('#universalSearchInput');

  function runSearch(query,resetPage){
    activeQuery=query;
    filtered=search(query);
    sortedFilteredSource=null;
    if(typeof v141InvalidatePdfCache==='function')v141InvalidatePdfCache();
    visibleColumns=visibleColumnsForRows(filtered.slice(0,600));
    document.body.classList.toggle('table-compact',visibleColumns.length>12);
    if(resetPage)page=1;
    render();
    say(filtered.length?filtered.length.toLocaleString('en-IN')+' products mile - sabhi brands me search kiya':'Koi product nahi mila - dusra word try karein');
  }

  applyFilters=function(resetPage){
    const query=clean(input?.value);
    if(query)return runSearch(query,resetPage!==false&&(resetPage===true||query!==activeQuery));
    if(activeQuery){activeQuery='';say(IDLE_HINT)}
    return baseApply.apply(this,arguments);
  };
  runUniversalSearch=function(term){
    if(input)input.value=clean(term);
    applyFilters(true);
  };
  currentSortedFiltered=function(){
    // Very broad searches keep best-match order instead of re-sorting thousands of rows.
    if(activeQuery&&!printingAll&&(ranked||filtered.length>2500))return filtered;
    return baseSorted.apply(this,arguments);
  };
  render=function(){
    if(activeQuery&&clean(input?.value)){
      const group=$('#groupFilter'),keep=group?group.value:'';
      if(group)group.value='';
      try{baseRender.apply(this,arguments)}finally{if(group)group.value=keep}
      const title=$('#selectedBrand');
      if(title&&title.textContent==='All Products')title.textContent='Search results';
    }else baseRender.apply(this,arguments);
    hydrateThumbs();
  };
  openProductImage=showImage;
  say(IDLE_HINT);
  hydrateThumbs();
  setTimeout(warmIndex,700);
  input?.addEventListener('focus',warmIndex);
}

/* ------------------------------------------------------------------ product images */
const PACKS=window.RAJ_CATALOG_PACK_INDEX_V123||{};
const PACK_SPELLING={ALLIED:'ALIED'};
const packFiles=new Map(),packUrls=new Map(),folderHealth={};
function imageInfo(row){
  const raw=clean(getField(row,'IMAGES','IMAGE','IMAGE FILE','IMAGE NAME','PRODUCT IMAGE')).replace(/ /g,' ').trim();
  if(!raw||raw==='0')return null;
  if(/^https?:\/\//i.test(raw)||/^assets\//i.test(raw))return {direct:raw,folder:'url'};
  const group=clean(getField(row,'GROUP')).replace(/\s*-\s*OK$/i,'').trim().toUpperCase();
  let file=raw.replace(/^.*[\\/]/,'');
  const base=file.replace(/\.(webp|png|jpe?g)$/i,'');
  if(base===file)file+='.webp';
  const groupKey=squash(group),pack=PACKS[groupKey]||PACKS[PACK_SPELLING[groupKey]];
  let name='';
  if(pack){
    const code=squash(getField(row,'CODE','PART NUMBER','PART NO'));
    name=[squash(base),code].find(n=>n&&pack.images[n])||'';
  }
  return {direct:'assets/Products Images/'+encodeURIComponent(group)+'/'+encodeURIComponent(file),folder:groupKey,pack:name?pack:null,name};
}
function packImage(info){
  const id=info.folder+'|'+info.name;
  if(packUrls.has(id))return Promise.resolve(packUrls.get(id));
  let file=packFiles.get(info.folder);
  if(!file){
    file=fetch(info.pack.file,{cache:'force-cache'}).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()});
    file.catch(()=>packFiles.delete(info.folder));
    packFiles.set(info.folder,file);
  }
  return file.then(buffer=>{
    if(!packUrls.has(id)){
      const at=info.pack.images[info.name];
      packUrls.set(id,URL.createObjectURL(new Blob([buffer.slice(at[0],at[0]+at[1])],{type:'image/jpeg'})));
    }
    return packUrls.get(id);
  });
}
// Stop asking for files from a brand folder that clearly has no photos yet.
function folderWorthTrying(folder){const h=folderHealth[folder];return !h||h.ok>0||h.bad<6}
function noteFolder(folder,ok){const h=folderHealth[folder]||(folderHealth[folder]={ok:0,bad:0});h[ok?'ok':'bad']++}

function fillThumb(button){
  const row=allData[Number(button.dataset.rowIndex)];
  const info=row&&imageInfo(row);
  if(!info)return;
  const put=(src,direct)=>{
    const img=new Image();
    img.className='v200-img';img.alt='';img.decoding='async';
    img.onload=()=>{button.classList.add('has-img');if(direct)noteFolder(info.folder,true)};
    img.onerror=()=>{img.remove();if(direct)noteFolder(info.folder,false)};
    img.src=src;
    button.appendChild(img);
  };
  if(info.pack)packImage(info).then(url=>put(url,false)).catch(()=>put(info.direct,true));
  else if(folderWorthTrying(info.folder))put(info.direct,true);
}
const watcher='IntersectionObserver' in window?new IntersectionObserver(entries=>{
  entries.forEach(entry=>{if(entry.isIntersecting){watcher.unobserve(entry.target);fillThumb(entry.target)}});
},{rootMargin:'500px'}):null;
function hydrateThumbs(){
  document.querySelectorAll('#priceTable tbody .v200-thumb:not([data-done])').forEach(button=>{
    button.dataset.done='1';
    if(watcher)watcher.observe(button);else fillThumb(button);
  });
}

let clicked=null,viewing=0;
document.addEventListener('click',e=>{const b=e.target.closest?.('.view-image-btn');if(b)clicked=b},true);
function showImage(row){
  const modal=$('#imageModal'),img=$('#productImagePreview'),error=$('#imageError'),card=modal?.querySelector('.image-modal-card');
  if(!modal||!img)return;
  const ticket=++viewing;
  $('#imageModalCode').textContent=clean(getField(row,'CODE','PART NUMBER','PART NO'))||'Product';
  $('#imageModalName').textContent=clean(getField(row,'PRODUCT NAME','DESCRIPTION'));
  imageZoom=1;img.style.transform='scale(1)';img.onload=img.onerror=null;img.removeAttribute('src');
  error.hidden=true;
  error.innerHTML='<strong>Photo jald aa rahi hai</strong><span>Is product ki image abhi upload nahi hui hai.</span>';
  modal.classList.remove('v200-missing');modal.classList.add('open','v200-loading');modal.setAttribute('aria-hidden','false');
  if(card){
    const from=clicked&&clicked.isConnected?clicked.getBoundingClientRect():null;
    card.style.setProperty('--dx',from?(from.left+from.width/2-innerWidth/2)+'px':'0px');
    card.style.setProperty('--dy',from?(from.top+from.height/2-innerHeight/2)+'px':'60px');
    card.classList.remove('v200-pop');void card.offsetWidth;card.classList.add('v200-pop');
  }
  const info=imageInfo(row);
  let shown=false;
  const show=src=>{if(ticket!==viewing)return;shown=true;img.src=src;modal.classList.remove('v200-loading')};
  const missing=()=>{if(ticket!==viewing||shown)return;modal.classList.remove('v200-loading');modal.classList.add('v200-missing');error.hidden=false};
  if(!info)return missing();
  // Small packed copy appears at once; the full-size file replaces it when it has arrived.
  const small=info.pack?packImage(info).then(url=>{if(!shown)show(url)}).catch(()=>{}):Promise.resolve();
  const big=new Image();
  big.onload=()=>show(info.direct);
  big.onerror=()=>small.then(missing);
  big.src=info.direct;
}

if(document.readyState==='complete')install();else document.addEventListener('DOMContentLoaded',()=>setTimeout(install,0),{once:true});
// Used by the catalogue PDF: packed copy first, then the single expected file.
async function forCatalogue(row,load){
  const info=imageInfo(row);
  if(!info)return null;
  if(info.pack){
    try{const img=await load(await packImage(info),4000);if(img)return img}catch(e){}
  }
  if(!folderWorthTrying(info.folder))return null;
  const img=await load(info.direct,4000);
  noteFolder(info.folder,!!img);
  return img;
}
window.RAJ_V200={search,imageInfo,forCatalogue,stats:()=>lastStats,dataChanged:()=>{index=null;job=null}};
})();

/* Hero button jumps to the universal search box. */
document.addEventListener('click',e=>{
  if(!e.target.closest?.('#v200Go'))return;
  const input=document.getElementById('universalSearchInput');
  input.scrollIntoView({behavior:'smooth',block:'center'});
  input.focus({preventScroll:true});
});
