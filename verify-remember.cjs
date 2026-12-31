const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const fs=require('node:fs')
const path=require('node:path')
const temp=fs.realpathSync(require('node:os').tmpdir())
const dir=fs.mkdtempSync(path.join(temp,'pulse-verify-'))
const base=process.argv[2]||require('node:url').pathToFileURL(path.resolve('index.html')).href
const files=(y,code,label)=>({name:y+'.csv',mimeType:'text/csv',buffer:Buffer.from(
  'Year,Branch,Name,Roll No,CGPA,Sem 1,Sem 2\n'+
  [y,code,label,'SAMPLE101',8.21,8.30,8.12].join(',')+'\n'+
  [y,'EE','Example Student','SAMPLE202',8.50,8,9].join(',')
)})
const errors=[]
let context
async function launch(){
  context=await chromium.launchPersistentContext(dir,{channel:'chrome',headless:true,viewport:{width:375,height:820}})
  context.setDefaultTimeout(8000)
  await context.route('https://www.resulthubnsut.com/**',r=>r.fulfill({contentType:'text/html',body:'Public leaderboard'}))
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  return context.newPage()
}
async function ready(p){
  await p.waitForSelector('main:not([inert]) tbody tr')
}
async function save(p,data){
  await p.click('#showList')
  const opening=p.waitForEvent('filechooser')
  await p.click('#savePicker')
  const chooser=await opening
  assert(chooser.isMultiple())
  await chooser.setFiles(data)
  await p.waitForSelector('#viewer',{state:'hidden'})
  assert.equal(await p.innerText('#clear'),'Forget all')
}
;(async()=>{
  try{
    let p=await launch()
    await p.goto(base+'#2029/cgpa/MAC')
    await ready(p)
    await p.frameLocator('#embed iframe').getByText('Public leaderboard').waitFor()
    const requests=[]
    p.on('request',r=>requests.push(r.url()))
    await save(p,[files(2028,'IT','Sample Other'),files(2029,'MAC','Sample Math')])
    await p.waitForSelector('[data-person]')
    assert((await p.innerText('#rows')).includes('Sample Math'))
    assert(!(await p.innerText('#rows')).includes('SAMPLE202'))
    assert.deepEqual(requests,[])
    await context.close()
    p=await launch()
    await p.goto(base+'#2029/sem2/MAC')
    await ready(p)
    await p.waitForSelector('[data-person]')
    assert.match(await p.innerText('#rows'),/Sample Math/)
    assert.match(await p.innerText('#rows'),/8\.12/)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await p.screenshot({path:'remember.png'})
    await p.click('#back')
    await p.click('[data-branch="EE"] a')
    await p.waitForSelector('[data-person]')
    assert.match(await p.innerText('#rows'),/SAMPLE202/)
    await p.goto(base+'#2028/cgpa/IT')
    await p.waitForFunction(()=>document.querySelector('h1').textContent==='IT results')
    assert.match(await p.innerText('#rows'),/Sample Other/)
    await save(p,[files(2028,'IT','Updated Class')])
    await p.reload()
    await ready(p)
    assert.match(await p.innerText('#rows'),/Updated Class/)
    const second=await context.newPage()
    await second.goto(base+'#2029/cgpa/MAC')
    await second.waitForSelector('[data-person]')
    assert.match(await second.innerText('#rows'),/Sample Math/)
    await p.click('#clear')
    for(const tab of [p,second]){
      await tab.waitForSelector('#clear',{state:'hidden'})
      assert(!(await tab.innerText('body')).includes('SAMPLE'))
    }
    await p.reload()
    await ready(p)
    assert(await p.isHidden('#clear'))
    assert.deepEqual(errors,[])
    console.log('Passed multiple files, automatic restoration after Chrome restart, direct branch links, class updates, cross-tab removal and reload.')
  }finally{
    await context?.close()
    if(path.dirname(fs.realpathSync(dir))===temp && path.basename(dir).startsWith('pulse-verify-')){
      fs.rmSync(dir,{recursive:true,maxRetries:3})
    }
  }
})()
