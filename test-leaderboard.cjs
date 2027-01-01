const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const {results,Leaderboard}=vm.runInNewContext(fs.readFileSync('stats.js','utf8')+'\n'+fs.readFileSync('leaderboard.js','utf8')+'\n;({results,Leaderboard})',{URL,URLSearchParams})
let count=0
for(const [year,terms] of Object.entries(results)){
  const seen=new Set()
  for(const rows of terms)for(const [branch] of rows.slice(1)){
    const link=Leaderboard.filters(year,branch)
    assert(link,year+' '+branch)
    assert.equal(+link.batch,Number(year)-4)
    assert.match(link.code,/^U[A-Z]{2}$/)
    assert(Leaderboard.branches(year,link.code,rows).includes(branch))
    seen.add(branch)
    count++
  }
  assert.equal(Leaderboard.filters(year,'All').code,null)
  const links=[...seen].map(b=>Leaderboard.filters(year,b).code)
  assert.equal(new Set(links).size,seen.size-(year==='2028'?1:0))
}
assert.equal(Leaderboard.filters('2029','MAC').code,'UCM')
assert.equal(Leaderboard.filters('2027','GI').code,'UCG')
assert.equal(Leaderboard.filters('2028','GI').code,'UGI')
assert.equal(Leaderboard.filters('2028','BS').combined,true)
assert.equal(Leaderboard.filters('2029','BT').combined,false)
assert.equal(Leaderboard.filters('2029','unknown'),null)
const sample=[['UEE',1],['UCA',2],['UEE',2],['UCA',2],['UCA',5],['UCA',6]]
  .map(([code,rank])=>({code,rank}))
const group=Leaderboard.branchRows(sample,'UCA')
assert.deepEqual(group.map(s=>s.rank),[1,1,3,4])
assert.deepEqual(group.map(s=>s.percentile),[75,75,25,0])
assert.deepEqual(sample.map(s=>s.rank),[1,2,2,2,5,6])
console.log('Verified '+count+' branch and term mappings.')
