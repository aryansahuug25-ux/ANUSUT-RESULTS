import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const [a,b,c] = readFileSync(process.argv[2]||'stats.js','utf8').trim().split(/\r?\n/)
const results = JSON.parse(a.slice('const results='.length))
const frequencies = JSON.parse(b.slice('const frequencies='.length))
assert.match(c,/^const refreshed="\d{4}-\d\d-\d\d"$/)
let views=0
function verify([code,count,low,median,high],scores) {
  scores.sort((x,y)=>x-y)
  assert.equal(count,scores.length,code)
  assert.equal(low,scores[0])
  assert.equal(high,scores.at(-1))
  assert.equal(median,(scores[count>>1]+scores[(count-1)>>1])/2)
}
for(const [year,terms] of Object.entries(results)){
  assert.match(year,/^20\d\d$/)
  assert.equal(terms.length,frequencies[year].length)
  for(const [i,[overall,...branches]] of terms.entries()) {
    const byBranch=frequencies[year][i]
    const all=[]
    assert.equal(branches.length,Object.keys(byBranch).length)
    for(const row of branches) {
      const code=row[0]
      assert.match(code,/^[A-Z][A-Z0-9-]{0,12}$/)
      const pairs=byBranch[code]
      const scores=[]
      for(let j=0;j<pairs.length;j+=2) {
        const score=pairs[j], count=pairs[j+1]
        assert(Number.isFinite(score)&&score>=0&&score<=10)
        assert(j===0||score<pairs[j-2])
        assert(Number.isInteger(count)&&count>0&&count<=row[1])
        for(let k=0;k<count;k++) scores.push(score)
      }
      verify(row,scores)
      all.push(...scores)
      views++
    }
    verify(overall,all)
  }
}
console.log('Verified all '+views+' branch rankings against their summary statistics.')
