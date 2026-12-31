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
   const errors=[],requests=[]
   p.on('pageerror',e=>errors.push(e.name))
   p.on('request',r=>{if(r.resourceType()==='fetch')requests.push(new URL(r.url()))})
   p.setDefaultTimeout(20000)
   await p.goto(base,{waitUntil:'domcontentloaded'})
   await p.waitForSelector('tr[data-branch="EE"]')
   assert.equal(requests.length,0)
   await p.click('tr[data-branch="EE"] a')
   async function check(batch,code,page){
     await p.waitForFunction(()=>!document.getElementById('liveTable').hidden||!document.getElementById('retry').hidden)
     assert(await p.locator('#retry').isHidden(),'Upstream result unavailable or format changed')
     assert.equal(await p.locator('iframe').count(),0)
     const url=requests.at(-1)
     assert.equal(url.origin,'https://api.resulthubnsut.com')
     assert.equal(url.searchParams.get('year'),batch)
     assert.equal(url.searchParams.get('branch'),code)
     assert.equal(url.searchParams.get('page'),page)
     const ok=await p.locator('#liveRows tr').evaluateAll((rows,code)=>rows.length>0&&rows.every(row=>{
       const cells=Array.from(row.cells,c=>c.textContent.trim())
       return !!row.querySelector('button').textContent.trim()&&cells[2].includes(code)&&/\d/.test(cells[3])
     }),code)
     assert(ok,'Entry fields did not match the selected branch')
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
     console.log('Verified native results',batch,code,'page',page)
   }
   await check('2025','UEE','1')
   await p.setViewportSize({width:375,height:810})
   await p.locator('#liveRows button').first().click()
   assert(await p.locator('#profile').isVisible())
   assert(await p.locator('#grades dd').count()>=2)
   await p.click('#closeProfile')
   await p.click('#nextLive')
   await check('2025','UEE','2')
   await p.click('#back')
   await p.waitForSelector('[data-branch]')
   assert.equal(await p.locator('#liveRows tr').count(),0)
   await p.goto(base+'#2027/cgpa/CSAI',{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#live:not([hidden])')
   await check('2023','UCA','1')
   assert.equal(requests.length,3)
   assert.deepEqual(errors,[])
 }finally{await browser.close()}
})()
