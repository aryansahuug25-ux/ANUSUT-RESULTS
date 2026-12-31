const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const local=require('url').pathToFileURL(require('path').resolve('index.html')).href
;(async()=>{
  const browser=await chromium.launch({channel:'chrome'})
  try{
    const p=await browser.newPage({viewport:{width:1280,height:820}})
    p.setDefaultTimeout(6000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto((process.argv[2]||local)+'#2029/cgpa')
    const requests=[]
    await p.waitForSelector('#showList')
    p.on('request',r=>requests.push(r.url()))
    const csv=['Year,Branch,Name,Roll No,CGPA,Sem 1,Sem 2',
      '2029,CSAI,Example One,DEMO001,9.123,9.10,9.20',
      '2029,CSAI,Example Two,DEMO002,9.123,9.20,9.10',
      '2029,CSAI,Example Three,DEMO003,8.31,8.70,7.9',
      '2029,CSAI,Pending,DEMO004,,,',
      '2029,CSAI,<img src=x>,DEMO005,7,7,7',
      '2029,EE,Example Five,DEMO006,8.2,8,8.4',
      '2028,EE,Previous Year,DEMO007,9,9,9'].join('\n')
    const openFile=async text=>{
      await p.click('#showList')
      await p.setInputFiles('#file',{name:'test.csv',mimeType:'text/csv',buffer:Buffer.from(text)})
    }
    await openFile(csv)
    await p.waitForSelector('#clear')
    assert.equal(await p.locator('#rows tr').count(),2)
    await p.click('tr[data-branch="CSAI"] a')
    await p.waitForSelector('tr[data-person]')
    assert.equal(await p.locator('#rows tr').count(),5)
    assert.equal(await p.locator('#rows img').count(),0)
    assert(!(await p.innerText('#rows')).includes('DEMO006'))
    assert.equal(await p.locator('#rows td:first-child').allTextContents().then(a=>a.join(',')),'#1,#1,#3,#4,—')
    await p.fill('#query','demo002')
    assert.equal(await p.locator('#rows tr').count(),1)
    await p.click('td button')
    assert.equal(await p.innerText('#personName'),'Example Two')
    assert((await p.innerText('#grades')).includes('9.123'))
    await p.click('#closeProfile')
    await p.selectOption('#term','0')
    await p.waitForFunction(()=>document.querySelector('#rows tr td button')?.textContent==='Example Two')
    await p.fill('#query','three')
    assert.equal(await p.locator('#rows tr').count(),1)
    await p.fill('#query','')
    for(const width of [320,375,768,1280]){
      await p.setViewportSize({width,height:820})
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Horizontal overflow '+width)
      if(width===375||width===1280)await p.screenshot({path:'private-'+width+'.png'})
    }
    await p.click('#back')
    await p.click('[data-branch="EE"] a')
    await p.waitForSelector('tr[data-person]')
    assert((await p.innerText('#rows')).includes('DEMO006'))
    await p.selectOption('#year','2028')
    await p.click('[data-branch="EE"] a')
    await p.waitForSelector('tr[data-person]')
    assert((await p.innerText('#rows')).includes('DEMO007'))
    await p.click('#back')
    await p.waitForSelector('[data-branch]')
    await p.click('#clear')
    assert(!await p.evaluate(()=>document.body.textContent.includes('DEMO007')))
    await openFile(csv)
    await p.waitForSelector('#clear')
    assert.deepEqual(requests,[])
    assert(!p.url().includes('DEMO'))
    if(p.url().startsWith('http'))assert(await p.evaluate(()=>!localStorage.length&&!sessionStorage.length))
    await p.reload()
    assert(await p.locator('#clear').isHidden())
    assert(!(await p.innerText('body')).includes('DEMO'))
    assert.deepEqual(errors,[])
    console.log('Private branch views, local search, details, ties, missing scores, mobile layout, no network requests and clearing passed.')
  }finally{await browser.close()}
})()
