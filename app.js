'use strict'
const el = id => document.getElementById(id)
const year = el('year'), term = el('term'), query = el('query')
const labels = ['Branch','Students','Low','Median','High']
const icons = ['M4 18V9 M12 18V4 M20 18V12','M5 18L19 4M6 4H19V17','M5 5L19 19M6 19H19V6','M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M1 21q0-6 7-6t7 6M16 5q6 3 0 6M18 15q4 1 4 6']
const fmt = x => x==null?'—':(Math.round((x+1e-10)*100)/100).toFixed(2)
const pageSize = 25
let branch, metric, summary, rankings, visible, page, key, dir
let privateClasses=new Map(), activeClass, namedView=false
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

function route(code='') {
  return '#' + [year.value, term.value==='-1'?'cgpa':'sem'+(+term.value+1), code].filter(Boolean).join('/')
}

function openView() {
  el('viewer').close()
  el('dialog').close()
  el('profile').close()
  const [batch, selection, code] = location.hash.slice(1).split('/')
  year.value = Object.hasOwn(results,batch) ? batch : year.options[0].value
  activeClass=privateClasses.get(year.value)
  const terms = activeClass?.terms || results[year.value]
  term.replaceChildren()
  if(terms.at(-1)[0][1]) term.add(new Option('Cumulative CGPA',-1))
  terms.slice(0,-1).forEach((t,i)=>{
    if(!t[0][1]) return
    term.add(new Option('Semester '+(i+1),i))
    if(selection==='sem'+(i+1)) term.value=i
  })
  summary = terms.at(+term.value)
  branch = summary.slice(1).find(row=>row[0]===code)?.[0]
  namedView=!!(branch && activeClass)
  metric = term.value==='-1'?'CGPA':'SGPA'
  const source = 'https://www.resulthubdtu.com/NSUT/Results/'+year.value
  for (const id of ['source','named','byName','external']) el(id).href=source
  el('title').textContent=branch ? branch+' results' : 'Results dashboard'
  document.title = el('title').textContent+' · '+year.value+' | NSUT Pulse'
  el('heading').textContent=namedView?'Student results':branch?'Student rankings':'Branch comparison'
  el('back').href=route()
  el('help').textContent=branch?'One row per student, ranked by '+metric+'. Tied scores share a rank.':'Select a branch to view individual scores and ranks.'
  el('code').textContent=branch||''
  if(activeClass) el('help').textContent=namedView?'Select a name to see all semester grades.':'Choose a branch to see names, roll numbers and scores from your file.'
  for (const id of ['back','distribution']) el(id).hidden=!branch
  el('privacy').hidden=!branch||namedView
  el('csv').hidden=!!branch||!!activeClass
  el('clear').hidden=!privateClasses.size
  el('find').hidden=!branch||!!privateClasses.size
  el('lookup').lastChild.textContent=privateClasses.size?(activeClass?(branch?'Search roster':'Search branches'):'Private roster'):'Find student'
  el('source').hidden=!!privateClasses.size
  el('accessTitle').textContent=activeClass?'Private roster · Class of '+year.value:'Private student roster'
  el('accessHint').textContent=activeClass?
    (namedView?activeClass.groups.get(branch).length+' in '+branch:activeClass.students.length+' students')+' · This tab only · Clears on reload':
    privateClasses.size?'Showing public results. Private classes in this tab: '+[...privateClasses.keys()].join(', ')+'.':
    'Open a class file once to see names, roll numbers and grades in each branch.'
  el('importLabel').textContent=privateClasses.size?'Replace file':'Open roster'
  if(activeClass?.students.some(s=>s.duplicate)) el('accessHint').textContent+=' Repeated roll numbers in the source are flagged and kept separate.'
  document.querySelector('table').classList.toggle('people',namedView)
  document.querySelector('table').classList.toggle('ranking',!!branch)
  query.value=''
  query.placeholder=namedView?'Name, roll no. or score':branch?'Filter by '+metric:'Search branch'
  query.setAttribute('aria-label',query.placeholder)
  query.inputMode=branch&&!namedView?'decimal':'search'
  page=0
  key=branch?0:3
  dir=branch?1:-1
  const stats=branch?summary.find(row=>row[0]===branch):summary[0]
  el('cards').innerHTML=[3,4,2,1].map((k,i)=>`
    <article>${['Median '+metric,'Highest '+metric,'Lowest '+metric,activeClass?'Graded students':'Students'][i]}
      <b>${k===1?stats[k].toLocaleString('en-US'):fmt(stats[k])}</b>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>
    </article>`).join('')
  rankings=[]
  if(branch) buildRanking(stats[1])
  render()
}

