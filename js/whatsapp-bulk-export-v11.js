/* RAJ V11: customer-format PDFs built locally in the authorized admin's browser. */
(function(){
'use strict';
const button=document.getElementById('rajWhatsAppBulkBtn');
if(!button)return;
const admin=()=>window.RAJ_V45?.customer?.role==='admin'&&String(window.RAJ_V45.customer.name||'').trim().toUpperCase()==='PIXARO';
const norm=s=>String(s??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const INDEXES=['MAIN','CAR','HCV-LCV','TRACTOR','HARDWARE','UNIT-3','NASIK','GAUTAM'];
const MAX_PDF=20*1024*1024,MAX_ZIP=512*1024*1024;
const enc=new TextEncoder();
const crcTable=new Uint32Array(256);
for(let i=0;i<256;i++){let x=i;for(let j=0;j<8;j++)x=(x>>>1)^((x&1)?0xedb88320:0);crcTable[i]=x>>>0;}
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=(c>>>8)^crcTable[(c^b)&255];return (c^0xffffffff)>>>0;}
function header(n){const bytes=new Uint8Array(n),v=new DataView(bytes.buffer);return {bytes,u16:(i,x)=>v.setUint16(i,x,true),u32:(i,x)=>v.setUint32(i,x,true)};}
async function zipStore(files){
 let total=0;for(const f of files)total+=f.blob.size+f.name.length*2+100;
 if(total>MAX_ZIP)throw Error('ZIP is larger than 512 MB. Choose one category or fewer brands.');
 const parts=[],central=[];let offset=0,centralSize=0;
 for(const f of files){
  const name=enc.encode(f.name),bytes=new Uint8Array(await f.blob.arrayBuffer()),crc=crc32(bytes),a=header(30),b=header(46);
  a.u32(0,0x04034b50);a.u16(4,20);a.u16(6,0x800);a.u32(14,crc);a.u32(18,bytes.length);a.u32(22,bytes.length);a.u16(26,name.length);
  b.u32(0,0x02014b50);b.u16(4,20);b.u16(6,20);b.u16(8,0x800);b.u32(16,crc);b.u32(20,bytes.length);b.u32(24,bytes.length);b.u16(28,name.length);b.u32(42,offset);
  parts.push(a.bytes,name,f.blob);central.push(b.bytes,name);offset+=30+name.length+bytes.length;centralSize+=46+name.length;
 }
 const end=header(22);end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,centralSize);end.u32(16,offset);
 return new Blob([...parts,...central,end.bytes],{type:'application/zip'});
}
const dialog=document.createElement('dialog');
dialog.id='rajBulkPdfDialog';dialog.style.cssText='max-width:min(600px,92vw);width:100%;padding:24px;border:1px solid #cbd5e1;border-radius:15px;color:#172554;background:white;box-shadow:0 18px 50px #0003';
dialog.innerHTML='<h2 style="margin:0 0 12px">WhatsApp PDF Export</h2><p>Customer-format PDFs. Download ZIP and replace the same R2 filenames. No Cloudflare Browser Run required.</p><label>PDF type <select id="rajBulkType" style="display:block;width:100%;padding:10px;margin:6px 0 12px"><option value="all">All (Price Lists + Catalogues + Indexes)</option><option value="price">All Price Lists</option><option value="catalog">All Catalogues</option><option value="index">All Indexes</option></select></label><label>Optional brand key (blank = all) <input id="rajBulkBrand" placeholder="ATOP" style="display:block;width:100%;padding:10px;margin:6px 0 12px;box-sizing:border-box"></label><p id="rajBulkProgress" role="status" aria-live="polite" style="white-space:pre-wrap;max-height:200px;overflow:auto"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-primary" id="rajBulkStart" type="button">Build ZIP</button><button class="btn" id="rajBulkClose" type="button">Close</button><a id="rajBulkDownload" class="btn btn-primary" hidden>Download ZIP</a></div>';
document.body.appendChild(dialog);
const el=id=>document.getElementById(id);
let running=false,abort=false,objectUrl='';
function clearLink(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';const a=el('rajBulkDownload');a.hidden=true;a.removeAttribute('href');}
button.addEventListener('click',()=>{if(!admin()){alert('Pixaro admin login required.');return;}if(!running){clearLink();el('rajBulkProgress').textContent='Choose a category or enter ATOP for a small test.';if(!dialog.open)dialog.showModal();}});
el('rajBulkClose').onclick=()=>{if(running){abort=true;el('rajBulkProgress').textContent='Stopping after current PDF…';}else dialog.close();};
dialog.addEventListener('cancel',e=>{if(running){e.preventDefault();abort=true;}});
dialog.addEventListener('close',()=>{if(!running)clearLink();});
async function publicPrice(rows,key,isIndex){
 const prior=V102_PDF_CONTEXT;
 try{V102_PDF_CONTEXT={rows,customerExport:true,forceAllGroupsIndex:true,onlyIndex:isIndex,indexLabel:isIndex?key:undefined,docTitle:key+(isIndex?' Price Book Index':' PRICE LIST'),fileName:key+'.pdf'};return await createCompletePriceListPdfBlob();}
 finally{V102_PDF_CONTEXT=prior;}
}
async function checked(blob){
 if(!(blob instanceof Blob)||blob.size<6||blob.size>MAX_PDF)throw Error('PDF missing or over 20 MiB WhatsApp limit');
 if(await blob.slice(0,5).text()!=='%PDF-')throw Error('Invalid PDF signature');
 return blob;
}
el('rajBulkStart').onclick=async()=>{
 if(running||!admin())return;
 clearLink();running=true;abort=false;el('rajBulkStart').disabled=true;el('rajBulkClose').textContent='Stop';el('rajBulkType').disabled=true;el('rajBulkBrand').disabled=true;
 const progress=el('rajBulkProgress'),files=[],errors=[];let bytes=0;
 try{
  if(typeof allData==='undefined'||!allData.length||typeof createCompletePriceListPdfBlob!=='function'||typeof window.RAJ_V300_CATALOGUE!=='function')throw Error('Pricebook is not ready');
  const source=allData,sourceSha=window.PRICEBOOK_SOURCE_SHA256||'',groups=new Map(),mode=el('rajBulkType').value,filter=norm(el('rajBulkBrand').value);
  for(const row of source){const name=String(getField(row,'GROUP')??'').trim(),key=norm(name);if(!key)continue;if(!groups.has(key))groups.set(key,{name,rows:[]});groups.get(key).rows.push(row);}
  let selected=[...groups].sort((a,b)=>a[0].localeCompare(b[0]));if(filter)selected=selected.filter(([k])=>k===filter);
  if(filter&&!selected.length&&mode!=='index')throw Error('Brand key not found: '+filter);
  const jobs=[];
  if(mode==='all'||mode==='price')for(const [key,g] of selected)jobs.push({kind:'price',key,g});
  if(mode==='all'||mode==='catalog')for(const [key,g] of selected)jobs.push({kind:'catalog',key,g});
  if(mode==='index'||(mode==='all'&&!filter))for(const key of INDEXES)jobs.push({kind:'index',key});
  for(let i=0;i<jobs.length;i++){
   if(abort)break;
   if(!admin()||source!==allData||sourceSha!==(window.PRICEBOOK_SOURCE_SHA256||''))throw Error('Login or price data changed. Start again.');
   const {kind,key,g}=jobs[i];progress.textContent=(i+1)+' / '+jobs.length+' — '+kind.toUpperCase()+' '+key+'\nGenerated: '+files.length+' · Failed: '+errors.length;
   await new Promise(r=>setTimeout(r,20));
   try{
    let blob;
    if(kind==='catalog'){const out=await window.RAJ_V300_CATALOGUE(g.name,g.rows,{fresh:true});blob=out.blob;}
    else{let rows=kind==='index'?v102IndexRows(key):g.rows;if(kind==='index'&&key==='GAUTAM'&&!rows.length)rows=v102IndexRows('GAUTAM-HO');if(!rows.length)throw Error('No rows');blob=await publicPrice(rows,key,kind==='index');}
    await checked(blob);
    if(bytes+blob.size>MAX_ZIP-1048576){errors.push({kind,key,error:'ZIP size cap reached; export smaller batch'});abort=true;break;}
    bytes+=blob.size;files.push({name:kind+'/'+key+'.pdf',blob});
   }catch(e){errors.push({kind,key,error:String(e?.message||e).slice(0,150)});}
  }
  if(!admin()||source!==allData||sourceSha!==(window.PRICEBOOK_SOURCE_SHA256||''))throw Error('Login or data changed. No ZIP saved.');
  if(!files.length)throw Error('No valid PDFs produced. '+JSON.stringify(errors.slice(0,4)));
  const complete=!abort&&!errors.length&&files.length===jobs.length;
  const manifest={complete,generatedAt:new Date().toISOString(),sourceSha,requested:jobs.length,generated:files.map(x=>x.name),errors};
  files.push({name:'EXPORT-REPORT.json',blob:new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'})});
  progress.textContent='Packing ZIP…';
  const zip=await zipStore(files);objectUrl=URL.createObjectURL(zip);const a=el('rajBulkDownload');a.href=objectUrl;a.download='RAJ-WHATSAPP-'+(complete?'COMPLETE':'PARTIAL')+'-'+new Date().toISOString().slice(0,10)+'.zip';a.hidden=false;
  progress.textContent=(complete?'COMPLETE':'PARTIAL — Review EXPORT-REPORT.json. Do not treat as full update.')+'\nPDFs: '+(files.length-1)+' / '+jobs.length+' · '+(bytes/1048576).toFixed(1)+' MB\nFailed: '+errors.length+'. Click Download ZIP.';
 }catch(e){progress.textContent='Export stopped: '+String(e?.message||e);}
 finally{running=false;el('rajBulkStart').disabled=false;el('rajBulkClose').textContent='Close';el('rajBulkType').disabled=false;el('rajBulkBrand').disabled=false;}
};
})();
