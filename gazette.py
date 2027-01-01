"""Read public NSUT regular B.Tech gazettes. Emit only anonymous SGPA counts."""
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
import argparse
from datetime import date
import html
import json
from pathlib import Path
import re
import statistics
import subprocess
import tempfile

import pymupdf
from gazette_layout import locate

NOTICES = 'https://www.imsnsit.org/imsnsit/notifications.php'
ARCHIVE = 'olddata=Archive%3A+Click+to+View+Old+Notices+%2F+Circulars'
FOLDER = 'https://drive.google.com/drive/folders/'
DOWNLOAD = 'https://drive.usercontent.google.com/download?id={}&export=download'
ROLL = re.compile(r'(20\d{2})(U[A-Z]{2})\d{3,6}$')
BRANCH = dict(UBT='BT', UCE='CE', UCI='CIOT', UCS='CS', UCA='CSAI', UCB='CSDA',
              UCD='CSDS', UEA='ECAM', UEC='ECE', UEI='ECIOT', UEE='EE', UCG='GI',
              UGI='GI', UIC='ICE', UIT='IT', UIN='ITNS', UCM='MAC', UME='ME',
              UMV='MEEV', UEV='VLSI', UBS='BS')


def check(condition, message):
    if not condition:
        raise ValueError(message)


def public(url, *options):
    return subprocess.run(['curl', '-fsSL', '--proto', '=https', '--connect-timeout', '12',
                           '--max-time', '105', '--retry', '1', *options, url],
                          capture_output=True, check=True).stdout.decode('utf-8', errors='replace')


def items(folder):
    markup = public(FOLDER + folder, '-H', 'Accept-Language: en-US')
    for key, row in re.findall(r'<tr\b[^>]*data-id="([-\w]{15,80})"[^>]*>(.*?)</tr>', markup, re.S):
        label = html.unescape(re.sub('<[^>]+>', ' ', row))
        yield key, ' '.join(label.split())


def discover(known):
    """Only follow Drive folders linked by a university result notice."""
    folders = set()
    for post in [(), ('-d', ARCHIVE)]:
        markup = public(NOTICES, *post)
        for folder, text in re.findall(r"""<a\b[^>]*href\s*=\s*["']https://drive\.google\.com/drive/folders/([\w-]+)[^>]*>(.*?)</a>""", markup, re.I|re.S):
            title = ' '.join(re.sub('<[^>]+>', ' ', text).split())
            if not re.search('gazette', title, re.I) or not re.search(r'B\s*Tech|All Degree',title,re.I):
                continue
            match = re.search(r'(20\d\d)-\d\d\s+(ODD|EVEN)', title, re.I)
            if match and 2025 <= int(match[1]) <= date.today().year:
                folders.add((int(match[1]),match[2].upper(),folder))
    found = defaultdict(set)
    for start, parity, folder in sorted(folders):
        for child, label in items(folder):
            if not re.match(r'^B\s*Tech\b',label,re.I) or re.search('Lateral',label,re.I):
                continue
            for file_id, filename in items(child):
                m = re.search(r'Gazette Report(?: Result)? B\s*Tech (?:Sem ([1-8])|([1-8])\w* Sem) (20\d\d)-\d\d\.pdf',filename,re.I)
                if not m or int(m[3]) != start:
                    continue
                term = int(m[1] or m[2])
                year = start + 4 - (term-1)//2
                if 2026<=year<=2029 and (term%2==1)==(parity=='ODD'):
                    found[year,term].add(file_id)
    for key, ids in found.items():
        if len(ids)==1:
            known[key]=next(iter(ids))
    print('Matched',len(found),'recent university reports.',flush=True)


