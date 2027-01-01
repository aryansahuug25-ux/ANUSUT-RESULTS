"""Read student rows from public regular B.Tech gazettes, retaining no parent or course info."""
from collections import Counter, defaultdict
import hashlib
import json
import re
from decimal import Decimal, ROUND_HALF_UP
import outlines

def ensure(ok, message):
    if not ok:
        raise ValueError(message)

def center(word):
    return (word[0]+word[2])/2

def text_rows(page,year):
    tp=page.get_textpage(flags=0)
    words=tp.extractWORDS()
    rolls=[w for w in words if w[0]<130 and re.fullmatch(str(year-4)+r'U[A-Z]{2}\d{3,6}',w[4])]
    if not rolls:
        return
    headers=[w for w in words if w[4]=='SGPA' and w[0]>900]
    ensure(len(headers)==1,'Missing SGPA column')
    header=headers[0]
    tots=[w for w in words if w[4]=='TOT' and w[0]>600 and abs(w[1]-header[1])<5]
    ensure(len(tots)==2,'Missing credit totals')
    columns=[]
    for index,token in enumerate(['CR','CRP']):
        suffix=[w for w in words if w[4]==token and 0<w[0]-tots[index][0]<30 and abs(w[1]-header[1])<4]
        ensure(len(suffix)==1,'Ambiguous credit heading')
        columns.append((tots[index][0]+suffix[0][2])/2)
    columns.append(center(header))
    names=[(span['bbox'][1],' '.join(span['text'].split()))
           for block in tp.extractDICT()['blocks'] for line in block['lines']
           for span in line['spans'] if 90<span['origin'][0]<125]
    values=[w for w in words if w[0]>600 and w[1]>header[1]]
    for word in rolls:
        roll=word[4]
        name=' '.join(n for y,n in names if 2<word[1]-y<6)
        row=[w for w in values if abs(w[1]-word[1])<10]
        grades=[''.join(w[4] for w in row if abs(center(w)-x)<12) for x in columns]
        yield roll,name,*grades

def extract(doc,year,term):
    outlined=(year,term) in ((2026,5),(2027,3),(2028,1)) and not any('SGPA' in p.get_text() for p in doc.pages(0,min(2,len(doc))))
    students=[]
    for page in doc:
        if not outlined:
            heading=' '.join(w[4] for w in page.get_text('words',flags=0) if w[1]<220)
            ensure(re.search(r'B\.?\s*Tech\.?\s*-\s*Semester\s*:\s*'+str(term)+r'\b',heading,re.I),'Unexpected semester header')
        entries=outlines.rows(page,year) if outlined else text_rows(page,year)
        for roll,name,cr,cp,score in entries:
            ensure(re.fullmatch(r"[A-Za-z][-A-Za-z .']{0,79}",name),'Name could not be verified')
            if score in ('RL','NA','--','AB'):
                students.append((roll,name,None,None,None))
                continue
            ensure(re.fullmatch(r'(?:[0-9]|10)\.\d\d',score),'Invalid score format')
            ensure(cr.isdigit() and cp.isdigit(),'Missing credit totals')
            cr,cp=int(cr),int(cp)
            if cr==cp==0 and float(score)==0:
                students.append((roll,name,0.0,None,None))
                continue
            ensure(0<cr<=60 and 0<=cp<=cr*10,'Invalid credits')
            ensure(abs(cp/cr-float(score))<=0.005001,'Grade does not match credits')
            students.append((roll,name,float(score),cr,cp))
    ensure(len(students)>1500,'Incomplete regular gazette')
    return students

def combine(year,terms):
    """Only combine identical roll + normalized name. Count exact repeats once."""
    by_key={}
    names=defaultdict(set)
    for i,rows in enumerate(terms):
        for roll,name,score,credits,points in rows:
            normalized=re.sub('[^A-Z]','',name.upper())
            ensure(normalized,'Missing name')
            names[roll].add(normalized)
            record=by_key.setdefault((roll,normalized),[None]*len(terms))
            if record[i]:
                ensure(record[i][:3]==[score,credits,points],'Conflicting duplicate grade')
                ensure(not record[i][4],'More than two records for one term')
                record[i][4]=True
            else:
                record[i]=[score,credits,points,name,False]
    data=[]
    for (roll,normalized),record in sorted(by_key.items()):
        name=next(r[3] for r in reversed(record) if r)
        marks=[(r[0] if r[0] is not None else '-') if r else None for r in record]
        repeats=sum(1<<i for i,r in enumerate(record) if r and r[4])
        valid=[r for r in record if r and r[1]]
        credits=sum(r[1] for r in valid)
        points=sum(r[2] for r in valid)
        avg=float((Decimal(points)/Decimal(credits)).quantize(Decimal('0.01'),rounding=ROUND_HALF_UP)) if credits else None
        data.append([roll,name,marks,avg,repeats,len(valid),len(names[roll])>1])
    ensure(1500<=len(data)<=6000,'Unexpected cohort size')
    return json.dumps(dict(year=year,students=data),ensure_ascii=True,separators=(',',':')).encode()

def summarize_rows(year,rows):
    import gazette
    totals=defaultdict(Counter)
    missing=0
    for roll,_,sgpa,*_ in rows:
        code=gazette.BRANCH.get(roll[4:7])
        ensure(code,'Unknown branch')
        if code=='CS' and year==2027:
            code='CSE'
        if code=='VLSI' and year==2029:
            code='VSLI'
        if sgpa is None:
            missing+=1
        else:
            totals[code][sgpa]+=1
    ensure(len(totals)>=15 and sum(sum(v.values()) for v in totals.values())>1500,'Incomplete cohort')
    stats,freq=gazette.summarize(totals)
    return dict(rows=stats,frequency=freq,ungraded=missing)

def metadata(year,terms):
    body=combine(year,terms)
    data=json.loads(body)['students']
    cgpa=summarize_rows(year,[(r[0],r[1],r[3]) for r in data])
    return dict(digest=hashlib.sha256(body).hexdigest(),total=len(data),terms=len(terms),**cgpa)
