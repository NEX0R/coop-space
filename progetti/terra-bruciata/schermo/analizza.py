import sys,re,math
RZ={'4':0,'5':90,'6':180,'7':270,'8':0}
righe=[]
for l in open(sys.argv[1]):
    m=re.match(r'slot(\d) k(\d+) (.*)',l)
    if not m: continue
    s,k,rest=m.group(1),int(m.group(2)),m.group(3)
    d={}
    for c,n,pos in re.findall(r'([RBGY])(\d+)(?:@([\d.]+,[\d.]+))?',rest):
        d[c]=(int(n),tuple(map(float,pos.split(','))) if pos else None)
    rx=-90+45*(k%5); ry=-180+45*(k//5)
    R=d['R'][1]; B=d['B'][1]
    if not R: continue
    sc=math.dist(R,(0.62,0.64))
    if B and (B[0]<R[0] or B[1]<R[1]): sc+=0.3
    if B is None or B==(0.98,0.22): sc+=0.05
    righe.append((sc,s,k,rx,ry,RZ[s],rest.strip()))
righe.sort()
for r in righe[:int(sys.argv[2]) if len(sys.argv)>2 else 15]: print(f"{r[0]:.2f} slot{r[1]} k{r[2]} rot[{r[3]},{r[4]},{r[5]}] {r[6]}")
