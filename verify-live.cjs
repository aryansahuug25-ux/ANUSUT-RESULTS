// Small live smoke test. Inspect only the selected filters and presence of
// student fields. Never save screenshots, individual results or identifiers.
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const base=process.argv[2]||'http://localhost:9044/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
   const p=await browser.newPage({viewport:{width:1350,height:850}})
   if(!process.argv[2])await p.route(base+'**',r=>{
     const file=new URL(r.request().url()).pathname.slice(1)||'index.html'
     if(!['index.html','stats.js','leaderboard.js','app.js','roster.js','storage.js','pulse.svg','style.css'].includes(file))return r.abort()
     return r.fulfill({path:file})
   })
   p.setDefaultTimeout(16000)
   await p.goto(base,{waitUntil:'domcontentloaded'})
   await p.waitForSelector('tr[data-branch="MAC"]')
   assert.equal(await p.locator('#embed iframe').count(),0)
   await p.click('tr[data-branch="MAC"] a')
   async function check(batch,code){
     const frame=p.frameLocator('#embed iframe')
     await frame.locator('button[aria-pressed=true]').filter({hasText:code}).first().waitFor({state:'attached'})
     await frame.locator('tbody tr td:nth-child(4)').filter({hasText:code}).first().waitFor({state:'attached'})
     const filters=await frame.locator('button[aria-pressed=true]').allTextContents()
     assert(filters.includes(batch)&&filters.includes(code))
     assert.equal(await frame.getByText('Select your college to continue',{exact:true}).count(),0)
     const ok=await frame.locator('tbody tr').evaluateAll((rows,[batch,code])=>rows.length>0&&rows.every(row=>{
       const [rank,name,roll,branch,year,score]=Array.from(row.cells,c=>c.textContent.trim())
       return !!name&&roll.includes(code)&&branch===code&&year===batch&&/\d/.test(score)
     }),[batch,code])
     assert(ok,'Entry columns did not match the selected batch and branch')
     assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
     console.log('Verified student fields and active filters',batch,code)
   }
   await check('2025','UCM')
   await p.setViewportSize({width:375,height:810})
   await p.waitForTimeout(700)
   const child=p.frames().find(f=>f.url().startsWith('https://www.resulthubnsut.com/result'))
   const visible=await child.evaluate(()=>{
     const row=document.querySelector('tbody tr')
     const [rank,name,roll,code,year,score]=Array.from(row.cells,c=>c.textContent.trim())
     return [name,roll,score].map(x=>document.body.innerText.includes(x))
   })
   console.log('Mobile visible fields',visible)
   assert(visible.every(Boolean))
   await p.click('#back')
   await p.waitForSelector('[data-branch]')
   assert.equal(await p.locator('#embed iframe').count(),0)
   await p.goto(base+'#2027/cgpa/CSAI',{waitUntil:'domcontentloaded'})
   await check('2023','UCA')
 }finally{await browser.close()}
})()
