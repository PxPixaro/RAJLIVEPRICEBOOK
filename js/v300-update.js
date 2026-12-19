/* V300 admin data update: export a sample, fill only the columns you want, import it back.
   Changes are saved as data/price-updates.json - upload that one small file to GitHub and everyone sees them. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const UPDATE_FILE='data/price-updates.json';
const LOCKED=['GROUP','CODE'];
const norm=v=>String(v==null?'':v).replace(/ /g,' ').replace(/\s+/g,' ').trim().toUpperCase();
const baseId=()=>window.PRICEBOOK_SOURCE_SHA256||'';
const empty=()=>({base:baseId(),updated:'',rows:{}});
let overlay=empty(),appliedTo=null,pending=null;
const rowKey=row=>norm(getField(row,'GROUP'))+'|'+norm(getField(row,'CODE','PART NUMBER','PART NO'));

function columnName(header){
  const wanted=keyOf(header);
  return dataColumns().find(c=>keyOf(c)===wanted)||null;
}
function setValue(row,column,value){
  if(Array.isArray(row)){
    const at=dataColumns().indexOf(column),list=COMPACT_DICTIONARIES[at];
    let id=list.indexOf(value);
    if(id<0){id=list.length;list.push(value)}
    row[at]=id;
  }else row[keyOf(column)]=value;
}
function apply(changes){
  let count=0;
  if(!Object.keys(changes).length)return 0;
  for(const row of allData){
    const change=changes[rowKey(row)];
    if(!change)continue;
    for(const header in change){const column=columnName(header);if(column)setValue(row,column,change[header])}
    count++;
  }
  return count;
}
function refresh(){
  window.RAJ_V200?.dataChanged();
  try{buildFastRows()}catch(e){}
  window.RAJ_V114_INVALIDATE_FAST_ENGINE?.();
  try{v141InvalidatePdfCache()}catch(e){}
  try{v142ClearIndexPdfCache()}catch(e){}
  applyFilters(true);
}
// Re-apply whenever the app swaps in a fresh copy of the price data.
function keepApplied(){
  if(appliedTo===allData||!allData.length)return;
  appliedTo=allData;
  if(apply(overlay.rows))refresh();
}
async function loadPublished(){
  try{
    const response=await fetch(UPDATE_FILE,{cache:'no-cache'});
    if(!response.ok)return;
    const file=await response.json();
    if(!file.rows||!Object.keys(file.rows).length)return;
    // Updates belong to one Excel file. After a new Excel is published they are ignored.
    if(file.base&&file.base!==baseId()){console.warn('price-updates.json belongs to an older price Excel - ignored');return}
    overlay={base:baseId(),updated:file.updated||'',rows:file.rows};
    appliedTo=null;keepApplied();
  }catch(e){console.warn('Price updates not loaded',e)}
}

async function excel(){
  if(await ensureExcelReader())return true;
  toast('Excel ke liye internet chahiye. Dobara try karein.');return false;
}
async function exportSample(withData){
  if(!await excel())return;
  const brand=$('#v300Brand').value;
  const columns=Array.from(document.querySelectorAll('#v300Cols input:checked'),i=>i.value);
  if(!columns.length)return toast('Kam se kam ek column chunein.');
  const header=['GROUP','CODE',...columns];
  let rows;
  if(withData){
    rows=allData.filter(r=>!brand||norm(getField(r,'GROUP'))===norm(brand))
      .map(r=>header.map(c=>{const v=getField(r,c);return v===undefined?'':v}));
  }else{
    const first=allData.find(r=>!brand||norm(getField(r,'GROUP'))===norm(brand));
    rows=first?[[clean(getField(first,'GROUP')),clean(getField(first,'CODE')),...columns.map(()=>'')]]:[];
  }
  const sheet=XLSX.utils.aoa_to_sheet([header,...rows],{cellDates:true});
  sheet['!cols']=header.map(h=>({wch:Math.max(12,h.length+3)}));
  const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'UPDATE');
  XLSX.writeFile(book,'RAJ-UPDATE-'+(brand||'ALL').replace(/[^A-Za-z0-9]+/g,'-')+(withData?'':'-SAMPLE')+'.xlsx');
}

// Ready format: CODE stays fixed, delete whichever of the six columns did not change.
async function exampleFormat(){
  if(!await excel())return;
  const brand=$('#v300Brand').value;
  const header=['GROUP','CODE',...['PRODUCT NAME','UNIT','GST','RATE','MRP','STD PKG'].filter(c=>columnName(c))];
  const rows=allData.filter(r=>!brand||norm(getField(r,'GROUP'))===norm(brand)).slice(0,3)
    .map(r=>header.map(c=>{const v=getField(r,c);return v===undefined?'':v}));
  const sheet=XLSX.utils.aoa_to_sheet([header,...rows]);
  sheet['!cols']=header.map(h=>({wch:h==='PRODUCT NAME'?45:14}));
  const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,sheet,'UPDATE');
  XLSX.writeFile(book,'rate-update.xlsx');
}

// table = [[header...],[values...]]. Only filled cells of existing part numbers change.
function compare(table){
  const header=(table[0]||[]).map(norm);
  const codeAt=header.findIndex(h=>['CODE','PART NUMBER','PART NO'].includes(h));
  const groupAt=header.findIndex(h=>h==='GROUP');
  if(codeAt<0)return {error:'File me CODE column nahi mila.'};
  const columns=[],unknown=[];
  header.forEach((h,i)=>{if(!h||i===codeAt||i===groupAt)return;const c=columnName(h);if(c&&!LOCKED.includes(keyOf(c)))columns.push({i,c});else unknown.push(h)});
  if(!columns.length)return {error:'Update karne layak koi column nahi mila (jaise RATE, MRP).'};
  const byCode=new Map();
  for(const row of allData){
    const code=norm(getField(row,'CODE','PART NUMBER','PART NO'));
    if(!code)continue;
    let list=byCode.get(code);if(!list)byCode.set(code,list=[]);
    list.push(row);
  }
  const changes={},preview=[],missing=[],unclear=[];
  let cells=0;
  for(const line of table.slice(1)){
    const code=norm(line[codeAt]);if(!code)continue;
    let found=byCode.get(code)||[];
    const group=groupAt>=0?norm(line[groupAt]):'';
    if(group)found=found.filter(r=>norm(getField(r,'GROUP'))===group);
    if(!found.length){missing.push(code);continue}
    if(!group&&new Set(found.map(r=>norm(getField(r,'GROUP')))).size>1){unclear.push(code);continue}
    for(const {i,c} of columns){
      let value=line[i];
      if(value===undefined||value===null||String(value).trim()==='')continue;
      if(typeof value==='string'){value=value.trim();if(/^-?\d+(\.\d+)?$/.test(value)&&!/^0\d/.test(value))value=Number(value)}
      for(const row of found){
        const old=getField(row,c);
        if(String(old)===String(value))continue;
        const key=rowKey(row);
        (changes[key]||(changes[key]={}))[keyOf(c)]=value;
        cells++;
        if(preview.length<25)preview.push([clean(getField(row,'GROUP')),code,c,old,value]);
      }
    }
  }
  return {changes,preview,missing,unclear,unknown,cells,rows:Object.keys(changes).length};
}
function report(r){
  const box=$('#v300Result'),button=$('#v300Apply');
  pending=null;button.disabled=true;
  if(r.error){box.innerHTML='<p class="warn">'+escapeHtml(r.error)+'</p>';return}
  const list=a=>escapeHtml(a.slice(0,15).join(', '))+(a.length>15?' …':'');
  box.innerHTML='<p><b>'+r.rows.toLocaleString('en-IN')+' products</b> me <b>'+r.cells.toLocaleString('en-IN')+' values</b> badlengi.</p>'+
    (r.missing.length?'<p class="warn">'+r.missing.length+' CODE price book me nahi mile: '+list(r.missing)+'</p>':'')+
    (r.unclear.length?'<p class="warn">'+r.unclear.length+' CODE ek se zyada brand me hain, GROUP column bharein: '+list(r.unclear)+'</p>':'')+
    (r.unknown.length?'<p class="warn">Ye column pehchane nahi gaye: '+list(r.unknown)+'</p>':'')+
    (r.preview.length?'<table><tr><th>Brand</th><th>Code</th><th>Column</th><th>Purana</th><th>Naya</th></tr>'+r.preview.map(p=>'<tr>'+p.map(v=>'<td>'+escapeHtml(v instanceof Date?v.toLocaleDateString('en-GB'):v)+'</td>').join('')+'</tr>').join('')+'</table>':'');
  if(r.rows){pending=r;button.disabled=false}
}
async function importFile(file){
  if(!file||!await excel())return;
  $('#v300Result').textContent='File padh raha hoon…';
  try{
    const isText=/\.csv$/i.test(file.name);
    const book=XLSX.read(isText?await file.text():await file.arrayBuffer(),{type:isText?'string':'array',raw:isText,cellDates:true});
    report(compare(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,defval:'',raw:true})));
  }catch(e){console.error(e);report({error:'File padhi nahi gayi. XLSX ya CSV file chunein.'})}
}
function download(){
  const blob=new Blob([JSON.stringify(overlay)],{type:'application/json'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='price-updates.json';
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
function applyPending(){
  if(!pending)return;
  for(const key in pending.changes)overlay.rows[key]=Object.assign(overlay.rows[key]||{},pending.changes[key]);
  overlay.base=baseId();overlay.updated=new Date().toISOString();
  apply(pending.changes);appliedTo=allData;
  const done=pending.rows;pending=null;$('#v300Apply').disabled=true;$('#v300Save').disabled=false;
  refresh();
  $('#v300Result').innerHTML='<p><b>'+done.toLocaleString('en-IN')+' products is screen par update ho gaye.</b></p><p class="warn">Sab customers ko dikhane ke liye "price-updates.json download" dabayein aur wo file GitHub me data/ folder me upload karein.</p>';
}

function open(){
  let modal=$('#v300Update');
  if(!modal){
    const groups=unique(allData,'GROUP'),columns=dataColumns().filter(c=>!LOCKED.includes(keyOf(c)));
    document.body.insertAdjacentHTML('beforeend','<div id="v300Update" class="v300-modal" role="dialog" aria-modal="true" aria-label="Data update"><div class="v300-sheet">'+
      '<button type="button" class="close" aria-label="Close">×</button><h2>Price / Product Data Update</h2><p>Sirf jo CODE aur column aap file me bharenge, wahi update hoga. Khali cell se kuch nahi badalta.</p>'+
      '<h3>1. Sample file download karein</h3><div class="row"><select id="v300Brand"><option value="">All brands</option>'+groups.map(g=>'<option>'+escapeHtml(g)+'</option>').join('')+'</select></div>'+
      '<div id="v300Cols" class="cols">'+columns.map(c=>'<label><input type="checkbox" value="'+escapeHtml(c)+'"'+(['RATE','MRP'].includes(keyOf(c))?' checked':'')+'> '+escapeHtml(c)+'</label>').join('')+'</div>'+
      '<div class="row"><button type="button" class="act gold" id="v300Example">Example format (CODE + 6 column)</button></div>'+
      '<p>Jo column nahi badla, use file se delete kar dein. CODE rehne dein. Website, WhatsApp aur PDF teeno par lagane ke liye ye file <b>rate-update.xlsx</b> naam se GitHub ke data/ folder me upload karein.</p>'+
      '<div class="row"><button type="button" class="act" id="v300Blank">Khali sample</button><button type="button" class="act" id="v300Full">Abhi ke data ke saath</button></div>'+
      '<h3>2. Bhari hui file import karein (XLSX / CSV)</h3><div class="row"><input type="file" id="v300File" accept=".xlsx,.xls,.csv"></div><div id="v300Result" class="v300-result"></div>'+
      '<h3>3. Update lagayein aur publish karein</h3><div class="row"><button type="button" class="act gold" id="v300Apply" disabled>Update apply karein</button><button type="button" class="act" id="v300Save" disabled>price-updates.json download</button></div>'+
      '<p>Nayi puri Excel (price-book.xlsx) upload karne par purane updates apne aap band ho jate hain.</p></div></div>');
    modal=$('#v300Update');
    modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.close'))modal.hidden=true});
    $('#v300Example').onclick=exampleFormat;
    $('#v300Blank').onclick=()=>exportSample(false);
    $('#v300Full').onclick=()=>exportSample(true);
    $('#v300File').onchange=e=>importFile(e.target.files[0]);
    $('#v300Apply').onclick=applyPending;
    $('#v300Save').onclick=download;
  }
  modal.hidden=false;
  $('#v300Save').disabled=!Object.keys(overlay.rows).length;
}
function addButton(){
  if($('#v300UpdateBtn'))return;
  const bar=$('.admin-sync-zone');if(!bar)return;
  const button=document.createElement('button');
  button.id='v300UpdateBtn';button.type='button';button.className='btn btn-primary admin-only v200-admin-only';
  button.textContent='⇅ Data Update';
  button.onclick=()=>{if(document.body.classList.contains('v46-admin'))open()};
  bar.prepend(button);
}
function start(){
  addButton();
  const filter=applyFilters;
  applyFilters=function(){keepApplied();return filter.apply(this,arguments)};
  loadPublished();
  window.addEventListener('raj-data-preloaded',()=>keepApplied());
}
if(document.readyState==='complete')start();else window.addEventListener('load',()=>setTimeout(start,0),{once:true});
window.RAJ_V300_UPDATE={open,compare,report};
})();
