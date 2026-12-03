# scripts/nghiem-chung/thay-so.py — CHUYỂN văn hồ sơ Nghiệm Chứng từ số engine chép cứng sang mã {DV4.diem}/{C.Mệnh.diem}/
# {DV3.diem@Dần} (lib/nghiem-chung/so-engine.ts). Chạy một lần 2026-12-03 cho data/nghiem-chung/ho-so (PR #1320).
# Định danh số bằng GIÁ TRỊ ở engine ĐÃ SINH hồ sơ (cu.jsonl) + ngữ cảnh (dòng, "đại vận n", năm, tên cung, "giờ X",
# "giờ cạnh"); câu nói KHOẢNG ("4.0–4.3", "đều dưới 3.5") hoặc mơ hồ thì để nguyên (nợ, khoá cóc ở check:ncso).
#   cd <repo origin/main> && npx tsx scripts/nghiem-chung/dump-so.ts data/nghiem-chung/ho-so > <dir>/cu.jsonl
#   npx tsx scripts/nghiem-chung/dump-so.ts data/nghiem-chung/ho-so > <dir>/moi.jsonl
#   python3 scripts/nghiem-chung/thay-so.py --dump <dir> [--write]    → bao.json ở <dir> (lệch, mơ hồ, đổi hạng)
# Kiểm ngược đã chạy: điền mã bằng số CŨ tái tạo đúng văn gốc ở 56.851/56.873 chỗ (22 chỗ văn gốc vốn đã sai số).
import json,gzip,os,re,sys,collections
D='data/nghiem-chung/ho-so'; S=sys.argv[sys.argv.index('--dump')+1] if '--dump' in sys.argv else '.'
WRITE='--write' in sys.argv
CHI=['Tý','Sửu','Dần','Mão','Thìn','Tỵ','Ngọ','Mùi','Thân','Dậu','Tuất','Hợi']
CUNG=['Mệnh','Phụ Mẫu','Phúc Đức','Điền Trạch','Quan Lộc','Nô Bộc','Thiên Di','Tật Ách','Tài Bạch','Tử Tức','Phu Thê','Huynh Đệ']
def load(p): return {j['slug']:j for j in map(json.loads,open(p))}
CU=load(f'{S}/cu.jsonl'); MOI=load(f'{S}/moi.jsonl')
TOK=re.compile(r'(?<![\d.,/:–\-])(\d{1,2})(?:[.,](\d))?(?!\d|[.,]\d)')
UNIT=re.compile(r'^\s*(?:%|triệu|tỷ|nghìn|ngàn|m\b|mét|km|kg|cm|USD|đô|giây|phút|giờ|tuổi|năm|lần|bàn|tháng|ngày|người|triệu|lít|độ)',re.I)
CUNG_RE=re.compile('|'.join(sorted(CUNG,key=len,reverse=True)))
def fields(h):
    for i,r in enumerate(h['banMenh']):
        yield ('bm',i,'laSoNoi'),r; yield ('bm',i,'doiThat'),r
    for i,r in enumerate(h['daiVan']):
        yield ('dv',i,'vi'),r; yield ('dv',i,'doiThat'),r
    for i,r in enumerate(h['namMoc']): yield ('nm',i,'laSoNoi'),r
    if h.get('gioRanhGioi'): yield ('rg',0,'lyDo'),h['gioRanhGioi']; yield ('rg',0,'ketLuan'),h['gioRanhGioi']
    if h.get('gioDoan'):
        yield ('gd',0,'giaiThich'),h['gioDoan']
        for i,b in enumerate(h['gioDoan']['bang']): yield ('gb',i,'lyDo'),b
    for i in range(len(h['ketLuanBienTap'])): yield ('kl',i,None),h['ketLuanBienTap']
    yield ('tl',0,'traLoiNgan'),h
    for i,q in enumerate(h['faq']): yield ('fq',i,'q'),q; yield ('fq',i,'a'),q
