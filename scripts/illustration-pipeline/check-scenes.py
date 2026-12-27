#!/usr/bin/env python3
import json, sys, re, glob, os

def cjk_len(s):
    # count Chinese chars + treat as length
    return len(s)

def check(path):
    bad = 0
    n = 0
    seen = set()
    for i, line in enumerate(open(path, encoding='utf-8'), 1):
        line = line.strip()
        if not line:
            continue
        try:
            o = json.loads(line)
        except Exception as e:
            print(f'{path}:{i} JSON PARSE FAIL: {e}')
            bad += 1
            continue
        n += 1
        key = (o.get('book'), o.get('chapter'))
        if key in seen:
            print(f'{path}:{i} DUPLICATE {key}')
            bad += 1
        seen.add(key)
        for f in ('book','chapter','title','scene','chk','refs'):
            if f not in o or not str(o.get(f)).strip():
                print(f'{path}:{i} MISSING FIELD {f}')
                bad += 1
        sc = o.get('scene','')
        words = len(sc.split())
        if not (60 <= words <= 70):
            print(f'{path}:{i} PSA {o.get("chapter")} scene words={words}')
            bad += 1
        t = o.get('title','')
        if len(t) > 10:
            print(f'{path}:{i} TITLE too long {len(t)}: {t}')
            bad += 1
        ck = o.get('chk','')
        if not (20 <= len(ck) <= 30):
            print(f'{path}:{i} CHK len={len(ck)}: {ck}')
            bad += 1
        if '；' not in ck:
            print(f'{path}:{i} CHK missing separator')
            bad += 1
        r = o.get('refs','')
        if not re.match(r'^[\u4e00-\u9fa5]+\s\d+:\d+(-\d+)?$', r):
            print(f'{path}:{i} REFS format: {r}')
            bad += 1
    print(f'--- {path}: {n} lines, {bad} issues')
    return bad

if __name__ == '__main__':
    paths = sys.argv[1:]
    if not paths:
        paths = sorted(glob.glob('/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/scenes1-part*.jsonl'))
    total = 0
    for p in paths:
        total += check(p)
    print('TOTAL ISSUES:', total)
