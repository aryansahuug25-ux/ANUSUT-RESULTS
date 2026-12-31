'use strict'
const el = id => document.getElementById(id)
const year = el('year'), term = el('term'), query = el('query')
const labels = ['Branch','Students','Low','Median','High']
const icons = ['M4 18V9 M12 18V4 M20 18V12','M5 18L19 4M6 4H19V17','M5 5L19 19M6 19H19V6','M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M1 21q0-6 7-6t7 6M16 5q6 3 0 6M18 15q4 1 4 6']
const fmt = x => (Math.round((x+1e-10)*100)/100).toFixed(2)
const pageSize = 25
let branch, metric, summary, rankings, visible, page, key, dir

function route(code='') {
  return '#' + [year.value, term.value==='-1'?'cgpa':'sem'+(+term.value+1), code].filter(Boolean).join('/')
}

function openView() {
  el('viewer').close()
  el('dialog').close()
  const [batch, selection, code] = location.hash.slice(1).split('/')
  year.value = Object.hasOwn(results,batch) ? batch : year.options[0].value
  const terms = results[year.value]
  term.replaceChildren(new Option('Cumulative CGPA',-1))
  terms.slice(0,-1).forEach((_,i)=>{
    term.add(new Option('Semester '+(i+1),i))
    if(selection==='sem'+(i+1)) term.value=i
  })
  summary = terms.at(+term.value)
  branch = summary.slice(1).find(row=>row[0]===code)?.[0]
  metric = term.value==='-1'?'CGPA':'SGPA'
  const source = 'https://www.resulthubdtu.com/NSUT/Results/'+year.value
  for (const id of ['source','named','byName','external']) el(id).href=source
  el('title').textContent=branch ? branch+' results' : 'Results dashboard'
  document.title = el('title').textContent+' · '+year.value+' | NSUT Pulse'
  el('heading').textContent=branch?'Student rankings':'Branch comparison'
  el('back').href=route()
  el('help').textContent=branch?'One row per student, ranked by '+metric+'. Tied scores share a rank.':'Select a branch to view individual scores and ranks.'
  el('code').textContent=branch||''
  for (const id of ['back','distribution','privacy','access']) el(id).hidden=!branch
  el('csv').hidden=!!branch
  document.querySelector('table').classList.toggle('ranking',!!branch)
  query.value=''
  query.placeholder=branch?'Filter by '+metric:'Search branch'
  query.setAttribute('aria-label',query.placeholder)
  query.inputMode=branch?'decimal':'search'
  page=0
  key=branch?0:3
  dir=branch?1:-1
  const stats=branch?summary.find(row=>row[0]===branch):summary[0]
  el('cards').innerHTML=[3,4,2,1].map((k,i)=>`
    <article>${['Median '+metric,'Highest '+metric,'Lowest '+metric,'Students'][i]}
      <b>${k===1?stats[k].toLocaleString('en-US'):fmt(stats[k])}</b>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>
    </article>`).join('')
  if(branch) buildRanking(stats[1])
  render()
}

function buildRanking(total) {
  const pairs=frequencies[year.value].at(+term.value)[branch]
  rankings=[]
  const bins=Array(10).fill(0)
  for(let i=0;i<pairs.length;i+=2) {
    const score=pairs[i], tied=pairs[i+1]
    const rank=rankings.length+1
    const percentile=(total-rank+1)*100/total
    bins[Math.min(9,Math.floor(score))]+=tied
    for(let j=0;j<tied;j++) rankings.push([rank,score,percentile,tied])
  }
  const peak=Math.max(...bins)
  el('chartLabel').textContent='Students by '+metric+' interval'
  el('chart').innerHTML=bins.map((n,i)=>`
    <div class="bin ${n===peak?'peak':''}">
      <b>${n}</b><i style="height:${n/peak*72+1}px"></i>${i}–${i+1}
    </div>`).join('')
}

function branchRow([code,n,low,median,high]) {
  return `<tr data-branch="${code}">
    <td><a href="${route(code)}" aria-label="View ${code} results">${code}</a></td>
    <td>${n}</td><td>${fmt(low)}</td><td>${fmt(median)}</td><td>${fmt(high)}</td>
    <td><div class="track"><i style="left:${low*10}%;width:${10*(high-low)}%"></i><em style="left:${median*10}%"></em></div></td>
  </tr>`
}

