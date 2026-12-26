import pymupdf,re,json,glob
from collections import Counter
FILES={'UPSC_CDS_2021_I_MATH_A':'694df2f9','UPSC_CDS_2022_I_MATH_A':'4de27e5e','UPSC_CDS_2023_II_MATH_A':'ef970b0c','UPSC_CDS_2025_II_MATH_A':'0ccd8824'}
def lines(f):
    d=pymupdf.open(f)
    for pn,p in enumerate(d,1):
        sp=[]
        for b in p.get_text('dict')['blocks']:
            for l in b.get('lines',[]):
                for s in l['spans']:
                    if s['text']: sp.append((s['origin'][1],s['origin'][0],s['bbox'][2],s['size'],s['text']))
        rows=[]
        def script(s):
            for b in sp:
                if b is s or not b[4].strip(): continue
                dy=s[0]-b[0]
                if b[3]>s[3]*1.07 and 1.5<abs(dy)<8 and (-1<s[1]-b[2]<4 or -1<b[1]-s[2]<3): return True
            return False
        small=[s for s in sp if s[4].strip() and script(s)]; ids={id(s) for s in small}
        big=[s for s in sp if id(s) not in ids]
        for s in big:
            for r in rows:
                if abs(r['y']-s[0])<=2.2: r['s'].append((s[1],s[2],s[4],0,s[3])); break
            else: rows.append({'y':s[0],'s':[(s[1],s[2],s[4],0,s[3])]})
        for s in small:
            best=None
            for r in rows:
                dy=s[0]-r['y']
                if -7<dy<5:
                    gap=min([abs(t[1]-s[1]) for t in r['s'] if t[3]==0]+[abs(t[0]-s[2]) for t in r['s']]+[99])
                    sc=gap+abs(dy)*.3
                    if best is None or sc<best[0]: best=(sc,r,dy)
            if best and abs(best[2])>1: best[1]['s'].append((s[1],s[2],s[4],1 if best[2]<0 else -1,s[3]))
            elif best: best[1]['s'].append((s[1],s[2],s[4],0,s[3]))
            else: rows.append({'y':s[0],'s':[(s[1],s[2],s[4],0,s[3])]})
        rows.sort(key=lambda r:r['y'])
        for r in rows:
            r['s'].sort(); out='';prev=None;mode=0;px=None
            for x0,x1,t,m,sz in r['s']:
                if m!=mode:
                    if mode: out+=')'
                    if m: out+='^(' if m>0 else '_('
                    mode=m
                elif m==0 and px is not None and x0-px>8 : out+='   '
                out+=t; px=x1
            if mode: out+=')'
            yield pn,re.sub(r'[\u00a0]',' ',out).strip()
def parse(pid,f):
    L=[(p,t) for p,t in lines(f) if t and not re.match(r"^Sukapha.s Parishram .*Page \d+ of",t)]
    qs=[];cur=None
    for p,t in L:
        m=re.match(r'^(?:Question (\d+) / 100|QUESTION (\d+))\b.*PYQ',t)
        if m: cur={'n':int(m[1] or m[2]),'page':p,'t':[]}; qs.append(cur)
        elif cur: cur['t'].append(t)
    return qs

def clean(t):
    t=re.sub(r'\^\(4\)√','∜',t); t=re.sub(r'\^\(3\)√','∛',t)
    def f(m):
        body,nxt=m[2].strip(),t[m.end():m.end()+1]
        if body.startswith('(') and body.endswith(')'): return m[1]+body
        return m[1]+(body if re.fullmatch(r'\d+',body) and not nxt.isdigit() else '('+body+')')
    t=re.sub(r'([\^_])\(((?:[^()]|\([^()]*\))*)\)',f,t)
    return re.sub(r'\s+',' ',t).strip()
def steps(g):
    g='\n'+g.strip(); cut=[]; pos=0
    for k in range(1,12):
        m=re.compile(r'(?:\n|(?<=[.!?):…;”])\s+|(?<=\s)\s+)%d\.\s+(?=\S)'%k).search(g,pos)
        if not m: break
        cut.append((m.start(),m.end())); pos=m.end()
    return [clean(g[e:(cut[i+1][0] if i+1<len(cut) else len(g))]) for i,(_,e) in enumerate(cut)] or [clean(g)]
def split(q):
    T=q['t']; i=next(k for k,x in enumerate(T) if re.match(r'\(a\)',x))
    h=next(k for k,x in enumerate(T) if x.startswith('GIVE ME A HINT'))
    if h<i: stem=T[:h]; 
    else: stem=T[:i]
    full='\n'.join(T)
    full=re.split(r'\nDirections? \(Q',full)[0]
    ops=re.search(r'^\(a\).*?(?=\n(?:GIVE ME|GUIDE ME))',full,re.S|re.M)[0].replace('\n','   ')
    parts=re.split(r'(?:^|\s{2,}|(?<=[^\s(]))\s*\(([a-d])\)\s+',ops)
    o={parts[k]:clean(parts[k+1]) for k in range(1,len(parts)-1,2)}
    hint=re.search(r'GIVE ME A HINT:(.*?)(?=\n\(a\)|\nGUIDE ME)',full,re.S)[1]
    guide=re.search(r'GUIDE ME:(.*?)(?=\nSHOW SOLUTION)',full,re.S)[1]
    sol=re.search(r'SHOW SOLUTION:(.*)',full,re.S)[1]
    if q.get('own_line'): sol=re.sub(r'^(\s*OPTION [^\n]*?)\.?\n',r'\1. ',sol)
    mk=re.split(r'Common\s+mistake:',sol); mist=mk[1] if len(mk)>1 else ''
    sc=re.split(r'Shortcut:',mk[0]); short=sc[1] if len(sc)>1 else ''
    key=re.search(r'OPTION \(([A-D])\)|Option \(([a-d])\)',sc[0]); 
    g=steps(guide)
    return dict(n=q['n'],page=q['page'],stem='\n'.join(clean(x) for x in stem),o=o,printed=(key[1] or key[2].upper()),hint=clean(hint),guide=g,solution=clean(re.sub(r'^\s*OPTION|^\s*Option','Option',sc[0])),shortcut=clean(short),mistake=clean(mist))
if __name__=='__main__':
    for pid,h in FILES.items():
        f=glob.glob(f'/mnt/user-data/uploads/{h}*')[0]; Q=[split({**x,'own_line':'2025' in pid}) for x in parse(pid,f)]
        json.dump(Q,open(f'tools/cds-extract/{pid}.json','w'),ensure_ascii=False,indent=0)
        print('#####',pid,len(Q),'bad options',[(x['n'],list(x['o'])) for x in Q if list(x['o'])!=list('abcd')])
        for x in Q: print(x['n'],x['stem'].replace('\n',' / '),'||',' | '.join(x['o'].values()),'=>',x['printed'])
