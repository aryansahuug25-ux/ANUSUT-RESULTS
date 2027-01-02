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
    await p.goto(base+'?v=table-changes',{waitUntil:'domcontentloaded'})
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
    async function checkProfile(){
      const matches=await p.evaluate(()=>{
        const rows=document.getElementById('liveRows').rows
        const row=rows[Math.floor(rows.length/2)]
        row.querySelector('button').click()
        const term=Number(document.getElementById('term').value)
        const metrics=[...document.querySelectorAll('#metrics b')]
        const semesters=[...document.querySelectorAll('#progress>div:not(.chartKey)')]
        const ranks=term===-1?metrics.slice(1):[...semesters[term].querySelectorAll('strong')]
        const current=semesters.at(term)
        const sameChanges=Array.from(current.querySelectorAll('.semesterRank')).every((cell,i)=>{
          const badge=cell.querySelector('.rankChange')
          const tableBadge=row.cells[i].querySelector('.rankChange')
          return badge?.title===tableBadge?.title&&badge?.textContent===tableBadge?.textContent&&
            badge?.className===tableBadge?.className
        })
        return sameChanges&&ranks.length===2&&ranks.every((rank,i)=>rank.textContent===row.cells[i].firstChild.textContent)&&
          metrics[0].textContent===row.cells[4].firstChild.textContent&&
          semesters.every((result,i)=>{
            const graded=Number.isFinite(parseFloat(row.cells[7+i].textContent))
            const positions=[...result.querySelectorAll('strong')]
            return positions.length===2&&positions.every((el,j)=>{
              if(graded?!/^#[1-9]\d*$/.test(el.textContent):el.textContent!=='—')return false
              const badge=el.parentElement.querySelector('.rankChange')
              const previous=semesters[i-1]?.querySelectorAll('strong')[j]?.textContent
              if(!graded||!previous||previous==='—')return !badge
              const change=Number(previous.slice(1))-Number(el.textContent.slice(1))
              const expected=change>0?'↑ '+change:change<0?'↓ '+(-change):'Same'
              return badge?.textContent===expected&&badge.classList.contains(change>0?'up':change<0?'down':'same')&&
                badge.getAttribute('aria-label').includes('Sem '+i)
            })
          })
      })
      assert(matches,'Profile ranks must agree with the active table and available semesters')
    }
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
          document.querySelectorAll('#liveTable.allTerms th:nth-child(n+8)').length===terms&&
          !document.querySelector('#liveTable.officialRows')&&document.getElementById('liveHint').textContent.includes('NSUT gazettes')&&parent.rows.length===total&&
          [...parent.rows].every(tr=>tr.cells.length===7+terms&&tr.cells[2].querySelector('button').textContent.length>1&&
          /^20\d\dU[A-Z]{2}\d{3,6}$/.test(tr.cells[3].textContent)&&tr.cells[5].textContent&&tr.cells[4].textContent)
      },total)
      console.log(id,total,'rows, class ms',elapsed,'verified',valid,'response',fetches.at(-1))
      assert(valid)
      const before=fetches.length
      await checkProfile()
      await p.locator('#closeProfile').click()
      const timing=await p.evaluate(async()=>{
        const table=document.getElementById('liveTable')
        const cells=table.tHead.rows[0].cells
        if(cells[0].firstChild.textContent!=='Branch rank'||cells[1].firstChild.textContent!=='Class rank')throw Error('Missing rank headers')
        const pair=row=>[row.cells[0].firstChild.textContent,row.cells[1].firstChild.textContent].join('/')
        const withChanges=row=>[row.cells[0].textContent,row.cells[1].textContent].join('/')
        const id=row=>[row.cells[3].textContent,row.cells[2].querySelector('button').firstChild.textContent,row.cells[4].textContent,row.cells[5].textContent].join('/')
        const ranks=new Map()
        const classFirst=new Map()
        const term=Number(document.getElementById('term').value)
        const semester=term<0?cohorts[document.getElementById('year').value].terms:term+1
        for(const cell of [cells[0],cells[1]]){
          const period=cell.querySelector('.rankPeriod')?.textContent
          if(period!==(semester>1?'S'+(semester-1)+' → S'+semester:undefined))throw Error('Wrong comparison period')
        }
        const seen=new Map()
        let position=0
        for(const row of table.tBodies[0].rows){
          const score=parseFloat(row.cells[term===-1?4:5].textContent)
          const code=row.cells[3].textContent.slice(4,7)
          const branch=seen.get(code)||{count:0,first:new Map()}
          seen.set(code,branch)
          if(Number.isFinite(score)){
            position++
            branch.count++
            if(!branch.first.has(score))branch.first.set(score,branch.count)
            if(!classFirst.has(score))classFirst.set(score,position)
            if(pair(row)!=='#'+branch.first.get(score)+'/#'+classFirst.get(score))throw Error('Incorrect class or branch position')
          }else if(pair(row)!=='—/—')throw Error('Unscored row has ranks')
          const comparable=semester>1&&[semester+5,semester+6].every(i=>Number.isFinite(parseFloat(row.cells[i].textContent)))
          if(row.querySelectorAll('.rankChange').length!==(comparable?2:0))throw Error('Incorrect rank change coverage')
          ranks.set(id(row),withChanges(row))
        }
        const started=performance.now()
        const branches=results[document.getElementById('year').value].at(Number(document.getElementById('term').value)).slice(1)
        for(const [code,count] of branches){
          await new Promise(done=>{
            window.addEventListener('hashchange',done,{once:true})
            location.hash=location.hash.split('/').slice(0,2).join('/')+'/'+code
          })
          const n=cohorts[document.getElementById('year').value].terms
          if(table.tBodies[0].rows.length<count)throw Error('Incomplete branch')
          if(![...table.tBodies[0].rows].every(row=>ranks.get(id(row))===withChanges(row)))throw Error('Rank changed in branch view')
          if(!table.classList.contains('allTerms')||table.tHead.rows[0].cells.length!==7+n||
             ![...table.tBodies[0].rows].every(row=>row.cells.length===7+n))throw Error('Semester columns missing')
        }
        return [branches.length,Math.round((performance.now()-started)/branches.length)]
      })
      assert.equal(fetches.length,before)
      console.log(timing[0],'branches, mean ms',timing[1])
      await checkProfile()
      assert(await p.locator('#profile').isVisible())
      const n=await p.evaluate(()=>cohorts[document.getElementById('year').value].terms)
      assert.equal(await p.locator('#progress>div').count(),n+1)
      assert.equal(await p.locator('#fullHistory').isVisible(),false)
      assert(await p.locator('#metrics').innerText().then(text=>/cgpa/i.test(text)))
      await p.setViewportSize({width:375,height:812})
      assert(await p.evaluate(()=>{
        const dialog=document.getElementById('profile')
        return dialog.scrollWidth<=dialog.clientWidth+1&&[...dialog.querySelectorAll('#metrics b,#progress strong,.semesterRank,.rankChange')].every(el=>el.offsetWidth>0&&el.scrollWidth<=el.clientWidth+1)
      }),'Mobile profile ranks must fit the dialog')
      await p.locator('#closeProfile').click()
      const changes=await p.locator('#liveRows .rankChange').count()
      assert.equal(await p.locator('#liveRows .rankChange:visible').count(),changes)
      assert.equal(await p.locator('#allTerms').getAttribute('aria-pressed'),'true')
      assert.equal(await p.locator('#liveRows tr:first-child td').count(),7+n)
      assert.equal(await p.locator('#liveRows tr:first-child td:last-child').isVisible(),true)
      assert.equal(await p.locator('#liveTable th:nth-child(-n+2):visible').count(),2)
      assert.equal(await p.locator('#liveRows tr:first-child td:nth-child(-n+2):visible').count(),2)
      assert.equal(await p.locator('#liveTable th:nth-child(n+8):visible').count(),n)
      assert.equal(await p.locator('#liveRows tr:first-child td:nth-child(n+8):visible').count(),n)
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await p.setViewportSize({width:1280,height:860})
      await p.locator('#allTerms').click()
      assert.equal(await p.locator('#liveRows .rankChange:visible').count(),changes)
      assert.equal(await p.locator('#liveRows tr:first-child td:nth-child(-n+2):visible').count(),2)
      assert.equal(await p.locator('#liveRows tr:first-child td').count(),7)
      assert.equal(fetches.length,before)
      assert.deepEqual(errors,[])
    }
    assert.equal(fetches.length,4)
    console.log('Verified all selected editions with one history request per class.')
  }finally{await browser.close()}
})().catch(e=>{console.error(e.name,e.message.split('\n')[0].slice(0,90),e.stack.match(/verify-gazette\.cjs:\d+/)?.[0]);process.exitCode=1})
