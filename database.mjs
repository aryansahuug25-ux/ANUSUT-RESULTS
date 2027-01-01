// Build a read-only database and the small browser index from the same data.
// This database only accepts aggregate statistics, never individual records.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {publishedClasses} from './published-classes.mjs'

export function buildScores(input,output,reports=[]) {
  const lines=readFileSync(input,'utf8').trim().split(/\r?\n/)
  const [summary,counts,stamp]=['results','frequencies','refreshed'].map((name,i)=>{
    const prefix='const '+name+'='
    assert(lines[i]?.startsWith(prefix),'Invalid score index')
    return JSON.parse(lines[i].slice(prefix.length))
  })
  assert.match(stamp,/^\d{4}-\d{2}-\d{2}$/)
  const gazette={}
  for(const {year,term,file,rows,frequency,ungraded} of reports.slice().sort((a,b)=>a.term-b.term)){
    assert(Object.hasOwn(summary,year)&&Number.isInteger(term)&&term>=1&&term<=8)
    assert.match(file,/^[\w-]{15,80}$/)
    if(!rows)continue
    const terms=summary[year], i=term-1
    assert(i<terms.length,'Missing preceding semester')
    if(i<terms.length-1){
      const previous=terms[i]
      assert(rows[0][1]>=previous[0][1]*.95,'University report is incomplete')
      const programs=new Set(rows.map(r=>r[0]))
      assert(previous.every(([code])=>programs.has(code)||(year===2028&&code==='BS'&&programs.has('BT'))),'Missing program')
      terms[i]=rows
      counts[year][i]=frequency
    }else{
      terms.splice(i,0,rows)
      counts[year].splice(i,0,frequency)
    }
    gazette[year+'-'+term]={file,ungraded}
  }
  for(const {year,term,history} of reports){
    if(!history)continue
    assert.equal(term,history.terms)
    assert.equal(summary[year].length,term+1)
    assert.equal(history.rows[0][1]+history.ungraded,history.total)
    assert.match(history.digest,/^[a-f0-9]{64}$/)
    assert(history.total>=1500&&history.total<6000)
    summary[year][term]=history.rows
    counts[year][term]=history.frequency
  }
  const db=new DatabaseSync(output)
  try{
    db.exec(`
      PRAGMA foreign_keys=ON;
      BEGIN IMMEDIATE;
      DROP TABLE IF EXISTS frequency;
      DROP TABLE IF EXISTS summary;
      DROP TABLE IF EXISTS snapshot;
      DROP TABLE IF EXISTS gazette;
      CREATE TABLE snapshot(updated TEXT NOT NULL) STRICT;
      CREATE TABLE gazette(year INTEGER, term INTEGER, file TEXT NOT NULL, ungraded INTEGER NOT NULL,
        PRIMARY KEY(year,term)) WITHOUT ROWID, STRICT;
      CREATE TABLE summary(
        year INTEGER, term INTEGER, branch TEXT, position INTEGER NOT NULL,
        students INTEGER NOT NULL CHECK(students>0), low REAL, median REAL, high REAL,
        PRIMARY KEY(year,term,branch), UNIQUE(year,term,position),
        CHECK(term BETWEEN 0 AND 8 AND low>=0 AND low<=median AND median<=high AND high<=10)
      ) WITHOUT ROWID, STRICT;
      CREATE TABLE frequency(
        year INTEGER, term INTEGER, branch TEXT, score REAL CHECK(score BETWEEN 0 AND 10),
        students INTEGER NOT NULL CHECK(students>0),
        PRIMARY KEY(year,term,branch,score),
        FOREIGN KEY(year,term,branch) REFERENCES summary(year,term,branch)
      ) WITHOUT ROWID, STRICT;
    `)
    db.prepare('INSERT INTO snapshot VALUES (?)').run(stamp)
    const addSource=db.prepare('INSERT INTO gazette VALUES (?,?,?,?)')
    for(const [key,{file,ungraded}] of Object.entries(gazette))addSource.run(...key.split('-').map(Number),file,ungraded)
    const addSummary=db.prepare('INSERT INTO summary VALUES (?,?,?,?,?,?,?,?)')
    const addScore=db.prepare('INSERT INTO frequency VALUES (?,?,?,?,?)')
    for(const [y,terms] of Object.entries(summary)){
      for(const [index,rows] of terms.entries()){
        const term=index===terms.length-1?0:index+1
        for(const [pos,[branch,n,low,median,high]] of rows.entries()){
          assert.match(branch,/^(All|[A-Z][A-Z0-9-]{0,12})$/)
          addSummary.run(+y,term,branch,pos,n,low,median,high)
          if(branch==='All')continue
          const pairs=counts[y][index][branch]
          for(let i=0;i<pairs.length;i+=2)addScore.run(+y,term,branch,pairs[i],pairs[i+1])
        }
      }
    }
    const results={},frequencies={}
    const ordered=db.prepare('SELECT * FROM summary ORDER BY year,term=0,term,position')
    const bins=db.prepare('SELECT score,students FROM frequency WHERE year=? AND term=? AND branch=? ORDER BY score DESC')
    for(const row of ordered.iterate()){
      const {year,term,branch,position,students,low,median,high}=row
      const terms=results[year]??=[]
      const groups=frequencies[year]??=[]
      if(position===0){terms.push([]);groups.push({})}
      terms.at(-1).push([branch,students,low,median,high])
      if(branch!=='All'){
        const scores=bins.all(year,term,branch)
        assert.equal(scores.reduce((n,x)=>n+x.students,0),students)
        groups.at(-1)[branch]=scores.flatMap(x=>[x.score,x.students])
      }
    }
    assert.deepEqual(results,summary)
    assert.deepEqual(frequencies,counts)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    db.exec('COMMIT')
    const refreshed=db.prepare('SELECT updated FROM snapshot').get().updated
    return {results,frequencies,refreshed,gazette}
  }finally{db.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir='dist'
  mkdirSync(dir,{recursive:true})
  assert(!readdirSync(dir).some(f=>f.startsWith('class-')),'Build in a clean directory to exclude old class files')
  const reports=JSON.parse(readFileSync(existsSync('gazettes.tmp')?'gazettes.tmp':'gazette-stats.json','utf8'))
  const scores=buildScores('stats.js',join(dir,'results.sqlite'),reports)
  for(const report of reports){
    const id=report.year+'-'+report.term, path=join('layouts',id+'.json')
    const layout=report.layout??(existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null)
    if(!layout||!scores.gazette[id]||layout.file!==report.file)continue
    assert.equal(layout.year,report.year)
    assert.equal(layout.term,report.term)
    assert.equal(layout.total,report.rows[0][1]+report.ungraded)
    assert.deepEqual(Object.keys(layout).sort(),['file','pages','size','term','total','year'])
    let records=0, end=0
    for(const page of layout.pages){
      const [start,len,hash,cells]=page
      if(page.length===5){
        assert(Array.isArray(page[4])&&page[4].length<=24)
        for(const part of page[4]){
          const [offset,size]=part
          assert(part.length===2&&Number.isInteger(offset)&&Number.isInteger(size)&&offset>=0&&size>0&&size+offset<=len)
        }
      }
      assert([4,5].includes(page.length)&&Number.isInteger(start)&&start>=end&&Number.isInteger(len)&&len>0)
      end=start+len
      assert(end<=layout.size&&/^[0-9a-f]{64}$/.test(hash))
      assert(Array.isArray(cells)&&cells.length%2===0&&cells.every(n=>Number.isInteger(n)&&n>=0&&n<5000))
      records+=cells.length/2
    }
    assert.equal(records,layout.total)
    scores.gazette[id].reader=true
    writeFileSync(join(dir,'layout-'+id+'.json'),JSON.stringify(layout))
  }
  const published=await publishedClasses(Object.keys(scores.results),dir,process.env)
  const cohorts={}
  for(const report of reports){
    if(!report.history)continue
    const {year}=report,{digest,total,terms}=report.history
    const files=Array.from({length:terms},(_,i)=>scores.gazette[year+'-'+(i+1)].file)
    writeFileSync(join(dir,'history-'+year+'.json'),JSON.stringify({year,digest,total,terms,files}))
    cohorts[year]={digest,total,terms}
  }
  const data={...scores,published,cohorts}
  const js=Object.entries(data).map(([k,v])=>'const '+k+'='+JSON.stringify(v)).join('\n')
  writeFileSync(join(dir,'stats.js'),js+'\n')
  console.log('SQLite score database verified. Approved classes published:',Object.keys(published).length)
}
