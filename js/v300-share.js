/* V300 share: one PDF (price list first, catalogue below it) and a WhatsApp share button. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const CARE='+91 70465 33330';

/* ---------- join two PDFs made by this app (classic xref, no compression of the structure) ---------- */
const text=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+32768));return s};
const bin=s=>{const out=new Uint8Array(s.length);for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i)&255;return out};
function find(bytes,word,from,to){
  outer:for(let i=from;i<=to-word.length;i++){
    for(let j=0;j<word.length;j++)if(bytes[i+j]!==word.charCodeAt(j))continue outer;
    return i;
  }
  return -1;
}
async function readPdf(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const tail=text(bytes.subarray(Math.max(0,bytes.length-200)));
  const xref=Number(/startxref\s+(\d+)/.exec(tail)[1]);
  const table=text(bytes.subarray(xref));
  const count=Number(/xref\s+0\s+(\d+)/.exec(table)[1]);
  const offsets=table.match(/\d{10} \d{5} [nf]/g).slice(1,count).map(line=>Number(line.slice(0,10)));
  const root=Number(/\/Root (\d+) 0 R/.exec(table)[1]);
  const ends=offsets.concat(xref).sort((a,b)=>a-b);
  const objects=offsets.map(start=>{
    const end=ends.find(v=>v>start);
    const body=find(bytes,'obj\n',start,end)+4;
    let stop=end;
    for(let i=end-6;i>body;i--)if(find(bytes,'endobj',i,i+6)===i){stop=i;break}
    const stream=find(bytes,'\nstream\n',body,stop);
    const headEnd=stream<0?stop:stream;
    return {head:text(bytes.subarray(body,headEnd)).replace(/\n$/,''),data:stream<0?null:bytes.subarray(stream,stop)};
  });
  const pages=Number(/\/Pages (\d+) 0 R/.exec(objects[root-1].head)[1]);
  const total=Number(/\/Count (\d+)/.exec(objects[pages-1].head)[1]);
  return {objects,root,pages,total};
}
async function joinPdfs(first,second){
  const a=await readPdf(first),b=await readPdf(second),shift=a.objects.length;
  b.objects.forEach(o=>{o.head=o.head.replace(/\b(\d+) 0 R\b/g,(m,n)=>(Number(n)+shift)+' 0 R')});
  const all=a.objects.concat(b.objects),top=all.length+1;
  const kids=[a.pages,b.pages+shift];
  kids.forEach(id=>{all[id-1].head=all[id-1].head.replace(/>>\s*$/,'/Parent '+top+' 0 R >>')});
  all[a.root-1].head=all[a.root-1].head.replace(/\/Pages \d+ 0 R/,'/Pages '+top+' 0 R');
  all.push({head:'<< /Type /Pages /Kids ['+kids.map(id=>id+' 0 R').join(' ')+'] /Count '+(a.total+b.total)+' >>',data:null});
  const chunks=[bin('%PDF-1.4\n%V300\n')],offsets=[];
  let length=chunks[0].length;
  const push=c=>{chunks.push(c);length+=c.length};
  all.forEach((o,i)=>{
    offsets.push(length);
    push(bin((i+1)+' 0 obj\n'+o.head));
    if(o.data)push(o.data);
    push(bin('\nendobj\n'));
  });
  const at=length;
  push(bin('xref\n0 '+(all.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size '+(all.length+1)+' /Root '+a.root+' 0 R >>\nstartxref\n'+at+'\n%%EOF'));
  return new Blob(chunks,{type:'application/pdf'});
}

/* ---------- build the combined file ---------- */
async function build(){
  const multi=v103MultiValues('groupFilter');
  const group=multi.length===1?clean(multi[0]):(multi.length?'':clean($('#groupFilter')?.value));
  const searching=!!clean($('#universalSearchInput')?.value);
  const wanted=group.toUpperCase();
  const rows=searching&&group?allData.filter(r=>clean(getField(r,'GROUP')).toUpperCase()===wanted):window.RAJ_V124_PDF_FILTER_SNAPSHOT();
  if(!rows.length)throw new Error('Current filters me koi product nahi hai');
  const previous=V102_PDF_CONTEXT;
  let price;
  V102_PDF_CONTEXT={rows,filterSnapshot:true,indexLabel:searching?'MAIN':v126ActivePdfIndexLabel()};
  try{price=await createCompletePriceListPdfBlob()}finally{V102_PDF_CONTEXT=previous}
  let catalogue=null,note='';
  if(group&&window.RAJ_V300_CATALOGUE){
    try{catalogue=(await window.RAJ_V300_CATALOGUE(group,rows)).blob}
    catch(e){console.error(e);note='Catalog nahi ban paya, sirf Pricelist hai.'}
  }else note='Catalog jodne ke liye filter me sirf ek Brand chunein. Abhi sirf Pricelist hai.';
  const blob=catalogue?await joinPdfs(price,catalogue):price;
  const label=group||'RAJ GROUP';
  const kind=catalogue?'PRICELIST + CATALOG':'PRICELIST';
  return {file:new File([blob],safePdfName(label+' '+kind)+'.pdf',{type:'application/pdf'}),label,kind,note,count:rows.length};
}

/* ---------- share sheet ---------- */
let result=null,busy=false;
function sheet(){
  let modal=$('#v300Share');
  if(modal)return modal;
  document.body.insertAdjacentHTML('beforeend','<div id="v300Share" class="v300-modal" role="dialog" aria-modal="true" aria-label="Share PDF" hidden><div class="v300-sheet v300-share">'+
    '<button type="button" class="close" aria-label="Close">×</button><h2>Pricelist + Catalog share karein</h2><p id="v300ShareInfo"></p>'+
    '<div class="row"><button type="button" class="act whatsapp" id="v300ShareSend" disabled>WhatsApp par bhejein</button><button type="button" class="act" id="v300ShareSave" disabled>PDF download</button></div>'+
    '<p id="v300ShareNote" class="v300-share-note"></p></div></div>');
  modal=$('#v300Share');
  modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('.close'))modal.hidden=true});
  $('#v300ShareSend').onclick=send;
  $('#v300ShareSave').onclick=()=>result&&downloadPdfBlob(result.file,result.file.name);
  return modal;
}
function message(){return 'RAJ Agencies - '+result.label+' '+result.kind+'. Order se pehle Rate / MRP confirm karein. WhatsApp '+CARE}
async function send(){
  if(!result)return;
  const data={files:[result.file],title:result.file.name,text:message()};
  if(navigator.share&&navigator.canShare&&navigator.canShare({files:data.files})){
    try{await navigator.share(data);return}
    catch(e){if(e.name==='AbortError')return;console.warn('Share failed',e)}
  }
  // This browser cannot hand a file to WhatsApp: save it and open WhatsApp to pick the contact.
  window.open('https://wa.me/?text='+encodeURIComponent(message()),'_blank','noopener');
  downloadPdfBlob(result.file,result.file.name);
  $('#v300ShareNote').textContent='PDF download ho gayi. WhatsApp me jise bhejna hai use chunein aur 📎 se ye PDF attach karein.';
}
async function start(){
  if(busy)return;
  busy=true;result=null;
  sheet().hidden=false;
  const info=$('#v300ShareInfo'),note=$('#v300ShareNote'),sendButton=$('#v300ShareSend'),save=$('#v300ShareSave');
  sendButton.disabled=save.disabled=true;
  info.textContent='PDF taiyar ho rahi hai… bade brand me thoda time lagta hai.';
  note.textContent='';
  try{
    await new Promise(done=>setTimeout(done,60));
    result=await build();
    info.textContent=result.file.name+' · '+result.count.toLocaleString('en-IN')+' products · '+(result.file.size/1048576).toFixed(1)+' MB';
    note.textContent=result.note;
    sendButton.disabled=save.disabled=false;
  }catch(e){
    console.error('V300 share error',e);
    info.textContent='PDF nahi ban payi. Filter check karke dobara try karein.';
  }finally{busy=false}
}
function bind(){const button=$('#priceListShareBtn');if(button)button.onclick=start}
if(document.readyState==='complete')bind();else window.addEventListener('load',bind,{once:true});
window.RAJ_V300_SHARE={build,joinPdfs};
})();
