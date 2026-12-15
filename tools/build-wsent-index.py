#!/usr/bin/env python3
"""Build a public, minimal product lookup from the current Pricebook Excel."""
import hashlib, json, re
from pathlib import Path
from urllib.parse import quote, urlparse
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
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
    buckets = {}
    count = 0
    for row in rows:
        code = get(row,'CODE','PART NUMBER','PART NO')
        key = norm(code)
        if not key or not re.search(r'\d', key) or len(key)>64 or key=='0': continue
        group = get(row,'GROUP')
        item = {'code': code, 'product': get(row,'PRODUCT NAME','DESCRIPTION'), 'group':group,
                'unit':get(row,'UNIT','UOM'), 'image': image_url(get(row,'IMAGES','IMAGE','IMAGE FILE','IMAGE NAME','PRODUCT IMAGE'),group)}
        # Do not publish RATE, MRP, GST, customer or stock data in this test index.
        h = hashlib.sha256(key.encode()).hexdigest()[:2]
        records = buckets.setdefault(h, {}).setdefault(key, [])
        if item not in records: records.append(item); count += 1
    wb.close()
    if count == 0: raise ValueError('No products found; refusing to replace index')
    OUT.mkdir(parents=True,exist_ok=True)
    for n in range(256):
        h = f'{n:02x}'
        (OUT / (h+'.json')).write_text(json.dumps(buckets.get(h,{}),ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (OUT/'manifest.json').write_text(json.dumps({'schema':1,'source_sha256':hashlib.sha256(SOURCE.read_bytes()).hexdigest(),'products':count}),encoding='utf-8')
    print(f'{count} products indexed; no prices exported.')

if __name__ == '__main__': main()
