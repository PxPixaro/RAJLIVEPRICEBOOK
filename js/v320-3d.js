/* 360 degree 3D view inside the product photo window. Renderer from the Automotive-360 pilot. */
(function(){
'use strict';
// A file named assets/3d/<GROUP>/<PART NUMBER>.glb is picked up by itself.
// The list below is only the common model for products that have no file of their own.
const MODELS=[{group:/^QH$/i,name:/ball.{0,25}(joint|jt)/i,file:'assets/3d/ball-joint.glb?v=1'},
  {group:/^FENNER$/i,name:/power[\s-]*flex/i,file:'assets/3d/fenner-powerflex.glb?v=1'},
  {group:/^CHAMPION$/i,name:/ignition\s*coil\s(?!.*cable)/i,file:'assets/3d/champion-ignition-coil.glb?v=1'},
  {group:/./,name:/^(?!.*(shim|washer|cross\s*lock|cross\s*goli|holder|bearing|brg|hose|list\b|spl disc|\bnut\b|p\.t\.o)).*(u[\s.]*j(oint)?[\s.]*cross|universal\s*joint\s*kit|\buj\s*(cross|kit))/i,file:'assets/3d/uj-cross.glb?v=1'}];
const $=s=>document.querySelector(s);
  const vertexSource = `#version 300 es
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    uniform mat4 model;
    uniform mat3 cameraBasis;
    uniform vec3 framing;
    out vec3 viewNormal;
    void main() {
      vec3 p = cameraBasis * (model * vec4(position, 1.)).xyz;
      viewNormal = cameraBasis * mat3(model) * normal;
      gl_Position = vec4(p.xy * framing.xy, -p.z * framing.z, 1.);
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    in vec3 viewNormal;
    uniform vec4 baseColor;
    uniform vec2 finish;
    out vec4 pixel;
    float panel(vec3 ray, vec3 center, float width, float height, float blur) {
      vec3 right = normalize(cross(vec3(0.,1.,0.), center));
      vec3 up = cross(center, right);
      float d = dot(ray, center);
      vec2 uv = abs(vec2(dot(ray,right),dot(ray,up))) / max(.001,d);
      return step(.001,d) * (1.-smoothstep(width-blur,width+blur,uv.x))
                           * (1.-smoothstep(height-blur,height+blur,uv.y));
    }
    void main() {
      vec3 n = normalize(viewNormal);
      vec3 view = vec3(0.,0.,1.);
      vec3 ray = reflect(-view,n);
      float blur = .105 + finish.y * .49;
      vec3 key = normalize(vec3(-.43,.58,.70));
      vec3 fill = normalize(vec3(.68,.16,.62));
      vec3 upper = normalize(vec3(.04,.96,-.25));
      vec3 bounce = normalize(vec3(-.12,-.72,.66));
      vec3 rear = normalize(vec3(.45,-.17,-.88));
      float studio = .08 + .20 * smoothstep(-.8,.8,ray.y) + .57 * pow(max(ray.z,0.),7.)
        + 1.34 * panel(ray,key,.94,.61,blur)
        + .92 * panel(ray,fill,.31,1.00,blur)
        + 1.36 * panel(ray,upper,1.45,.41,blur)
        + .46 * panel(ray,bounce,.92,.27,blur)
        + .68 * panel(ray,rear,.55,.99,blur);
      float diffuse = .38 + .65 * max(dot(n,key),0.) + .23 * max(dot(n,fill),0.);
      vec3 f0 = mix(vec3(.04),baseColor.rgb,finish.x);
      vec3 fresnel = f0 + (1.-f0) * pow(1.-max(dot(n,view),0.),5.);
      vec3 color = baseColor.rgb * (1.-finish.x) * diffuse + studio * fresnel;
      color = max(vec3(0.),color);
      color = clamp(color * (2.51*color+.03) / (color*(2.43*color+.59)+.14),0.,1.);
      pixel = vec4(pow(color,vec3(1./2.2)),baseColor.a);
    }`;

  function programFor(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    return program;
  }

  function transform(node) {
    if (node.matrix) return node.matrix;
    const [x,y,z,w] = node.rotation || [0,0,0,1];
    const [a,b,c] = node.translation || [0,0,0];
    return [
      1-2*(y*y+z*z), 2*(x*y+z*w), 2*(x*z-y*w), 0,
      2*(x*y-z*w), 1-2*(x*x+z*z), 2*(y*z+x*w), 0,
      2*(x*z+y*w), 2*(y*z-x*w), 1-2*(x*x+y*y), 0,
      a,b,c,1
    ];
  }

  function loadMesh(gl, bytes) {
    const header = new DataView(bytes);
    if (header.getUint32(0,true) !== 0x46546c67 || header.getUint32(4,true) !== 2 ||
        header.getUint32(8,true) !== bytes.byteLength || header.getUint32(16,true) !== 0x4e4f534a) {
      throw Error('Invalid GLB header');
    }
    const jsonLength = header.getUint32(12,true);
    const asset = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonLength)));
    const binHeader = 20 + jsonLength;
    if (header.getUint32(binHeader+4,true) !== 0x004e4942 ||
        header.getUint32(binHeader,true) + binHeader + 8 !== bytes.byteLength ||
        asset.extensionsRequired?.length) throw Error('Unsupported GLB buffer or extension');
    const buffers = new Map();
    function bind(index, target) {
      const accessor = asset.accessors[index];
      const data = asset.bufferViews[accessor.bufferView];
      if (!buffers.has(data)) {
        const buffer = gl.createBuffer();
        gl.bindBuffer(target,buffer);
        gl.bufferData(target,new Uint8Array(bytes,binHeader+8+(data.byteOffset || 0),data.byteLength),gl.STATIC_DRAW);
        buffers.set(data,buffer);
      } else {
        gl.bindBuffer(target,buffers.get(data));
      }
      return { accessor, stride: data.byteStride || 0, offset: accessor.byteOffset || 0 };
    }
    const meshCache = new Map();
    const geometry = asset.scenes[asset.scene || 0].nodes.flatMap(index => {
      const node = asset.nodes[index];
      if (node.children?.length || node.scale || node.mesh === undefined) throw Error('Unsupported model hierarchy');
      if (!meshCache.has(node.mesh)) {
        meshCache.set(node.mesh,asset.meshes[node.mesh].primitives.map(primitive => {
          if ((primitive.mode ?? 4) !== 4) throw Error('Expected triangle mesh');
          const vao = gl.createVertexArray();
          gl.bindVertexArray(vao);
          for (const [location, key] of ['POSITION','NORMAL'].entries()) {
            const { accessor, stride, offset } = bind(primitive.attributes[key],gl.ARRAY_BUFFER);
            gl.vertexAttribPointer(location,3,accessor.componentType,false,stride,offset);
            gl.enableVertexAttribArray(location);
          }
          const { accessor, offset } = bind(primitive.indices,gl.ELEMENT_ARRAY_BUFFER);
          const material = asset.materials[primitive.material];
          const pbr = material.pbrMetallicRoughness;
          return { vao, count: accessor.count, type: accessor.componentType, offset,
            color: pbr.baseColorFactor || [1,1,1,1],
            transparent: material.alphaMode === 'BLEND',
            finish: [pbr.metallicFactor ?? 1,pbr.roughnessFactor ?? 1] };
        }));
      }
      return meshCache.get(node.mesh).map(mesh => ({ ...mesh, model: transform(node) }));
    });
    return geometry.sort((first, second) => Number(first.transparent) - Number(second.transparent));
  }


