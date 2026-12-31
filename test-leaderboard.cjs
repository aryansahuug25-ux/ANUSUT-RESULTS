const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {results,Leaderboard}=vm.runInNewContext(fs.readFileSync('stats.js','utf8')+'\n'+fs.readFileSync('leaderboard.js','utf8')+'\n;({results,Leaderboard})',{URL,URLSearchParams})
let count=0
for(const [year,terms] of Object.entries(results)){
  const seen=new Set()
  for(const rows of terms)for(const [branch] of rows.slice(1)){
    const link=Leaderboard.link(year,branch)
    assert(link,year+' '+branch)
    const url=new URL(link.url)
    assert.equal(url.origin,'https://www.resulthubnsut.com')
    assert.equal(url.pathname,'/result')
    assert.equal(url.searchParams.get('college'),'nsut')
    assert.equal(+url.searchParams.get('batch'),Number(year)-4)
    assert.match(url.searchParams.get('branch'),/^U[A-Z]{2}$/)
    assert.equal(url.searchParams.get('page'),'1')
    seen.add(branch)
    count++
  }
  const links=[...seen].map(b=>Leaderboard.link(year,b).url)
  assert.equal(new Set(links).size,seen.size-(year==='2028'?1:0))
}
assert.equal(Leaderboard.link('2029','MAC').code,'UCM')
assert.equal(Leaderboard.link('2027','GI').code,'UCG')
assert.equal(Leaderboard.link('2028','GI').code,'UGI')
assert.equal(Leaderboard.link('2028','BS').combined,true)
assert.equal(Leaderboard.link('2029','BT').combined,false)
assert.equal(Leaderboard.link('2029','unknown'),null)
console.log('Verified '+count+' ResultHub NSUT branch and term links.')