def chiOf(g): # giờ đồng hồ → chi (clockToBranch: 23,0→Tý; 1-2→Sửu…)
    return CHI[((g+1)%24)//2]
st=collections.Counter(); khongKhop=[]; mohồ=[]; lech_ex=[]; slugLech=set(); slugDoi=set(); hangLech=[]; ctxEx=[]; dtEx=[]; boEx=[]
for f in sorted(os.listdir(D)):
    p=f'{D}/{f}'; RAW=gzip.open(p).read().decode(); h=json.loads(RAW); TAIL=RAW[len(RAW.rstrip()):]; slug=h['slug']; cu=CU[slug]; moi=MOI[slug]
    ny=int(h['sinh']['ngay'][:4]); main=cu['chi']
    alt=chiOf(h['gioRanhGioi']['gioThay']) if h.get('gioRanhGioi') else None
    for r in h['daiVan']:
        a=cu['bang'][main]['DV'].get(str(r['thuTu'])); b=moi['bang'][main]['DV'].get(str(r['thuTu']))
        if a and b and a[1]!=b[1]: hangLech.append((slug,r['thuTu'],a[:2],b[:2],r['ketLuan']))
    doi=False
    for (kind,i,key),obj in fields(h):
        s=obj[i] if kind=='kl' else obj[key]
        out=[];last=0;changed=False
        for m in TOK.finditer(s):
            v=float(m.group(1)+('.'+m.group(2) if m.group(2) else '')); dec=m.group(2) is not None
            if v>10: continue
            pre=s[max(0,m.start()-90):m.start()]; post=s[m.end():m.end()+12]
            if UNIT.match(post): continue
            if not dec:
                okpre=re.search(r'(?i)điểm(?:\s+[^\s\d]+){0,2}\s+$',pre) and not re.search(r'(?i)đại vận\s*$',pre)
                okpost=re.match(r'\s*/\s*10\b(?!\s*/)',post)
                if not (okpre or okpost): continue
            if re.match(r'\s*(?:trên|/)\s*(?!10\b)\d+(?![.,]\d)\b',post): st['bo-thang-khac']+=1; boEx.append((slug,kind,key,s[max(0,m.start()-40):m.end()+12])); continue
            DIEM=re.search(r'(?i)(?:điểm|mức)(?:\s+[^\s\d]+){0,2}\s+$',pre) or re.match(r'\s*/\s*10\b(?!\s*/)',post)
            CHART=re.search(r'(?i)cung|đại vận|vận|lá số|hạng|chấm|khá|vừa|xấu|tốt|trung bình|thấp|cao|Mệnh|giờ (?:Tý|Sửu|Dần|Mão|Thìn|Tỵ|Ngọ|Mùi|Thân|Dậu|Tuất|Hợi)|'+CUNG_RE.pattern,re.split(r'[.;!?]\s',pre)[-1])
            if re.match(r'\s*/\s*\d{1,2}\s*/',post) or re.search(r'(?i)ngày\s*$',pre): continue
            if key=='doiThat' and not (DIEM or CHART): st['bo-ngoai-ngu-canh']+=1; boEx.append((slug,kind,key,s[max(0,m.start()-60):m.end()+12])); continue
            st['token']+=1
            seg=re.split(r'[.;!?]\s',pre)[-1]
            # biểu đồ
            charts=[main]; ch_hint={}
            if kind=='gb': charts=[obj['gio']]; ch_hint[obj['gio']]=5
            else:
                if alt: charts.append(alt)
                if h.get('gioDoan'): charts=list(cu['bang'].keys())
                mm=list(re.finditer(r'(?i)giờ\s+('+'|'.join(CHI)+r')\b',seg))
                if mm: ch_hint[mm[-1].group(1)]=5
                if alt and re.search(r'(?i)cạnh',seg) and not re.search(r'(?i)lá số chính|giờ chính',seg[seg.lower().rfind('cạnh'):]): ch_hint[alt]=ch_hint.get(alt,0)+4
                if re.search(r'(?i)lá số chính|giờ chính',seg): ch_hint[main]=ch_hint.get(main,0)+3
            cands=[]
            for chi in charts:
                bg=cu['bang'].get(chi)
                if not bg: continue
                for c,dv in bg['C'].items():
                    if dv is not None and abs(dv-v)<1e-9: cands.append((chi,'C',c))
                for n,x in bg['DV'].items():
                    if x[0] is not None and abs(x[0]-v)<1e-9: cands.append((chi,'DV',n))
            vset=set(cands)
            cands=[(chi,'C',c) for chi in charts if cu['bang'].get(chi) for c in cu['bang'][chi]['C']]+[(chi,'DV',n) for chi in charts if cu['bang'].get(chi) for n,x in cu['bang'][chi]['DV'].items() if x[0] is not None]
            XAPXI=re.search(r'(?i)(?:dưới|trên|khoảng|quanh|tầm|chừng|cỡ|gần)\s*$',pre) or re.match(r'\s*[–-]\s*\d',post)
            def score(c):
                chi,t,q=c; sc=ch_hint.get(chi,0)+(0.5 if chi==main else 0)
                if kind=='bm' and t=='C' and q==h['banMenh'][i]['cung']: sc+=2.5
                if kind=='dv' and t=='DV' and q==str(h['daiVan'][i]['thuTu']) and chi==main: sc+=2.5
                n=list(re.finditer(r'(?i)đại vận\s+(\d{1,2})\b(?!\s*[–-]|\s*tuổi)',seg))
                if n and t=='DV' and n[-1].group(1)==q: sc+=4
                y=list(re.finditer(r'(\d{4})\s*[–-]\s*(\d{2,4})',seg))
                if y and t=='DV':
                    x=cu['bang'][chi]['DV'][q]
                    if int(y[-1].group(1))==ny+x[3]-1: sc+=4
                    elif any(int(z.group(1))==ny+x[3]-1 for z in y[:-1]): sc+=2
                if n and t=='DV' and n[-1].group(1)!=q and any(z.group(1)==q for z in n[:-1]): sc+=2
                cm=list(CUNG_RE.finditer(seg))
                if cm:
                    nm=cm[-1].group(0)
                    if t=='C' and q==nm: sc+=3
                    elif t=='C' and any(z.group(0)==q for z in cm[:-1]): sc+=1.5
                    if t=='DV' and cu['bang'][chi]['DV'][q][2]==nm: sc+=2
                if t=='DV' and re.search(r'(?i)vận',seg): sc+=1
                if t=='C' and re.search(r'(?i)cung',seg): sc+=0.5
                return sc
            allsc=sorted(((score(c),c) for c in cands),reverse=True)
            vsc=[x for x in allsc if x[1] in vset]
            pick=None
            if not XAPXI:
                strong=allsc[0] if (DIEM and key!='doiThat') and allsc[0][0]>=6 and (len(allsc)<2 or allsc[0][0]-allsc[1][0]>=2) else None
                if vsc and (len(vsc)==1 or vsc[0][0]>vsc[1][0]) and (vsc[0][0]>0 or len(vsc)==1) and not (strong and strong[1] not in vset and strong[0]-vsc[0][0]>=3):
                    pick=vsc[0]
                elif strong: pick=strong
            if not pick:
                st['xap-xi' if XAPXI else ('mo-ho' if vset else 'khong-khop')]+=1
                (mohồ if vset else khongKhop).append((slug,kind,s[max(0,m.start()-60):m.end()+10],(vsc or allsc)[:2])); continue
            if pick[1] not in vset: st['khong-khop-theo-ngu-canh']+=1; ctxEx.append((slug,kind,key,s[max(0,m.start()-60):m.end()+10],pick))
            if key=='doiThat': dtEx.append((slug,s[max(0,m.start()-70):m.end()+10],pick))
            sc=[pick]
            chi,t,q=sc[0][1]
            ma=('DV'+q if t=='DV' else 'C.'+q)+'.diem'+('' if chi==main else '@'+chi)
            new=moi['bang'][chi]['DV'][q][0] if t=='DV' else moi['bang'][chi]['C'][q]
            st['thay']+=1
            if new is None or abs(new-v)>1e-9:
                st['lech']+=1; slugLech.add(slug)
                if len(lech_ex)<30: lech_ex.append((slug,ma,v,new))
            out.append(s[last:m.start()]+'{'+ma+'}'); last=m.end(); changed=True
        if changed:
            ns=''.join(out)+s[last:]; st['cau']+=1; doi=True
            if kind=='kl': obj[i]=ns
            else: obj[key]=ns
    if doi:
        slugDoi.add(slug)
        if WRITE:
            raw=json.dumps(h,ensure_ascii=False,indent=None,separators=(',',':'))+TAIL
            open(p,'wb').write(gzip.compress(raw.encode(),compresslevel=9,mtime=0))
print(dict(st),'hoso',len(slugDoi),'hoso_lech',len(slugLech),'hang_lech',len(hangLech))
json.dump({'khongKhop':khongKhop,'moho':mohồ,'lech':lech_ex,'hangLech':hangLech,'ctx':ctxEx,'dt':dtEx,'bo':boEx},open(f'{S}/bao.json','w'),ensure_ascii=False,indent=0)
