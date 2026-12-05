# scripts/nghiem-chung/bo-dong-chet.py — BỎ các dòng bản mệnh mà câu engine làm căn cứ không còn (PR #1320: 61 nhãn
# Nô Bộc → Thiên Di). Đầu vào: <dir>/ma-chet.json của doi-ma-ref.py (mã chết = câu cũ không còn nguyên văn ở cùng cung).
# Dòng mất HẾT mã ⇒ xoá dòng (engine không còn sinh câu đó cho người này ⇒ giữ là chấm theo nhãn sai). Dòng còn mã
# khác ⇒ chỉ bỏ mã chết. Xoá hẳn (không lọc lúc đọc) vì mã dời sang câu KHÁC vẫn "tồn tại" — lúc đọc không phân biệt được,
# và tỷ lệ/ngưỡng index tính sẵn offline ở manifest.json. Bản cũ còn trong git.
#   python3 scripts/nghiem-chung/bo-dong-chet.py --dump <dir> [--write]   → rồi npx tsx scripts/nghiem-chung/manifest.ts
import json,gzip,os,sys,collections
S=sys.argv[sys.argv.index('--dump')+1] if '--dump' in sys.argv else '.'; D='data/nghiem-chung/ho-so'
chet=collections.defaultdict(set)
for x in json.load(open(S+'/ma-chet.json')): chet[x['slug']].add((int(x['dong'].split('.')[1]),x['ma']))
def dem(rows):
    k=sum(r['ketLuan']=='khop' for r in rows); m=sum(r['ketLuan']=='mot-phan' for r in rows); t=sum(r['ketLuan']=='truot' for r in rows)
    return k,m,t
st=collections.Counter(); ag={'truoc':[0,0,0],'sau':[0,0,0]}; mong=[]; doiTyLe=0; tl=[]
for f in sorted(os.listdir(D)):
    p=D+'/'+f; RAW=gzip.open(p).read().decode(); h=json.loads(RAW); s=h['slug']
    a=dem(h['banMenh']); ag['truoc']=[x+y for x,y in zip(ag['truoc'],a)]
    if s in chet:
        moi=[]
        for i,r in enumerate(h['banMenh']):
            refs=[m for m in r.get('laSoRef',[]) if (i,m) not in chet[s]]
            if not refs and r.get('laSoRef'): st['dong-xoa-'+r['ketLuan']]+=1; continue
            if len(refs)<len(r.get('laSoRef',[])): st['dong-bot-ma']+=1; r['laSoRef']=refs
            moi.append(r)
        h['banMenh']=moi; st['hoso']+=1
        if '--write' in sys.argv:
            open(p,'wb').write(gzip.compress((json.dumps(h,ensure_ascii=False,separators=(',',':'))+RAW[len(RAW.rstrip()):]).encode(),compresslevel=9,mtime=0))
    b=dem(h['banMenh']); ag['sau']=[x+y for x,y in zip(ag['sau'],b)]
    ty=lambda c:round((c[0]+c[1])*100/sum(c)) if sum(c) else None
    if ty(a)!=ty(b): doiTyLe+=1; tl.append((s,ty(a),ty(b)))
    if sum(b)<5: mong.append((s,sum(a),sum(b)))
pc=lambda c:round((c[0]+c[1])*100/sum(c),1)
print(dict(st)); print('BM gop truoc',ag['truoc'],pc(ag['truoc']),'% · sau',ag['sau'],pc(ag['sau']),'%')
print('ho so doi ty le',doiTyLe,'· con <5 dong da cham',len(mong))
d=[b-a for _,a,b in tl if a is not None and b is not None]; print('chenh ty le TB',round(sum(d)/len(d),1) if d else 0,'min',min(d) if d else 0,'max',max(d) if d else 0)
json.dump({'mong':mong,'tyle':tl},open(S+'/bo-dong-bao.json','w'),ensure_ascii=False)