const groupOf=row=>clean(getField(row,'GROUP')).replace(/\s*-\s*OK$/i,'').trim();
const owned=new Map();
// One quick check per part number (remembered), so the badge and the photo window agree.
function ownModel(row){
  const group=groupOf(row).toUpperCase(),code=clean(getField(row,'CODE','PART NUMBER','PART NO'));
  if(!group||!code)return Promise.resolve(null);
  const key=group+'|'+code;
  if(!owned.has(key)){
    const file='assets/3d/'+encodeURIComponent(group)+'/'+encodeURIComponent(code)+'.glb';
    owned.set(key,fetch(file,{method:'HEAD'}).then(r=>r.ok?{file}:null,()=>null));
  }
  return owned.get(key);
}
const known=row=>{const key=groupOf(row).toUpperCase()+'|'+clean(getField(row,'CODE','PART NUMBER','PART NO'));return owned.has(key)};

// "360°" badge on the small picture in the table, so people notice 3D is there.
function badge(button){
  if(button.querySelector('.v3d-badge'))return;
  const b=document.createElement('span');b.className='v3d-badge';b.textContent='360°';b.title='360° 3D view available';
  button.appendChild(b);
}
const watcher='IntersectionObserver' in window?new IntersectionObserver(entries=>entries.forEach(e=>{
  if(!e.isIntersecting)return;watcher.unobserve(e.target);
  const row=allData[Number(e.target.dataset.rowIndex)];
  if(row)ownModel(row).then(own=>{if(own)badge(e.target)});
}),{rootMargin:'200px'}):null;
let pending=0;
function mark(){
  pending=0;
  document.querySelectorAll('#priceTable tbody .view-image-btn:not([data-v3d])').forEach(button=>{
    const row=allData[Number(button.dataset.rowIndex)];
    if(!row)return;
    button.dataset.v3d='1';
    if(modelFor(row))badge(button);
    else if(watcher)watcher.observe(button);
  });
}
function watchTable(){
  const body=document.querySelector('#priceTable tbody');
  if(!body)return;
  new MutationObserver(()=>{if(!pending)pending=setTimeout(mark,120)}).observe(body,{childList:true});
  mark();
}
function modelFor(row){
  const group=groupOf(row);
  const name=clean(getField(row,'PRODUCT NAME','DESCRIPTION'))+' '+clean(getField(row,'CATAGORIES','CATEGORIES'));
  return MODELS.find(m=>m.group.test(group)&&m.name.test(name))||null;
}

