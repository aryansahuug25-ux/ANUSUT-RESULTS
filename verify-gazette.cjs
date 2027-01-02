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
    p.on('response',r=>{if(r.url().includes('/api/history/'))fetches.push(r.status())})
    await p.route('https://api.resulthubnsut.com/**',r=>r.abort())
    if(!process.argv.includes('--public'))await p.route(base+'**',r=>{
      const path=new URL(r.request().url()).pathname.split('/').at(-1)||'index.html'
      return r.fulfill({path:path==='stats.js'?'dist/stats.js':path})
    })
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await p.waitForSelector('tr[data-branch]')
    assert.equal(await p.inputValue('#term'),'-1')
    await p.locator('tr[data-branch] a').first().click()
    await p.waitForSelector('#liveRows tr')
    assert.equal(await p.locator('#allTerms').getAttribute('aria-pressed'),'true')
    assert.match(p.url(),/\/cgpa\//)
    const targets=await p.evaluate(all=>Object.entries(cohorts).reverse().flatMap(([year,o])=>{
      const terms=[[year+'-0',o.total]]
      for(let n=o.terms;n>0;n--){
        if(!all&&n<o.terms)continue
        const id=year+'-'+n
        terms.push([id,results[year][n-1][0][1]+gazette[id].ungraded])
      }
      return terms.reverse()
    }),process.argv.includes('--all'))
    assert.equal(targets.length,process.argv.includes('--all')?24:8)
    for(const [id,total] of targets){
      const [year,term]=id.split('-')
      const start=Date.now()
      await p.evaluate(hash=>location.hash=hash,'#'+year+'/'+(term==='0'?'cgpa':'sem'+term)+'/All')
      await p.waitForFunction(n=>document.getElementById('liveRows').rows.length===n||
        !document.getElementById('retry').hidden,total)
      const elapsed=Date.now()-start
      const valid=await p.evaluate(total=>{
        const parent=document.getElementById('liveRows')
        const terms=cohorts[document.getElementById('year').value].terms
        return document.getElementById('allTerms').getAttribute('aria-pressed')==='true'&&
          document.querySelectorAll('#liveTable.allTerms th:nth-child(n+7)').length===terms&&
          !document.querySelector('#liveTable.officialRows')&&document.getElementById('liveHint').textContent.includes('NSUT gazettes')&&parent.rows.length===total&&
          [...parent.rows].every(tr=>tr.cells.length===6+terms&&tr.cells[1].querySelector('button').textContent.length>1&&
          /^20\d\dU[A-Z]{2}\d{3,6}$/.test(tr.cells[2].textContent)&&tr.cells[4].textContent&&tr.cells[3].textContent)
      },total)
      console.log(id,total,'rows, class ms',elapsed,'verified',valid,'response',fetches.at(-1))
      assert(valid)
      const before=fetches.length
      const timing=await p.evaluate(async()=>{
        const started=performance.now()
        const branches=results[document.getElementById('year').value].at(Number(document.getElementById('term').value)).slice(1)
        for(const [code,count] of branches){
          await new Promise(done=>{
            window.addEventListener('hashchange',done,{once:true})
            location.hash=location.hash.split('/').slice(0,2).join('/')+'/'+code
          })
          const table=document.getElementById('liveTable')
          const n=cohorts[document.getElementById('year').value].terms
          if(table.tBodies[0].rows.length<count)throw Error('Incomplete branch')
          if(!table.classList.contains('allTerms')||table.tHead.rows[0].cells.length!==6+n||
             ![...table.tBodies[0].rows].every(row=>row.cells.length===6+n))throw Error('Semester columns missing')
        }
        return [branches.length,Math.round((performance.now()-started)/branches.length)]
      })
      assert.equal(fetches.length,before)
      console.log(timing[0],'branches, mean ms',timing[1])
      await p.locator('#liveRows button').first().click()
      assert(await p.locator('#profile').isVisible())
      const n=await p.evaluate(()=>cohorts[document.getElementById('year').value].terms)
      assert.equal(await p.locator('#progress>div').count(),n+1)
      assert.equal(await p.locator('#fullHistory').isVisible(),false)
      assert(await p.locator('#metrics').innerText().then(text=>/cgpa/i.test(text)))
      await p.locator('#closeProfile').click()
      assert.equal(await p.locator('#allTerms').getAttribute('aria-pressed'),'true')
      assert.equal(await p.locator('#liveRows tr:first-child td').count(),6+n)
      assert.equal(await p.locator('#liveRows tr:first-child td:last-child').isVisible(),true)
      await p.setViewportSize({width:375,height:812})
      assert.equal(await p.locator('#liveTable th:nth-child(n+7):visible').count(),n)
      assert.equal(await p.locator('#liveRows tr:first-child td:nth-child(n+7):visible').count(),n)
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await p.setViewportSize({width:1280,height:860})
      await p.locator('#allTerms').click()
      assert.equal(await p.locator('#liveRows tr:first-child td').count(),6)
      assert.equal(fetches.length,before)
      assert.deepEqual(errors,[])
    }
    assert.equal(fetches.length,4)
    console.log('Verified all selected editions with one history request per class.')
  }finally{await browser.close()}
})().catch(e=>{console.error(e.name,e.message.split('\n')[0].slice(0,90));process.exitCode=1})
