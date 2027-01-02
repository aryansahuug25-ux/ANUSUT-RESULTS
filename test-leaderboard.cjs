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
const ranked=Leaderboard.providerClass(sample)
const group=Leaderboard.branchRows(ranked,'UCA')
assert.deepEqual(group.map(s=>s.rank),[1,1,3,4])
assert.deepEqual(group.map(s=>s.classRank),[2,2,5,6])
assert.deepEqual(group.map(s=>s.percentile),[75,75,25,0])
assert.deepEqual(sample.map(s=>s.rank),[1,2,2,2,5,6])
const scores=[10,9,9,9,8,0,null]
const rows=[...sample,{code:'UEE'}].map(({code},i)=>({code,score:scores[i]}))
const positions=Leaderboard.rankClass(rows,row=>row.score)
const all=Leaderboard.rankedView(positions,null)
assert.deepEqual(all.map(s=>[s.branchRank,s.classRank]),[[1,1],[1,2],[2,2],[1,2],[3,5],[4,6],[null,null]])
assert.deepEqual(all.map(s=>s.rank),all.map(s=>s.classRank))
assert.equal(all[6].percentile,null)
const selected=Leaderboard.rankedView(positions,'UCA')
assert.deepEqual(selected.map(s=>[s.branchRank,s.classRank]),[[1,2],[1,2],[3,5],[4,6]])
assert.deepEqual(selected.map(s=>s.rank),[1,1,3,4])
assert.deepEqual(selected.map(s=>s.percentile),[100,100,50,25])
const histories=rows.map(({code,score},i)=>({
  code,cgpa:score,semesters:new Map([[1,score],[2,scores.at(-i-1)]]),repeats:i===1?1:0
}))
const pair=({branchRank,classRank})=>[branchRank,classRank]
for(const [i,row] of histories.entries()){
  assert.deepEqual(pair(Leaderboard.profileRank(histories,row,0)),pair(all[i]))
}
assert.deepEqual(pair(Leaderboard.profileRank(histories,histories[4],1)),[4,6])
assert.deepEqual(pair(Leaderboard.profileRank(histories,histories[4],2)),[1,2])
assert.deepEqual(pair(Leaderboard.profileRank(histories,histories[0],2)),[null,null])
assert.deepEqual(pair(Leaderboard.profileRank(histories,histories[5],1)),[5,7])
assert.deepEqual(pair(Leaderboard.profileRank(histories,histories[4],1,false)),[4,null])
console.log('Verified '+count+' branch and term mappings.')
