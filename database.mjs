// Build a read-only database and the small browser index from the same data.
// This database only accepts aggregate statistics, never individual records.
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {publishedClasses} from './published-classes.mjs'

export function buildScores(input,output) {
  const lines=readFileSync(input,'utf8').trim().split(/\r?\n/)
  const [summary,counts,stamp]=['results','frequencies','refreshed'].map((name,i)=>{
    const prefix='const '+name+'='
    assert(lines[i]?.startsWith(prefix),'Invalid score index')
    return JSON.parse(lines[i].slice(prefix.length))
  })
  assert.match(stamp,/^\d{4}-\d{2}-\d{2}$/)
  const db=new DatabaseSync(output)
  try{
    db.exec(`
      PRAGMA foreign_keys=ON;
      BEGIN IMMEDIATE;
      DROP TABLE IF EXISTS frequency;
      DROP TABLE IF EXISTS summary;
      DROP TABLE IF EXISTS snapshot;
      CREATE TABLE snapshot(updated TEXT NOT NULL) STRICT;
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
    return {results,frequencies,refreshed}
  }finally{db.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const dir='dist'
  mkdirSync(dir,{recursive:true})
  assert(!readdirSync(dir).some(f=>f.startsWith('class-')),'Build in a clean directory to exclude old class files')
  const scores=buildScores('stats.js',join(dir,'results.sqlite'))
  const published=await publishedClasses(Object.keys(scores.results),dir,process.env)
  const data={...scores,published}
  const js=Object.entries(data).map(([k,v])=>'const '+k+'='+JSON.stringify(v)).join('\n')
  writeFileSync(join(dir,'stats.js'),js+'\n')
  console.log('SQLite score database verified. Approved classes published:',Object.keys(published).length)
}
