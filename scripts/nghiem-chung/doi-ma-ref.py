# scripts/nghiem-chung/doi-ma-ref.py — dời mã laSoRef (C.<cung>.y<i>/cc<i>) khi engine đổi THỨ TỰ câu trong cung:
# câu cũ còn NGUYÊN VĂN ở chỉ số khác của CÙNG cung ⇒ trỏ sang chỉ số mới. Câu không còn (vd 61 nhãn Nô Bộc
# PR #1320 dời về chương Thiên Di) thì KHÔNG sửa — liệt kê ở <dir>/ma-chet.json để quyết định (xoá dòng/chấm lại).
#   (cũ)  cd <repo origin/main> && npx tsx scripts/nghiem-chung/dump-ref.ts data/nghiem-chung/ho-so > <dir>/rcu.jsonl
#   (mới) npx tsx scripts/nghiem-chung/dump-ref.ts data/nghiem-chung/ho-so > <dir>/rmoi.jsonl
#   python3 scripts/nghiem-chung/doi-ma-ref.py --dump <dir> [--write]
import json,collections,re,gzip,os,sys
S=sys.argv[sys.argv.index('--dump')+1] if '--dump' in sys.argv else '.'; D='data/nghiem-chung/ho-so'
CU={j['slug']:j for j in map(json.loads,open(S+'/rcu.jsonl'))}; MO={j['slug']:j for j in map(json.loads,open(S+'/rmoi.jsonl'))}
st=collections.Counter(); chet=[]
pre=lambda k:k.rsplit('.',1)[0]
for f in sorted(os.listdir(D)):
    p=D+'/'+f; RAW=gzip.open(p).read().decode(); h=json.loads(RAW); a=CU[h['slug']]; b=MO[h['slug']]; doi=False
    for sec in ['banMenh','daiVan','namMoc']:
        for i,r in enumerate(h[sec]):
            refs=r.get('laSoRef') or []
            for j,k in enumerate(refs):
                t=a['r'].get(k); n=b['r'].get(k)
                if k.startswith('N') or k.endswith('.diem') or t==n: continue
                moved=[kk for kk,vv in b['all'].items() if vv==t and pre(kk)==pre(k) and kk not in refs]
                if len(moved)==1: refs[j]=moved[0]; st['doi-ma']+=1; doi=True
                else:
                    st['chet-khac-cung' if any(vv==t for vv in b['all'].values()) else 'chet']+=1
                    chet.append({'slug':h['slug'],'dong':f'{sec}.{i}','ma':k,'ketLuan':r['ketLuan'],'cauCu':t,'cauMoiCungMa':n})
    if doi and '--write' in sys.argv:
        open(p,'wb').write(gzip.compress((json.dumps(h,ensure_ascii=False,separators=(',',':'))+RAW[len(RAW.rstrip()):]).encode(),compresslevel=9,mtime=0))
print(dict(st), 'hoso-co-ma-chet', len({c['slug'] for c in chet}))
json.dump(chet,open(S+'/ma-chet.json','w'),ensure_ascii=False,indent=0)
