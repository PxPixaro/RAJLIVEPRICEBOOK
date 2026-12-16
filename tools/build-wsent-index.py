#!/usr/bin/env python3
"""Build a public, minimal product lookup from the current Pricebook Excel."""
import hashlib, json, re, csv, io, sys
from functools import lru_cache
from collections import defaultdict
from pathlib import Path
from urllib.parse import quote, urlparse, unquote
from openpyxl import load_workbook
from PIL import Image, ImageOps, UnidentifiedImageError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_wsent_search import write_search  # V9 keyword search index for the WhatsApp worker
SOURCE = ROOT / 'data/price-book.xlsx'
OUT = ROOT / 'data/wsent-index'
BASE = 'https://pricebook.rajagencies.info/'

def txt(v):
    return '' if v is None else str(v).strip()

def norm(v):
    return re.sub(r'[^A-Z0-9]', '', txt(v).upper())

def image_url(raw, group):
    raw = txt(raw).replace('\u00a0', ' ').strip()
    if raw in ('', '0'): return ''
    if raw.startswith('assets/'):
        return BASE + quote(raw, safe='/')
    if raw.startswith(('http://', 'https://')):
        u = urlparse(raw)
        return raw if u.scheme == 'https' and u.hostname == 'pricebook.rajagencies.info' else ''
    file = re.split(r'[\\/]', raw)[-1]
    if not re.search(r'\.(webp|png|jpe?g)$', file, re.I): file += '.webp'
    group = re.sub(r'\s*-\s*OK$', '', group, flags=re.I).strip().upper()
    if not group or group in ('.', '..') or file in ('.', '..'): return ''
    return BASE + 'assets/Products%20Images/' + quote(group, safe='') + '/' + quote(file, safe='')

# Customer-facing catalogue columns only. No stock, internal flag, customer,
# cost, margin, discount, or account data. RATE and MRP are the displayed Excel fields.
FIELDS = {
    'sub_group': ('SUB GROUP',), 'gst': ('GST',), 'rate': ('RATE',), 'mrp': ('MRP',),
    'std_pkg': ('STD PKG',), 'pkg_size': ('PKG SIZE',), 'segment': ('SEGMENT',),
    'vehicle': ('VEHICLE',), 'model': ('MODEL',), 'category': ('CATAGORIES','CATEGORIES'),
    'oem': ('OE. PART NO.',), 'cross_ref': ('CROSS REFERNCE NO.','CROSS REFERENCE NO.'),
    'variant': ('VARIANT',), 'alternate': ('ALTERNATE PART NUMBER',),
}
PAGE_SIZE = 10
PHOTO_BASE = 'https://raw.githubusercontent.com/PxPixaro/RAJLIVEPRICEBOOK/main/data/wsent-index/v5/photos/'
PACK_INDEX = ROOT/'js/catalog-pack-index-v123.js'
SPEC_COLUMNS = ('DAIPL PART NO.','DIA','RATIO','GAJRA','NDB','EVREST','CRT PKG','CONTENT','EAN','IC','SPLINES','HOLE','WINGS','GRADE','PLANT','F/R','SIZE','SIZE MM','SIZE INCH','THICKNESS MM','WIDTH MM','PERFORATED','SS CLAMP','BOX QTY','PANA NO.','PACK','API GRADE','RANGE','RANGE K.M','RANGE (HR)','CLUTCH DIA','NO. OF TEETH','COMPITATOR','COMPANY PART NUMBER','COMPETITOR PART NUMBER','RELATED CODE')

def local_asset(path):
    path = (ROOT / unquote(path)).resolve()
    assets = (ROOT/'assets').resolve()
    return path if path.is_relative_to(assets) and path.is_file() else None

@lru_cache(maxsize=1)
def packs():
    if not PACK_INDEX.exists(): return {}
    s=PACK_INDEX.read_text(encoding='utf-8')
    m=re.search(r'window\.RAJ_CATALOG_PACK_INDEX_V123\s*=\s*',s)
    if not m: raise ValueError('Catalogue pack index format changed')
    return json.JSONDecoder().raw_decode(s[m.end():])[0]

@lru_cache(maxsize=6)
def pack_bytes(path):
    return path.read_bytes()