let three3d=false;
let box,tabs,canvas,note,gl,program,uniform,current=null,geometry=null,frame=0,last=0,resumeAt=0;
const files=new Map(),meshes=new Map(),pointers=new Map();
const view={yaw:.26,pitch:.17,zoom:1};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const shown=()=>box&&!box.hidden&&$('#imageModal').classList.contains('open');

function draw(){
  const dpr=Math.min(devicePixelRatio||1,2);
  const width=Math.max(1,Math.round(canvas.clientWidth*dpr)),height=Math.max(1,Math.round(canvas.clientHeight*dpr));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  gl.viewport(0,0,width,height);
  const cy=Math.cos(view.yaw),sy=Math.sin(view.yaw),cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
  const scale=Math.min(width,height)*.8*view.zoom;
  gl.uniformMatrix3fv(uniform.cameraBasis,false,[cy,-sy*sp,sy*cp,0,cp,sp,-sy,-cy*sp,cy*cp]);
  gl.uniform3f(uniform.framing,scale/width,scale/height,.36);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  for(const p of geometry){
    if(p.transparent){gl.enable(gl.BLEND);gl.depthMask(false);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)}
    gl.bindVertexArray(p.vao);
    gl.uniformMatrix4fv(uniform.model,false,p.model);
    gl.uniform4fv(uniform.baseColor,p.color);
    gl.uniform2fv(uniform.finish,p.finish);
    gl.drawElements(gl.TRIANGLES,p.count,p.type,p.offset);
  }
  gl.disable(gl.BLEND);gl.depthMask(true);
}
function tick(now){
  frame=0;
  if(!shown()||!geometry)return;
  if(!pointers.size&&now>=resumeAt&&last)view.yaw+=(now-last)*Math.PI*2/14000;
  last=now;draw();
  frame=requestAnimationFrame(tick);
}
function run(){last=0;if(!frame)frame=requestAnimationFrame(tick)}

