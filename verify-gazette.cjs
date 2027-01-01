// Integration checks. Never screenshot or print names, identifiers or grades.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const base='https://aryansahuug25-ux.github.io/ANUSUT-RESULTS/'
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1280,height:860}})
    p.setDefaultTimeout(24000)
    const errors=[],fetches=[]
    p.on('pageerror',e=>errors.push(e.name))
    p.on('response',r=>{if(r.url().includes('/api/gazette/'))fetches.push(r.status())})
    await p.route('https://api.resulthubnsut.com/**',r=>r.abort())
    if(!process.argv.includes('--public'))await p.route(base+'**',r=>{
      const path=new URL(r.request().url()).pathname.split('/').at(-1)||'index.html'
      return r.fulfill({path:path==='stats.js'?'dist/stats.js':path})
    })
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await p.waitForSelector('tr[data-branch]')
    const targets=await p.evaluate(all=>Object.entries(gazette)
      .filter(([key,o])=>o.reader&&(all||results[key.slice(0,4)].length-1===+key.slice(5)))
      .map(([key,o])=>[key,results[key.slice(0,4)][+key.slice(5)-1][0][1]+o.ungraded]).sort().reverse(),
      process.argv.includes('--all'))
    assert(targets.length>=4)
    for(const [id,total] of targets){
      const [year,term]=id.split('-')
      const start=Date.now()
      await p.evaluate(hash=>location.hash=hash,'#'+year+'/sem'+term+'/All')
      await p.waitForFunction(n=>document.getElementById('liveRows').rows.length===n||
        !document.getElementById('retry').hidden,total)
      const elapsed=Date.now()-start
      const valid=await p.evaluate(total=>{
        const parent=document.getElementById('liveRows')
        return document.querySelector('#liveTable.officialRows')!==null&&parent.rows.length===total&&
          [...parent.rows].every(tr=>tr.cells[1].querySelector('button').textContent.length>1&&
          /^20\d\dU[A-Z]{2}\d{3,6}$/.test(tr.cells[2].textContent)&&tr.cells[4].textContent)
      },total)
      console.log(id,total,'rows, class ms',elapsed,'verified',valid,'response',fetches.at(-1))
      assert(valid)
      const before=fetches.length
      const timing=await p.evaluate(async()=>{
        const started=performance.now()
        const branches=results[document.getElementById('year').value][Number(document.getElementById('term').value)].slice(1)
        for(const [code,count] of branches){
          await new Promise(done=>{
            window.addEventListener('hashchange',done,{once:true})
            location.hash=location.hash.split('/').slice(0,2).join('/')+'/'+code
          })
          if(document.getElementById('liveRows').rows.length<count)throw Error('Incomplete branch')
        }
        return [branches.length,Math.round((performance.now()-started)/branches.length)]
      })
      assert.equal(fetches.length,before)
      console.log(timing[0],'branches, mean ms',timing[1])
      await p.locator('#liveRows button').first().click()
      assert(await p.locator('#profile').isVisible())
      await p.locator('#closeProfile').click()
      assert.deepEqual(errors,[])
    }
    console.log('Verified all selected editions.')
  }finally{await browser.close()}
})().catch(e=>{console.error(e.name,e.message.split('\n')[0].slice(0,90));process.exitCode=1})
