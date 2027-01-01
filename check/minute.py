# 근무를 1분씩 걸으며 법대로 세는 셈. pay.js의 구조를 따르지 않는다
# python check/minute.py cases.json && node check/minute-check.js cases.json
import sys, random, json, datetime as D
from fractions import Fraction as F
random.seed(20270101)
MIN={2023:9620,2024:9860,2025:10030,2026:10320,2027:10700}
hm=lambda m:f'{m//60%24:02d}:{m%60:02d}'
out=[]
for case in range(4000):
    d0=random.choice([D.date(2026,12,28),D.date(2024,12,23),D.date(2025,6,2),D.date(2023,12,25),D.date(2026,3,4)])
    rows=[];free=0
    for i in range(random.choice([5,7,10,14])):
        for _ in range(random.choice([0,1,1,1,2])):
            st=max(free,i*1440+random.randrange(0,1200,5))
            if st>=(i+1)*1440: continue
            ln=random.choice([random.randrange(30,300,5),random.randrange(240,840,5)])
            br=random.choice([0,0,30,60]);br=br if br<ln else 0
            rows.append((i,st-i*1440,ln,br)); free=st+ln
    if not rows: continue
    hol={i for i in range(14) if random.random()<.12}
    wage=random.choice([9000,10030,10320,12000,13570]);five=random.random()<.7;contract=random.choice([None,None,12,14.5,15,20,30,35,40]);short=random.random()<.5;am=random.random()<.8
    weeks={}
    day={}
    for i,s,ln,br in rows:
        dt=d0+D.timedelta(i); w=max(wage,MIN[dt.year]) if am else wage
        mins=[((s+k)%1440>=1320 or (s+k)%1440<360) for k in range(ln)]
        # 쉰 시간은 먼저 낮에서, 모자라면 밤에서 뺀다
        dayM=mins.count(False);n=mins.count(True)-max(0,br-dayM)
        x=day.setdefault(dt,[0,0,i in hol,w]);x[0]+=ln-br;x[1]+=n
    for dt in sorted(day):
        y=dt.isocalendar()[:2];weeks.setdefault(y,[]).append((dt,*day[dt]))
    tot=dict(base=F(0),overtime=F(0),night=F(0),holiday=F(0),weekly=F(0))
    absent=[]
    for y,ds in weeks.items():
        ab=random.random()<.15
        if ab: absent.append(D.date.fromisocalendar(y[0],y[1],1).isoformat())
        seen=0;daily8=0;extra=0;low=min(x[4] for x in ds)
        for dt,wk,n,h,w in ds:
            tot['base']+=F(wk*w,60)
            if five: tot['night']+=F(n*w,120)
            for m in range(wk):
                if h:
                    if five: tot['holiday']+=F(w,60)*(F(1,2) if m<480 else 1)
                else:
                    seen+=1
                    # 이 분이 연장인가: 하루 8시간 뒤이거나, 8시간 안의 분만 모아 40시간 뒤
                    if m>=480: o=True
                    else: daily8+=1;o=daily8>2400
                    if o:
                        extra+=1
                        if five: tot['overtime']+=F(w,120)
        if five and short and contract is not None and contract<40:
            more=max(0,F(seen)-F(contract)*60-extra);tot['overtime']+=more*F(low,120)
        agreed=F(contract)*60 if contract is not None else F(daily8)
        if agreed>=900 and daily8>0 and not ab: tot['weekly']+=min(agreed,2400)/2400*8*low
    out.append(dict(rows=[dict(date=(d0+D.timedelta(i)).isoformat(),start=hm(s),end=hm(s+ln),breakMin=br,holiday=i in hol) for i,s,ln,br in rows],opt=dict(wage=wage,five=five,contract=contract,short=short,applyMin=am,absent=absent),want={k:float(v) for k,v in tot.items()}))
json.dump(out,open(sys.argv[1],'w'))
print(len(out))