@lru_cache(maxsize=50000)
def make_photo(image,group,code):
    # Use the same name/group mapping as v200.js; packed JPEGs often exist even when the WebP path does not.
    if not image: return ''
    url=urlparse(image)
    if url.scheme!='https' or url.hostname!='pricebook.rajagencies.info': return ''
    rel=unquote(url.path).lstrip('/')
    group_key=norm(re.sub(r'\s*-\s*OK$', '',group,flags=re.I))
    pack=packs().get(group_key) or (packs().get('ALIED') if group_key=='ALLIED' else None)
    blob=None
    if pack:
        name=norm(Path(rel).stem)
        entry=pack.get('images',{}).get(name) or pack.get('images',{}).get(norm(code))
        f=local_asset(pack.get('file',''))
        if f and isinstance(entry,list) and len(entry)>=2:
            start,length=entry[:2]
            if isinstance(start,int) and isinstance(length,int) and 0<=start and 0<length<=5*1024*1024 and start+length<=f.stat().st_size:
                blob=pack_bytes(f)[start:start+length]
    direct=local_asset(rel)
    for candidate in (blob, direct):
        if not candidate: continue
        try:
            with Image.open(io.BytesIO(candidate) if isinstance(candidate,bytes) else candidate) as im:
                im=ImageOps.exif_transpose(im)
                im.thumbnail((1000,1000),Image.Resampling.LANCZOS)
                if 'A' in im.getbands() or 'transparency' in im.info:
                    rgba=im.convert('RGBA'); bg=Image.new('RGB',rgba.size,'white'); bg.paste(rgba,mask=rgba.getchannel('A')); im=bg
                else: im=im.convert('RGB')
                out=io.BytesIO(); im.save(out,'JPEG',quality=86,optimize=True); jpg=out.getvalue()
            if len(jpg)>5*1024*1024: continue
            name=hashlib.sha256(jpg).hexdigest()[:32]+'.jpg'
            path=OUT/'v5'/'photos'/name
            path.parent.mkdir(parents=True,exist_ok=True)
            if not path.exists(): path.write_bytes(jpg)
            return PHOTO_BASE+name
        except (OSError,ValueError,Image.DecompressionBombError): continue
    return ''


def display(v):
    v=txt(v)
    return '' if re.fullmatch(r'[-+]?0+(?:\.0+)?%?',v.replace(',','')) else v

def csv_cell(v):
    v=txt(v)
    # Protect spreadsheet viewers against formula injection from catalogue text.
    return "'"+v if v.lstrip().startswith(('=','+','-','@')) else v

def aliases(item):
    # Accept the displayed brand+code and a manufacturer reference explicitly
    # written at the beginning of the description (e.g. Kbx-525 -> KBX525).
    # Never infer an arbitrary numeric suffix from an unrelated part number.
    brand=norm(item['group']); code=norm(item['code'])
    keys=set()
    if brand and code and not code.startswith(brand): keys.add(brand+code)
    description=item['product'].upper()
    if brand and re.fullmatch(r'[A-Z0-9]+',brand):
        m=re.match(r'^\s*'+re.escape(brand)+r'[ ._/-]*(\d+[A-Z0-9]*(?:[-/]\d+[A-Z0-9]*)?)(?=\s|$|[,(])',description)
        if m: keys.add(brand+norm(m.group(1)))
    return {k for k in keys if k!=code and len(k)<=64}

