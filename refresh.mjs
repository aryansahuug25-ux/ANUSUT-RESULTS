// Read the public class pages in memory. Only save summaries and score frequencies.
// Each semester is aggregated independently. No names, roll numbers or transcripts.
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const semesters = ['I','II','III','IV','V','VI','VII','VIII']
const years = [2026,2027,2028,2029]
const url = 'https://www.resulthubdtu.com/NSUT/Results/'
const old = JSON.parse(readFileSync('stats.js','utf8').trim().split('const results=')[1].split('\n')[0])
const results = {}
const counts = {}

function parsePage(html, year) {
  // Only decode JSON string literals, never execute scripts from the remote site.
  const stream = [...html.matchAll(/\.rsc\.push\((.*?)\)<\/script>/gs)]
    .map(m => JSON.parse(m[1])).join('')
  const start = stream.indexOf('"initialData":')
  const end = stream.indexOf(',"initialDisciplines":',start)
  assert(start >= 0 && end > start && stream.slice(start-100,start).includes('"year":"'+year+'"'), 'Unrecognized class page')
  const data = JSON.parse(stream.slice(start+14,end))
  assert(Array.isArray(data) && data.length>1000, 'Incomplete page')
  return data
}
function numeric(s) {
  assert(typeof s==='string' && /^\d+(\.\d+)?$/.test(s) && +s<=10, 'Unexpected score format')
  return +s
}
function aggregate(data, year) {
  const terms = semesters.filter(s=>data.some(row=>row['SEM_'+s]!=='0'))
  assert(terms.length >= old[year].length-1 && terms.every((t,i)=>t===semesters[i]), 'Missing semester')
  const groups = Array.from({length:terms.length+1},()=>new Map([['All',[]]]))
  for(const row of data) {
    const code = row.Discipline
    assert(/^[A-Z][A-Z0-9-]{0,12}$/.test(code),'Unexpected branch code')
    // A literal "0" is the source's blank dash. "0.00" is a real zero.
    const scores = terms.map(t=>['0','RL','5..40'].includes(row['SEM_'+t]) ? null : numeric(row['SEM_'+t]))
    if(scores.every(s=>s===null)) continue
    scores.push(numeric(row.CUMULATIVE_GPA))
    scores.forEach((s,i)=>{
      if(s===null) return
      const g = groups[i]
      if(!g.has(code)) g.set(code,[])
      g.get('All').push(s)
      g.get(code).push(s)
    })
  }
  counts[year]=[]
  results[year]=groups.map((group,i)=>{
    const baseline = i===terms.length ? old[year].at(-1) : i<old[year].length-1 ? old[year][i] : null
    assert(group.size>10 && group.get('All').length>1000,'Partial term')
    if(baseline) assert(group.get('All').length>=baseline[0][1]*.95 && baseline.slice(1).every(([code])=>group.has(code)), 'Unexpected drop in coverage')
    const freq = counts[year][i]={}
    return [...group].map(([code,a])=>{
      a.sort((x,y)=>x-y)
      const n=a.length
      if(code!=='All') {
        const map=new Map()
        for(const score of a) map.set(score,(map.get(score)||0)+1)
        freq[code]=[...map].reverse().flat()
      }
      return [code,n,a[0],(a[n>>1]+a[(n-1)>>1])/2,a.at(-1)]
    })
  })
  console.log(year, data.length, 'entries;', groups.at(-1).size-1,'branches;',terms.length,'semesters')
}
for(const year of years){
  const html = execFileSync('curl',['-fsS','--max-time','45','--retry','2',url+year],{encoding:'utf8',maxBuffer:16*1024*1024})
  aggregate(parsePage(html,year),year)
}
const stamp = new Date().toISOString().slice(0,10)
writeFileSync('stats.tmp','const results='+JSON.stringify(results)+'\nconst frequencies='+JSON.stringify(counts)+'\nconst refreshed="'+stamp+'"\n')
renameSync('stats.tmp','stats.js')
