import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {buildScores} from './database.mjs'
import {publishedClasses} from './published-classes.mjs'

function synthetic(year='2029',total=2112){
  const data=Array.from({length:total},(_,i)=>({
    year_of_study:String(+year-4),rollNo:'TEST'+String(i).padStart(4,'0'),
    branch_code:i%2?'UEE':'UCE',name:'Example '+i,
    cgpa:9.5-Math.floor(i/3)/100,semesters:[{semester:1,sgpa:8.42}],
    extra:'never export this field'
  }))
  return {version:1,classes:[{year,total,data}]}
}

const dir=mkdtempSync(join(tmpdir(),'pulse-test-'))
try{
  const dbFile=join(dir,'results.sqlite')
  const reports=JSON.parse(readFileSync('gazette-stats.json','utf8'))
  const scores=buildScores('stats.js',dbFile,reports)
  const years=Object.keys(scores.results)
  const db=new DatabaseSync(dbFile,{readOnly:true})
  try{
    const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all()
    assert.deepEqual(tables.map(t=>t.name),['frequency','gazette','snapshot','summary'])
    const n=db.prepare("SELECT count(*) AS n FROM summary WHERE branch!='All'").get().n
    assert(n>400)
    assert.equal(db.prepare('SELECT updated FROM snapshot').get().updated,scores.refreshed)
    assert.equal(db.prepare('SELECT count(*) AS n FROM gazette').get().n,reports.filter(r=>r.rows).length)
    for(const {year,term,rows} of reports){
      assert.equal(!!scores.gazette[year+'-'+term],!!rows)
      if(rows)assert.deepEqual(scores.results[year][term-1],rows)
    }
    assert(!/20\d\d[UL][A-Z]{2}\d{3,6}/.test(JSON.stringify(reports)))
    console.log('SQLite verified',n,'branch and term combinations')
  }finally{db.close()}
  const env={APPROVED_RESULTS_URL:'https://example.invalid/approved'}
  let calls=0
  const mock=async()=>{calls++;return Response.json(synthetic())}
  assert.deepEqual(await publishedClasses(years,dir,env,mock),{})
  assert.equal(calls,0)
  assert.deepEqual(readdirSync(dir),['results.sqlite'])
  env.PUBLIC_RESULTS_APPROVED='true'
  for(const invalid of [feed=>feed.classes[0].total++,feed=>feed.classes[0].data[0].cgpa=11,
      feed=>feed.classes[0].data[0].rollNo='TEST0001',feed=>feed.classes[0].data[0].semesters[0].semester=9,
      feed=>feed.classes.push({year:'2028',total:2,data:[]})]){
    const feed=synthetic('2029',6)
    invalid(feed)
    await assert.rejects(publishedClasses(years,dir,env,async()=>Response.json(feed)),/Approved feed unavailable/)
    assert.deepEqual(readdirSync(dir),['results.sqlite'])
  }
  const manifest=await publishedClasses(years,dir,env,mock)
  assert.equal(calls,1)
  const raw=readFileSync(join(dir,'class-2029-'+manifest[2029]+'.json'),'utf8')
  assert(!raw.includes('never export'))
  const rows=JSON.parse(raw).data
  assert.equal(rows.length,2112)
  assert.deepEqual(rows.slice(0,4).map(s=>s.rank),[1,1,1,4])
  assert.equal(rows.at(-1).semesters[0].sgpa,8.42)
  console.log('Approval gate, invalid feeds, synthetic class and data minimization passed.')
  if(process.argv.includes('--browser')){
    const {chromium}=await import('playwright-core')
    const browser=await chromium.launch({channel:'chrome'})
    try{
      const p=await browser.newPage({viewport:{width:375,height:810}})
      const errors=[],requests=[]
      p.setDefaultTimeout(7000)
      p.on('pageerror',e=>errors.push(e.message))
      await p.route('**/*',r=>{
        const url=new URL(r.request().url())
        const file=url.pathname.slice(1)||'index.html'
        if(r.request().resourceType()==='fetch')requests.push(file)
        if(url.hostname!=='test.invalid')return r.abort()
        if(file==='stats.js')return r.fulfill({contentType:'application/javascript',
          body:readFileSync('stats.js','utf8')+'\nconst published='+JSON.stringify(manifest)})
        if(file==='class-2029-'+manifest[2029]+'.json')return r.fulfill({contentType:'application/json',body:raw})
        if(!['index.html','app.js','live.js','storage.js','leaderboard.js','roster.js','style.css','pulse.svg'].includes(file))return r.abort()
        return r.fulfill({path:file})
      })
      await p.goto('https://test.invalid/')
      await p.click('[data-branch="CE"] a')
      await p.waitForSelector('#liveRows tr:nth-child(1056)')
      assert.equal(await p.locator('#liveRows tr').count(),1056)
      await p.click('#source')
      await p.waitForSelector('#liveRows tr:nth-child(2112)')
      assert.equal(await p.locator('#liveRows tr').count(),2112)
      await p.fill('#liveQuery','TEST2111')
      await p.click('#liveSearch button[type=submit]')
      await p.waitForSelector('#profile[open]')
      assert.equal(await p.innerText('#personName'),'Example 2111')
      assert.deepEqual(requests,['class-2029-'+manifest[2029]+'.json'])
      assert.deepEqual(errors,[])
      console.log('One synthetic class request served branch, entire class, search and report in Chrome.')
    }finally{await browser.close()}
  }
}finally{rmSync(dir,{recursive:true,force:true})}
