// Limited live test. No screenshots or logs of individual student data.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const base=process.argv[2]||'http://localhost:9044/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
   const p=await browser.newPage({viewport:{width:1350,height:850}})
   if(!process.argv[2])await p.route(base+'**',r=>{
     const file=new URL(r.request().url()).pathname.slice(1)||'index.html'
     if(!['index.html','stats.js','leaderboard.js','live.js','app.js','roster.js','storage.js','pulse.svg','style.css'].includes(file))return r.abort()
     return r.fulfill({path:file})
   })
   // Isolate the paginated fallback from the university history preload.
   if(process.argv[2])await p.route('**/stats.js*',async r=>{
     const response=await r.fetch()
     return r.fulfill({response,body:(await response.text()).replaceAll('"reader":true','"reader":false').replace(/^const cohorts=.*$/m,'const cohorts={}')})
   })
   const errors=[],requests=[]
   p.on('pageerror',e=>errors.push(e.name))
   p.on('request',r=>{if(r.resourceType()==='fetch')requests.push(new URL(r.url()))})
   p.setDefaultTimeout(20000)
   await p.goto(base+'#2029/cgpa',{waitUntil:'domcontentloaded'})
   await p.waitForSelector('tr[data-branch="CE"]')
   assert.equal(requests.length,0)
   // One small multi-page branch. Never make a full-class network request here.
   await p.route('https://api.resulthubnsut.com/**',route=>{
     const params=new URL(route.request().url()).searchParams
     const branch=params.get('branch')==='UCE'&&Number(params.get('page'))<=4
     const lookup=params.get('query')&&params.get('page')==='1'
     return params.get('year')==='2025'&&(branch||lookup)?route.continue():route.abort()
   })
   await p.evaluate(()=>{
     document.addEventListener('click',e=>{
       if(!e.target.closest('tr[data-branch="CE"] a'))return
       const start=performance.now()
       const table=document.getElementById('liveRows')
       const observer=new MutationObserver(()=>{
         if(!table.rows.length)return
         observer.disconnect()
         table.lastElementChild.getBoundingClientRect()
         window.renderMs=Math.round(performance.now()-start)
       })
       observer.observe(table,{childList:true})
     },true)
   })
   await p.click('tr[data-branch="CE"] a')
   await p.waitForFunction(()=>!document.getElementById('liveTable').hidden||!document.getElementById('retry').hidden)
   assert(await p.locator('#retry').isHidden(),'Upstream result unavailable or format changed')
   assert.equal(await p.locator('iframe').count(),0)
   const total=Number((await p.innerText('#liveCount')).replace(',',''))
   assert(total>20,'This test needs a branch with more than one page')
   const pageCount=Math.ceil(total/20)
   assert.equal(requests.length,pageCount)
   for(const [i,url] of requests.entries()){
     assert.equal(url.origin,'https://api.resulthubnsut.com')
     assert.equal(url.searchParams.get('year'),'2025')
     assert.equal(url.searchParams.get('branch'),'UCE')
     assert.equal(url.searchParams.get('page'),String(i+1))
   }
   assert.equal(await p.locator('#liveViewport').evaluate(v=>v.scrollTop),0)
   const count=await p.locator('#liveRows tr').evaluateAll(rows=>rows.filter(row=>{
     const cells=Array.from(row.cells,c=>c.textContent.trim())
     return !!row.querySelector('button')?.textContent.trim()&&cells[3]?.includes('UCE')&&
       /\d/.test(cells[4])&&/\d/.test(cells[5])
   }).length)
   assert.equal(count,total,'Every student should have a name, roll number and grades before scrolling')
   console.log('Verified all',total,'live CE results before scrolling. First click to layout in ms',await p.evaluate(()=>window.renderMs))
   await p.click('#back')
   await p.waitForSelector('tr[data-branch="CE"]')
   await p.click('tr[data-branch="CE"] a')
   await p.waitForSelector('#liveRows button')
   assert.equal(await p.locator('#liveRows tr').count(),total)
   assert.equal(requests.length,pageCount,'Reopening the branch must not contact the provider')
   console.log('Reopened CE without network requests. Click to layout in ms',await p.evaluate(()=>window.renderMs))
   await p.setViewportSize({width:375,height:810})
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await p.fill('#rowNumber',String(total))
   await p.click('#jumpForm button')
   await p.locator('#liveRows button').last().click()
   assert(await p.locator('#profile').isVisible())
   assert(await p.locator('#progress i').count()>=1)
   const identifier=await p.locator('#liveRows tr:last-child td:nth-child(4)').textContent()
   await p.click('#closeProfile')
   assert.equal(requests.length,pageCount)
   await p.click('#back')
   await p.waitForSelector('[data-branch]')
   assert.equal(await p.locator('#liveRows tr').count(),0)
   await p.fill('#roll',identifier)
   await p.click('#report button')
   await p.waitForSelector('#profile[open]')
   assert((await p.innerText('#personInfo')).includes(identifier))
   assert(!p.url().includes(identifier))
   assert(await p.locator('#progress i').count()>0)
   assert.equal(p.context().pages().length,1)
   assert(await p.evaluate(()=>[...document.links].every(a=>a.origin===location.origin)))
   console.log('Verified final row, mobile report and exact lookup without redirects.')
   assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
