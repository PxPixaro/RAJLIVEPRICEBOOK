#!/usr/bin/env python3
"""Customer-facing keyword search index for the WhatsApp worker (V9).

Writes data/wsent-index/v5/search/:
  meta.json            marker + counts (the worker only searches when this exists)
  t/<3 hex>.json       inverted index: token -> sorted product ids (shard = sha256(token)[:3])
  p/<2 hex>.json       product table: id -> [group, code, product, vehicle, model, rate, mrp, unit]
Product id = sha1(group|code|product)[:10], so unchanged products keep identical files between builds
(git only stores shards that really changed). Only customer-visible catalogue fields are indexed.
"""
import hashlib, json, re
from collections import defaultdict
from pathlib import Path

FIELDS = ('group','code','product','sub_group','segment','vehicle','model','category','variant','oem','cross_ref','alternate')
STOP = {'THE','AND','FOR','WITH','OF','IN'}

def skeleton(w):
    # Phonetic consonant skeleton. MUST stay identical to the worker's skeleton() so Hindi/Hinglish/misspelt words can be matched.
    w = re.sub(r'[^A-Z0-9]', '', str(w).upper())
    w = re.sub(r'(.)\1+', r'\1', w)
    w = w.replace('PH','F').replace('CK','K').replace('TCH','CH')
    w = re.sub(r'C(?=[EIY])', 'S', w)
    w = re.sub(r'C(?!H)', 'K', w)
    w = w.replace('Q','K').replace('W','V').replace('X','KS').replace('Z','S')
    w = re.sub(r'(?<=[KGTDBP])H', '', w)
    w = re.sub(r'[AEIOUY]', '', w)
    return re.sub(r'(.)\1+', r'\1', w)

def product_id(item):
    return hashlib.sha1(f"{item.get('group','')}|{item.get('code','')}|{item.get('product','')}".encode('utf-8')).hexdigest()[:10]

def stem(w):
    return w[:-1] if len(w) > 3 and w.endswith('S') else w

# Abbreviations whose letters are too short to be indexed (single letters are dropped): add the full words as extra tokens.
GUARD_WP = re.compile(r'\b(?:NUT|BOLT|WASHER|SCREW|STUD|PLAIN)\b')
PHRASES = [
    (re.compile(r'\bW\s*[/.]\s*PUMP\b'), ('WATER',)),
    (re.compile(r'\bW\s*[/.]\s*P\b'), ('WATER', 'PUMP')),          # W/P, W.P.  (skipped for nut/bolt/washer lines)
    (re.compile(r'\bG\s*[/.]\s*BOX\b'), ('GEAR', 'GEARBOX')),
    (re.compile(r'\bGEAR\s*BOX\b'), ('GEARBOX',)),
    (re.compile(r'\bF\s*[/.]\s*WH(?:EE)?L\b|\bFLY\s*WHEEL\b'), ('FLY', 'FLYWHEEL')),
    (re.compile(r'\bGAS\s*[/.]\s*SET\b'), ('GASKET',)),
]
JOIN = re.compile(r'\b([A-Z]{1,3})\s*-\s*(\d+[A-Z0-9]*)\b')   # EP-140 -> EP140, CF-4 -> CF4, T-120 -> T120

UNIT_JOIN = re.compile(r'\b(\d+)\s*(MM|CM|INCH|LTR|LTRS|KG|TON|AMP|HP|KW|DIA)\b')   # 12 MM -> 12MM, 5 LTR -> 5LTR

def extra_tokens(item):
    text = ' '.join(str(item.get(k) or '') for k in FIELDS).upper()
    out = set()
    for rx, add in PHRASES:
        if rx.search(text) and not (add == ('WATER', 'PUMP') and GUARD_WP.search(text)):
            out.update(add)
    for m in JOIN.finditer(text):
        out.add(m.group(1) + m.group(2))
    for m in UNIT_JOIN.finditer(text):
        out.add(m.group(1) + m.group(2))
    return out

def tokens_of(item):
    out = set()
    for k in FIELDS:
        for w in re.split(r'[^A-Z0-9]+', str(item.get(k) or '').upper()):
            if len(w) >= 2 and w not in STOP:
                out.add(stem(w))
    out |= extra_tokens(item)
    code = re.sub(r'[^A-Z0-9]', '', str(item.get('code') or '').upper())
    if len(code) >= 2: out.add(code)          # joined part number, e.g. AT-10MM -> AT10MM
    return out

def write_search(v5_dir, items, source_sha):
    root = Path(v5_dir) / 'search'
    for sub in ('t', 'p', 'k'):
        d = root / sub
        d.mkdir(parents=True, exist_ok=True)
        for f in d.glob('*.json'): f.unlink()
    post = defaultdict(set); table = defaultdict(dict); seen = set()
    for item in items:
        pid = product_id(item)
        if pid in seen: continue
        seen.add(pid)
        for t in tokens_of(item): post[t].add(pid)
        table[pid[:2]][pid] = [str(item.get(k) or '')[:120] for k in ('group','code','product','vehicle','model','rate','mrp','unit','category')]
    shards = defaultdict(dict)
    for t, ids in post.items():
        shards[hashlib.sha256(t.encode()).hexdigest()[:3]][t] = sorted(ids)
    for h, d in shards.items():
        (root/'t'/f'{h}.json').write_text(json.dumps({'schema':1,'t':d}, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    for h, d in table.items():
        (root/'p'/f'{h}.json').write_text(json.dumps({'schema':1,'p':d}, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    # Phonetic index: skeleton -> up to 4 most common real tokens (by number of products).
    phon = defaultdict(list)
    for t, ids in post.items():
        if re.fullmatch(r'[0-9]+', t): continue
        k = skeleton(t)
        if k: phon[k].append((len(ids), t))
    kshards = defaultdict(dict)
    for k, lst in phon.items():
        lst.sort(key=lambda x: (-x[0], x[1]))
        kshards[hashlib.sha256(k.encode()).hexdigest()[:2]][k] = [t for _, t in lst[:4]]
    for h, d in kshards.items():
        (root/'k'/f'{h}.json').write_text(json.dumps({'schema':1,'k':d}, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
    (root/'meta.json').write_text(json.dumps({'schema':2,'source_sha256':source_sha,'products':len(seen),'tokens':len(post),'token_shards':len(shards)}), encoding='utf-8')
    return len(seen), len(post)