const scoreText = score => score.toFixed(metric==='CGPA'?3:2)
function scoreRow([rank,score,percentile,tied]) {
  return `<tr>
    <td>#${rank}${tied>1?'<span>Tied × '+tied+'</span>':''}</td>
    <td>${scoreText(score)}</td><td>${percentile.toFixed(1)}%</td>
    <td><div class="track"><i style="width:${score*10}%"></i></div></td>
  </tr>`
}

function render() {
  const search=query.value.trim().toUpperCase()
  const columns=branch?['Branch rank',metric,'Percentile']:labels
  const rows=branch?rankings.filter(row=>scoreText(row[1]).startsWith(search)):
    summary.slice(1).filter(row=>row[0].includes(search))
  visible=rows.sort((a,b)=>dir*(typeof a[key]==='string'?a[key].localeCompare(b[key]):a[key]-b[key]))
  el('count').textContent=visible.length
  el('head').innerHTML=columns.map((label,i)=>`
    <th scope="col" aria-sort="${key===i?dir===1?'ascending':'descending':'none'}">
      <button data-index="${i}">${label} ${key===i?dir===1?'↑':'↓':'↕'}</button>
    </th>`).join('')+'<th>'+(branch?metric:'Score range')+' · 0 – 10</th>'
  const start=page*pageSize
  const subset=branch?visible.slice(start,start+pageSize):visible
  el('rows').innerHTML=subset.map(branch?scoreRow:branchRow).join('')||
    '<tr><td colspan="'+columns.length+'">No matching '+(branch?'score':'branch')+'</td><td></td></tr>'
  el('csv').disabled=!visible.length
  el('pager').hidden=!branch||visible.length<=pageSize
  el('range').textContent=(start+1)+'–'+(start+subset.length)+' of '+visible.length
  el('prev').disabled=page===0
  el('next').disabled=start+pageSize>=visible.length
}
el('rows').onclick=e=>{
  if(e.target.closest('a')||e.ctrlKey||e.metaKey)return
  const row=e.target.closest('[data-branch]')
  if(row) location.hash=route(row.dataset.branch)
}
el('head').onclick=e=>{
  if(!e.target.matches('button'))return
  const i=+e.target.dataset.index
  dir=i===key?-dir:i?-1:1
  key=i
  page=0
  render()
  el('head').querySelectorAll('button')[key].focus({preventScroll:true})
}
function changePage(step){
  page+=step
  render()
  el('heading').scrollIntoView({block:'start'})
}
el('prev').onclick=()=>changePage(-1)
el('next').onclick=()=>changePage(1)
el('csv').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([[labels,...visible].map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
  link.download='NSUT-'+year.value+'-'+term.selectedOptions[0].text+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

const frame=el('viewer').querySelector('iframe')
el('showList').onclick=()=>{
  el('viewerTitle').textContent='ResultHub Delhi · '+year.value
  el('instructions').textContent='Select '+branch+' in the branch menu below to see names, roll numbers and semester grades. The list opens on Cumulative.'
  el('viewer').showModal()
  frame.src=el('source').href
}
el('dismiss').onclick=()=>el('viewer').close()
el('viewer').onclose=()=>frame.removeAttribute('src')
el('lookup').onclick=el('find').onclick=()=>{
  el('context').textContent='NSUT · Class of '+year.value
  el('dialog').showModal()
}
el('close').onclick=()=>el('dialog').close()
el('dialog').onclose=()=>el('report').reset()
el('report').onsubmit=e=>{
  e.preventDefault()
  const roll=el('roll').value.toUpperCase()
  window.open('https://www.resulthubdtu.com/NSUT/StudentProfile/'+year.value+'/'+encodeURIComponent(roll),'_blank','noopener,noreferrer')
  el('dialog').close()
}
el('updated').dateTime=refreshed
el('updated').textContent=new Date(refreshed+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
Object.keys(results).reverse().forEach(y=>year.add(new Option(y,y)))
year.onchange=()=>{
  term.value='-1'
  location.hash=route()
}
term.onchange=()=>{location.hash=route(branch)}
query.oninput=()=>{page=0;render()}
window.onhashchange=()=>{
  openView()
  window.scrollTo(0,0)
  el('title').focus({preventScroll:true})
}
openView()