function buildRanking(total) {
  const pairs=namedView?[]:frequencies[year.value].at(+term.value)[branch]
  rankings=[]
  const bins=Array(10).fill(0)
  if(namedView){
    rankings=Roster.rank(activeClass.groups.get(branch),+term.value)
    for(const row of rankings) if(row[3]!=null) bins[Math.min(9,Math.floor(row[3]))]++
  }
  for(let i=0;i<pairs.length;i+=2) {
    const score=pairs[i], tied=pairs[i+1]
    const rank=rankings.length+1
    const percentile=(total-rank+1)*100/total
    bins[Math.min(9,Math.floor(score))]+=tied
    for(let j=0;j<tied;j++) rankings.push([rank,score,percentile,tied])
  }
  const peak=Math.max(1,...bins)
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
    <td>${n?`<div class="track"><i style="left:${low*10}%;width:${10*(high-low)}%"></i><em style="left:${median*10}%"></em></div>`:'Awaiting grades'}</td>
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

function personRow([rank,name,roll,score,percentile,person],i) {
  return `<tr data-person="${page*pageSize+i}">
    <td>${rank==null?'—':'#'+rank}</td>
    <td><button type="button">${escapeHTML(name)}</button><small>${escapeHTML(roll)}</small>${person.duplicate?'<span class="duplicate">Repeated roll number</span>':''}</td>
    <td>${escapeHTML(roll)}</td><td>${score==null?'—':scoreText(score)}</td>
    <td>${percentile==null?'—':percentile.toFixed(1)+'%'}</td>
  </tr>`
}
function render() {
  const search=query.value.trim().toUpperCase()
  const columns=namedView?['Rank','Name','Roll number',metric,'Percentile']:branch?['Branch rank',metric,'Percentile']:labels
  const rows=namedView?rankings.filter(([,name,roll,score])=>name.toUpperCase().includes(search)||roll.includes(search)||(score!=null&&scoreText(score).startsWith(search))):
    branch?rankings.filter(row=>scoreText(row[1]).startsWith(search)):
    summary.slice(1).filter(row=>row[0].includes(search))
  visible=rows.sort((a,b)=>{
    if(a[key]==null||b[key]==null) return Number(a[key]==null)-Number(b[key]==null)
    return dir*(typeof a[key]==='string'?a[key].localeCompare(b[key]):a[key]-b[key])
  })
  el('count').textContent=visible.length
  el('head').innerHTML=columns.map((label,i)=>`
    <th scope="col" aria-sort="${key===i?dir===1?'ascending':'descending':'none'}">
      <button data-index="${i}">${label} ${key===i?dir===1?'↑':'↓':'↕'}</button>
    </th>`).join('')+(namedView?'':'<th>'+(branch?metric:'Score range')+' · 0 – 10</th>')
  const start=page*pageSize
  const subset=branch?visible.slice(start,start+pageSize):visible
  el('rows').innerHTML=subset.map(namedView?personRow:branch?scoreRow:branchRow).join('')||
    '<tr><td colspan="'+columns.length+'">No matching '+(namedView?'student':branch?'score':'branch')+'</td>'+(namedView?'':'<td></td>')+'</tr>'
  el('csv').disabled=!visible.length
  el('pager').hidden=!branch||visible.length<=pageSize
  el('range').textContent=(start+1)+'–'+(start+subset.length)+' of '+visible.length
  el('prev').disabled=page===0
  el('next').disabled=start+pageSize>=visible.length
}
el('rows').onclick=e=>{
  const person=e.target.closest('[data-person]')
  if(person) {
    const student=visible[+person.dataset.person][5]
    el('personName').textContent=student.name
    el('personInfo').textContent=[student.roll,student.branch,'Class of '+student.year].join(' · ')
    if(student.duplicate)el('personInfo').textContent+=' · Repeated roll number in source'
    el('grades').replaceChildren()
    for(const i of [8,0,1,2,3,4,5,6,7]){
      if(!activeClass.terms[i][0][1])continue
      const label=document.createElement('dt'), score=document.createElement('dd')
      label.textContent=i===8?'Cumulative CGPA':'Semester '+(i+1)+' SGPA'
      score.textContent=student.grades[i]?.toFixed(i===8?3:2)??'—'
      el('grades').append(label,score)
    }
    el('profile').showModal()
    return
  }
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

el('showList').onclick=()=>{
  el('defaultYear').textContent='Without a Year column the class is '+year.value+'.'
  el('external').textContent='class of '+year.value+' ↗'
  el('issue').textContent=''
  el('viewer').showModal()
}
el('dismiss').onclick=()=>el('viewer').close()
el('closeProfile').onclick=()=>el('profile').close()
function forgetProfile(){
  for(const id of ['personName','personInfo','grades']) el(id).replaceChildren()
}
el('profile').onclose=forgetProfile
let loadVersion=0
el('viewer').onclose=()=>{
  loadVersion++
  el('file').value=''
}
el('file').onchange=async()=>{
  const file=el('file').files[0]
  if(!file)return
  const version=++loadVersion
  el('issue').textContent='Reading in this tab…'
  try {
    if(file.size>20*1024*1024)throw new Error('Choose a file smaller than 20 MB.')
    const text=await file.text()
    if(version!==loadVersion||!el('viewer').open)return
    const data=Roster.parse(text,year.value,Object.keys(results))
    const batch=data.has(year.value)?year.value:data.keys().next().value
    const cls=data.get(batch)
    const code=cls.groups.has(branch)?branch:''
    const i=cls.terms.at(+term.value)[0][1]?+term.value:
      cls.terms.at(-1)[0][1]?-1:cls.terms.findIndex(t=>t[0][1])
    privateClasses=data
    history.replaceState(null,'','#'+batch+'/'+(i===-1?'cgpa':'sem'+(i+1))+(code?'/'+code:''))
    openView()
    window.scrollTo(0,0)
  } catch(error) {
    el('file').value=''
    el('issue').textContent=error.name==='Error'?error.message:'Could not read this file. Try the CSV template.'
  }
}
function clearRoster(){
  loadVersion++
  privateClasses.clear()
  el('file').value=''
  forgetProfile()
  openView()
}
el('clear').onclick=clearRoster
window.addEventListener('pagehide',()=>{ if(privateClasses.size) clearRoster() })
el('lookup').onclick=el('find').onclick=()=>{
  if(privateClasses.size) {
    if(!activeClass){year.value=privateClasses.keys().next().value;year.onchange();return}
    query.focus()
    query.scrollIntoView({block:'center'})
    return
  }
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
  const terms=privateClasses.get(year.value)?.terms
  const result=terms&&!terms.at(-1)[0][1]?'sem'+(terms.findIndex(t=>t[0][1])+1):'cgpa'
  location.hash='#'+year.value+'/'+result
}
term.onchange=()=>{location.hash=route(branch)}
query.oninput=()=>{page=0;render()}
window.onhashchange=()=>{
  openView()
  window.scrollTo(0,0)
  el('title').focus({preventScroll:true})
}
openView()
