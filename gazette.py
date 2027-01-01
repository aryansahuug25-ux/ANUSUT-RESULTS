"""Build anonymous indexes from the regular public NSUT gazettes."""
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
import history_data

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
                entries=history_data.extract(doc,year,term)
                info.update(history_data.summarize_rows(year,entries))
                if (year,term) not in ((2026,5),(2027,3),(2028,1)):
                    info['layout']=locate(doc,year,term,identifier,len(entries))
        print(year,term,'verified',len(entries),'entries',flush=True)
        return info,entries
    except ValueError as error:
        print(year,term,'skipped:',str(error)[:75],flush=True)
    except (OSError,subprocess.SubprocessError,RuntimeError):
        print(year,term,'report unavailable',flush=True)
    return info,[]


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
        pairs=list(pool.map(read,[(item,args.local) for item in sorted(known.items(),reverse=True)]))
    # Never serialize the source rows to the public cache.
    reports=[r for r,_ in pairs]
    for year in sorted({r['year'] for r in reports}):
        data=sorted(((r,rows) for r,rows in pairs if r['year']==year),key=lambda pair:pair[0]['term'])
        check([r['term'] for r,_ in data]==list(range(1,len(data)+1)) and all(rows for _,rows in data),'Incomplete semester series')
        data[-1][0]['history']=history_data.metadata(year,[rows for _,rows in data])
    valid={(x['year'],x['term']) for x in reports if 'rows' in x}
    check(all((x['year'],x['term']) in valid for x in previous if 'rows' in x),
          'Missing previously verified reports. Keeping the prior publication.')
    check(all(any(r['year']==x['year'] and r['term']==x['term'] and 'layout' in r for r in reports)
              for x in previous if x.get('layout') or Path(f"layouts/{x['year']}-{x['term']}.json").exists()),
          'Missing previously validated page layout. Keeping the prior publication.')
    Path('gazettes.tmp').write_text(json.dumps(reports),encoding='utf8')


if __name__=='__main__':
    main()
