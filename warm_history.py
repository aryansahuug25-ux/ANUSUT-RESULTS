"""Prepare one private cache object per published cohort. No local named output."""
import argparse
import hashlib
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess
import tempfile
import time

import pymupdf

from gazette import DOWNLOAD, check
from history_data import combine, extract

DASHBOARD='https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/'
READER='https://nsut-pulse-gazette-aryan.sappylapel128.chatgpt.site/api/history/'

def curl(url,*args,body=None):
    cmd=['curl','--silent','--show-error','--proto','=https','--connect-timeout','15',
         '--max-time','150','--retry','2',*args,url]
    return subprocess.run(cmd,input=body,capture_output=True,check=True).stdout

def status(url):
    return curl(url,'--head','-o',os.devnull,'-w','%{http_code}').strip()

def read_report(year,entry):
    term,file_id=entry
    check(re.fullmatch(r'[\w-]{15,80}',file_id),'Unexpected report identifier')
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'report.pdf'
        curl(DOWNLOAD.format(file_id),'-fL','--max-filesize','110000000','-o',str(path))
        with pymupdf.open(path) as doc:
            return extract(doc,year,term)

def warm(year,local):
    meta=json.loads(curl(DASHBOARD+'history-'+str(year)+'.json?refresh='+str(int(time.time())),'-f'))
    version=meta['digest']
    check(meta['year']==year and re.fullmatch('[a-f0-9]{64}',version),'Unexpected version')
    target=READER+str(year)+'?v='+version
    if status(target)==b'200':
        print(year,'already prepared',flush=True)
        return
    if local:
        data=(local/(str(year)+'.bin')).read_bytes()
    else:
        check(1<=len(meta['files'])==meta['terms']<=8,'Incomplete report list')
        with ThreadPoolExecutor(2) as pool:
            terms=list(pool.map(lambda pair:read_report(year,pair),enumerate(meta['files'],1)))
        data=combine(year,terms)
    check(hashlib.sha256(data).hexdigest()==version,'Unexpected grade data. Refresh from source before publishing.')
    result=curl(target,'-H','Content-Type: application/json','--data-binary','@-','-w','%{http_code}',body=data)
    check(result.strip()==b'204' and status(target)==b'200','Reader did not accept this version')
    print(year,'prepared and verified',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--local',type=Path)
    args=parser.parse_args()
    failed=[]
    for year in (2029,2028,2027,2026):
        try:
            warm(year,args.local)
        except Exception as error:
            failed.append(year)
            print(year,'refresh failed',type(error).__name__,flush=True)
    check(not failed,'Annual refresh failed. Run again after checking the source.')