def write_v5(buckets, source_sha):
    target=OUT/'v5'
    target.mkdir(parents=True,exist_ok=True)
    brand_dir=target/'brands'; brand_dir.mkdir(exist_ok=True)
    for f in brand_dir.iterdir():
        if f.is_file() and f.suffix in ('.json','.csv'): f.unlink()
    brands=defaultdict(list)
    search={h:{k:list(v) for k,v in b.items()} for h,b in buckets.items()}
    for data in buckets.values():
        for items in data.values():
            for item in items:
                key=norm(item['group'])
                if key and len(key)<=64: brands[key].append(item)
                for alias in aliases(item):
                    h=hashlib.sha256(alias.encode()).hexdigest()[:2]
                    matches=search.setdefault(h,{}).setdefault(alias,[])
                    if item not in matches: matches.append(item)
    for n in range(256):
        h=f'{n:02x}'
        (target/(h+'.json')).write_text(json.dumps({'schema':2,'records':search.get(h,{})},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    names=[]
    csv_keys=['group','sub_group','code','product','unit','gst','rate','mrp','std_pkg','pkg_size','segment','vehicle','model','category','oem','cross_ref','variant','alternate','image','photo','specs']
    for key, items in sorted(brands.items()):
        items.sort(key=lambda x:(str(x['code']).casefold(),str(x['product']).casefold()))
        pages=(len(items)+PAGE_SIZE-1)//PAGE_SIZE
        title=items[0]['group']
        names.append({'key':key,'name':title,'count':len(items),'pages':pages})
        for page in range(1,pages+1):
            obj={'schema':2,'brand':title,'count':len(items),'page':page,'pages':pages,'records':items[(page-1)*PAGE_SIZE:page*PAGE_SIZE]}
            (brand_dir/f'{key}-{page}.json').write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
        with (brand_dir/f'{key}.csv').open('w',encoding='utf-8-sig',newline='') as fp:
            w=csv.writer(fp);w.writerow([k.upper() for k in csv_keys]);w.writerows([[csv_cell(json.dumps(x[k],ensure_ascii=False) if k=='specs' and x.get(k) else x.get(k,'')) for k in csv_keys] for x in items])
    (target/'brands.json').write_text(json.dumps({'schema':2,'brands':names},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (target/'manifest.json').write_text(json.dumps({'schema':2,'source_sha256':source_sha,'products':sum(len(a) for b in buckets.values() for a in b.values()),'brands':len(names),'products_with_photo':sum(bool(x.get('photo')) for b in buckets.values() for a in b.values() for x in a)}),encoding='utf-8')
    # V9: keyword search index (customer-visible catalogue fields only) -> data/wsent-index/v5/search/
    write_search(target,[x for b in buckets.values() for a in b.values() for x in a],source_sha)
    used={x['photo'].rsplit('/',1)[-1] for b in buckets.values() for a in b.values() for x in a if x.get('photo')}
    for p in (target/'photos').glob('*.jpg'):
        if p.name not in used: p.unlink()

def main():
    wb = load_workbook(SOURCE, read_only=True, data_only=True)
    rows = wb.worksheets[0].iter_rows(values_only=True)
    headers = [re.sub(r'\s+', ' ', txt(v).upper()) for v in next(rows)]
    cols = {h: i for i,h in reversed(list(enumerate(headers)))}
    def get(row, *names):
        for n in names:
            if n in cols and cols[n] < len(row):
                v = txt(row[cols[n]])
                if v: return v
        return ''
    if not any(x in cols for x in ('CODE','PART NUMBER','PART NO')): raise ValueError('Part number column missing')
    if not any(x in cols for x in ('PRODUCT NAME','DESCRIPTION')): raise ValueError('Product name column missing')
    if not {'RATE','MRP'}.issubset(cols): raise ValueError('RATE or MRP column missing')
    buckets = {}
    count = 0
    v5_buckets = {}
    for row in rows:
        code = get(row,'CODE','PART NUMBER','PART NO')
        key = norm(code)
        if not key or not re.search(r'\d', key) or len(key)>64 or key=='0': continue
        group = get(row,'GROUP')
        item = {'code': code, 'product': get(row,'PRODUCT NAME','DESCRIPTION'), 'group':group,
                'unit':get(row,'UNIT','UOM'), 'image': image_url(get(row,'IMAGES','IMAGE','IMAGE FILE','IMAGE NAME','PRODUCT IMAGE'),group)}
        # Keep legacy V4 public index unchanged; V5 has an explicit customer-facing allowlist.
        h = hashlib.sha256(key.encode()).hexdigest()[:2]
        records = buckets.setdefault(h, {}).setdefault(key, [])
        if item not in records: records.append(item); count += 1
        enriched={**item,**{name:display(get(row,*aliases)) for name,aliases in FIELDS.items()}}
        enriched['specs']={n:v for n in SPEC_COLUMNS if (v:=display(get(row,n)))}
        enriched['photo']=make_photo(item['image'],group,code)
        v5_records=v5_buckets.setdefault(h,{}).setdefault(key,[])
        if enriched not in v5_records: v5_records.append(enriched)
    wb.close()
    if count == 0: raise ValueError('No products found; refusing to replace index')
    OUT.mkdir(parents=True,exist_ok=True)
    for n in range(256):
        h = f'{n:02x}'
        (OUT / (h+'.json')).write_text(json.dumps(buckets.get(h,{}),ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (OUT/'manifest.json').write_text(json.dumps({'schema':1,'source_sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'products':count}),encoding='utf-8')
    write_v5(v5_buckets,hashlib.sha256(SOURCE.read_bytes()).hexdigest())
    print(f'{count} legacy products indexed; V5 customer-facing rate/MRP and brand catalogue generated.')
    print((OUT/'v5'/'manifest.json').read_text())

if __name__ == '__main__': main()