function setup(){
  if(gl)return true;
  gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)return false;
  program=programFor(gl);
  uniform=Object.fromEntries(['model','cameraBasis','framing','baseColor','finish'].map(n=>[n,gl.getUniformLocation(program,n)]));
  gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
  return true;
}
async function load(model){
  geometry=null;note.textContent='3D load ho raha hai…';
  try{
    if(!setup())throw new Error('WebGL2 not available');
    if(!meshes.has(model.file)){
      if(!files.has(model.file))files.set(model.file,fetch(model.file).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()}));
      const bytes=await files.get(model.file);
      if(!meshes.has(model.file))meshes.set(model.file,loadMesh(gl,bytes));
    }
    if(current!==model)return;
    geometry=meshes.get(model.file);
    note.textContent='Ungli ya mouse se ghumaiye · 3D sirf samajhne ke liye hai, asli part ka size/shape alag ho sakta hai';
    run();
  }catch(error){
    files.delete(model.file);console.warn('3D view:',error);
    note.textContent='Is phone/browser me 3D nahi chal paya.';
  }
}

function mode(three){
  const card=$('#imageModal .image-modal-card');
  card.classList.toggle('show-3d',three);
  box.hidden=!three;
  tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.mode==='3d')===three)));
  if(three){tabs.querySelector('[data-mode="3d"]').classList.add('seen');load(current)}
}
function build(){
  const card=$('#imageModal .image-modal-card'),stage=card.querySelector('.image-stage');
  tabs=document.createElement('div');tabs.className='v3d-tabs';
  tabs.innerHTML='<button type="button" data-mode="photo">Photo</button><button type="button" data-mode="3d">360° 3D <i>NEW</i></button>';
  box=document.createElement('div');box.className='v3d-box';
  box.innerHTML='<canvas aria-label="360 degree product view"></canvas><small></small>';
  stage.before(tabs);stage.after(box);
  canvas=box.querySelector('canvas');note=box.querySelector('small');
  tabs.onclick=e=>{const b=e.target.closest('button');if(b)mode(b.dataset.mode==='3d')};

  const gap=()=>{const [a,b]=pointers.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0};
  const zoom=f=>{view.zoom=clamp(view.zoom*f,.65,2.6)};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})};
  canvas.onpointermove=e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const before=gap();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(before)zoom(gap()/before);
    else{view.yaw-=(e.clientX-old.x)*.009;view.pitch=clamp(view.pitch+(e.clientY-old.y)*.009,-1.57,1.57)}
  };
  canvas.onpointerup=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);resumeAt=performance.now()+4000};
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.1:1/1.1)},{passive:false});

  // Swipe the photo sideways to reach the 3D view.
  let start=null;
  stage.addEventListener('touchstart',e=>{start=current&&e.touches.length===1?e.touches[0].clientX:null},{passive:true});
  stage.addEventListener('touchend',e=>{if(start!==null&&Math.abs(e.changedTouches[0].clientX-start)>60)mode(true);start=null},{passive:true});
}
function install(){
  const base=openProductImage;
  let opened=0;
  openProductImage=function(row){
    base(row);
    if(!box)build();
    const ticket=++opened;
    const use=model=>{
      current=model;tabs.hidden=!model;
      if(model&&!three3d)tabs.querySelector('[data-mode="3d"]').classList.remove('seen');
      // No photo uploaded yet: go straight to 3D.
      mode(!!model&&!window.RAJ_V200?.imageInfo(row));
    };
    pointers.clear();Object.assign(view,{yaw:.26,pitch:.17,zoom:1});
    use(modelFor(row));
    ownModel(row).then(own=>{if(own&&ticket===opened)use(own)});
  };
}
// v200 replaces openProductImage just after DOMContentLoaded, so wrap it after the page has loaded.
function start(){install();watchTable()}
if(document.readyState==='complete')setTimeout(start,0);else window.addEventListener('load',()=>setTimeout(start,0),{once:true});
})();