def parse(doc, year, term):
    if not len(doc) or not any('SGPA' in p.get_text() for p in doc.pages(0,min(2,len(doc)))):
        raise ValueError('no reliable text layer')
    output=defaultdict(Counter)
    ungraded=0
    for page in doc:
        words=page.get_text('words',flags=0)
        text=' '.join(w[4] for w in words)
        check(re.search(r'B\.?\s*Tech\.?\s*-\s*Semester\s*:\s*'+str(term)+r'\b',text,re.I),'unexpected semester header')
        headers=[w for w in words if w[4]=='SGPA' and w[0]>900]
        check(len(headers)==1,'missing SGPA column')
        mid=(headers[0][0]+headers[0][2])/2
        column=[w for w in words if abs((w[0]+w[2])/2-mid)<12 and w[1]>headers[0][1]]
        # Read only the cohort and program prefix. No identity or subject data
        # is used in the index, even when an older intake sits in the same room.
        for w in words:
            if w[0]>130:
                continue
            match=ROLL.fullmatch(w[4])
            if not match or int(match[1])!=year-4:
                continue
            branch=BRANCH.get(match[2])
            check(branch is not None,'unknown program')
            if branch=='CS' and year==2027:
                branch='CSE'
            if branch=='VLSI' and year==2029:
                branch='VSLI'
            cells=[x[4] for x in column if abs(x[1]-w[1])<10]
            check(len(cells)==1,'ambiguous grade alignment')
            if cells[0] in ('RL','NA','--','AB'):
                ungraded+=1
                continue
            check(re.fullmatch(r'(?:[0-9]|10)\.\d{2}',cells[0]) and float(cells[0])<=10,'unexpected grade')
            output[branch][float(cells[0])]+=1
    check(len(output)>=15 and sum(sum(c.values()) for c in output.values())>1500,'insufficient coverage')
    return output,ungraded


def summarize(groups):
    rows=[]
    freq={}
    total=sum(groups.values(),Counter())
    for branch, counts in [('All',total),*sorted(groups.items())]:
        rows.append([branch,sum(counts.values()),min(counts),statistics.median(counts.elements()),max(counts)])
        if branch!='All':
            freq[branch]=[v for score in sorted(counts,reverse=True) for v in (score,counts[score])]
    return rows,freq


def read(task):
    item, local = task
    (year,term),identifier=item
    info=dict(year=year,term=term,file=identifier)
    try:
        with tempfile.TemporaryDirectory() as temp:
            if local:
                path=local/f'{year}-{term}.pdf'
            else:
                path=Path(temp)/'source.pdf'
                public(DOWNLOAD.format(identifier),'-o',str(path),'--max-filesize','110000000')
            with path.open('rb') as f:
                check(f.read(5)==b'%PDF-','document not available')
            with pymupdf.open(path) as doc:
                groups,ungraded=parse(doc,year,term)
                try:
                    info['layout']=locate(doc,year,term,identifier,ungraded+sum(sum(x.values()) for x in groups.values()))
                except (ValueError,RuntimeError,IndexError):
                    print(year,term,'no verified student text layout',flush=True)
        rows,freq=summarize(groups)
        info.update(rows=rows,frequency=freq,ungraded=ungraded)
        print(year,term,'verified',rows[0][1],'scores,',ungraded,'ungraded',flush=True)
    except ValueError as error:
        print(year,term,'skipped:',str(error)[:75],flush=True)
    except (OSError,subprocess.SubprocessError,RuntimeError):
        print(year,term,'report unavailable',flush=True)
    return info


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--local',type=Path,help='Read test PDFs from this directory without networking')
    parser.add_argument('--discover-only',action='store_true')
    args=parser.parse_args()
    known={(x['year'],x['term']):x['file'] for x in json.loads(Path('gazettes.json').read_text())}
    latest=Path('gazettes.tmp')
    previous=json.loads((latest if latest.exists() else Path('gazette-stats.json')).read_text())
    for report in previous:
        known[report['year'],report['term']]=report['file']
    if not args.local:
        try:
            discover(known)
        except (OSError,subprocess.SubprocessError):
            print('Discovery unavailable. Using the verified report list.')
    if args.discover_only:
        return
    with ProcessPoolExecutor(max_workers=2) as pool:
        reports=list(pool.map(read,[(item,args.local) for item in sorted(known.items(),reverse=True)]))
    valid={(x['year'],x['term']) for x in reports if 'rows' in x}
    check(all((x['year'],x['term']) in valid for x in previous if 'rows' in x),
          'Missing previously verified reports. Keeping the prior publication.')
    check(all(any(r['year']==x['year'] and r['term']==x['term'] and 'layout' in r for r in reports)
              for x in previous if x.get('layout') or Path(f"layouts/{x['year']}-{x['term']}.json").exists()),
          'Missing previously validated page layout. Keeping the prior publication.')
    Path('gazettes.tmp').write_text(json.dumps(reports),encoding='utf8')


if __name__=='__main__':
    main()
