'use strict'
const el = id => document.getElementById(id)
const year = el('year'), term = el('term'), query = el('query')
const labels = ['Branch','Students','Low','Median','High']
const icons = ['M4 18V9 M12 18V4 M20 18V12','M5 18L19 4M6 4H19V17','M5 5L19 19M6 19H19V6','M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M1 21q0-6 7-6t7 6M16 5q6 3 0 6M18 15q4 1 4 6']
const fmt = x => x==null?'—':(Math.round((x+1e-10)*100)/100).toFixed(2)
let branch, metric, summary, rankings, visible, key, dir
let privateClasses=new Map(), activeClass, namedView=false
let hasSaved=false
let leaving=false
const memoryLabel=cls=>cls.savedAt?'Saved here on '+new Date(cls.savedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'This tab only · Clears on reload'
const escapeHTML = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

function route(code='') {
  return '#' + [year.value, term.value==='-1'?'cgpa':'sem'+(+term.value+1), code].filter(Boolean).join('/')
}

let publicView='', analysis=false, classQuery=''
function officialTerm(){
  if(activeClass||+term.value<0||typeof gazette==='undefined')return null
  return gazette[year.value+'-'+(+term.value+1)]
}
function showScores(){
  const live=!!publicView&&!analysis
  const preview=live&&el('live').classList.contains('pendingList')
  el('scores').hidden=live&&!preview
  el('scores').classList.toggle('preview',preview)
  if(publicView){
    el('heading').textContent=preview?'Anonymous score rankings':'Score rankings'
    el('help').textContent=preview?'Score snapshot · '+el('updated').textContent:
      'Ranked by '+metric+'. Tied scores share a rank.'
  }
  if(!el('scores').hidden&&!el('rows').childElementCount)render()
}
el('live').addEventListener('previewchange',showScores)
function selectTab(showAnalysis) {
  analysis=showAnalysis
  const live=!!publicView&&!analysis
  el('studentsTab').setAttribute('aria-pressed',String(live))
  el('analysisTab').setAttribute('aria-pressed',String(analysis))
  el('live').hidden=!live
  el('distribution').hidden=live||!branch
  showScores()
  if(live)queueMicrotask(LiveResults.resume)
}
el('studentsTab').onclick=()=>selectTab(false)
el('analysisTab').onclick=()=>selectTab(true)
function showLeaderboard() {
  const live=(!activeClass && !leaving) ? Leaderboard.filters(year.value,branch) : null
  const id=live?year.value+'/'+branch:''
  if(publicView!==id)analysis=false
  publicView=id
  el('summaryIntro').hidden=!live
  selectTab(analysis)
  LiveResults.open(live?{...live,label:live.combined?'BT + BS':branch}:null,+term.value,
    branch==='All'?classQuery:'',activeClass||leaving?null:year.value)
  classQuery=''
}

function defaultResult(batch){
  if(privateClasses.has(batch)||typeof gazette==='undefined')return 'cgpa'
  const n=results[batch].length-1
  return gazette[batch+'-'+n]?.reader?'sem'+n:'cgpa'
}

function openView() {
  el('viewer').close()
  el('profile').close()
  const [batch, selection, code] = location.hash.slice(1).split('/')
  year.value = Object.hasOwn(results,batch) ? batch : [...privateClasses.keys()].sort().at(-1) || year.options[0].value
  activeClass=privateClasses.get(year.value)
  const terms = activeClass?.terms || results[year.value]
  const preferred = selection || defaultResult(year.value)
  const cohort=!activeClass&&typeof cohorts!=='undefined'&&cohorts[year.value]
  term.replaceChildren()
  if(terms.at(-1)[0][1]) term.add(new Option(cohort?'Calculated CGPA':'Cumulative CGPA',-1))
  terms.slice(0,-1).forEach((t,i)=>{
    if(!t[0][1]) return
    term.add(new Option('Semester '+(i+1),i))
    if(preferred==='sem'+(i+1)) term.value=i
  })
  summary = terms.at(+term.value)
  const report=officialTerm()
  const info=el('scoreSource')
  info.hidden=!!activeClass
  info.classList.toggle('official',!!report)
  info.textContent=report?'NSUT gazette · Semester '+(+term.value+1)+' · Regular B.Tech'+
    (report.ungraded?' · '+report.ungraded+' ungraded in class':''):cohort?'NSUT gazettes · Calculated CGPA · Available regular semesters':'Score summary · ResultHub Delhi'
  const selected=(report||cohort)&&year.value==='2028'&&code==='BS'?'BT':code
  branch = !activeClass&&selected==='All'?'All':summary.slice(1).find(row=>row[0]===selected)?.[0]
  namedView=!!(branch && activeClass)
  metric = term.value==='-1'?'CGPA':'SGPA'
  el('overview').href=route()
  el('overview').classList.toggle('active',branch!=='All')
  el('source').href=route('All')
  el('source').classList.toggle('active',branch==='All')
  document.body.classList.remove('searchOpen')
  el('title').textContent=branch==='All'?'Class of '+year.value+' rankings':branch ? branch+' results' : 'Results dashboard'
  document.title = el('title').textContent+' · '+year.value+' | NSUT Pulse'
  el('heading').textContent=namedView?'Student results':branch?'Score rankings':'Branch comparison'
  el('back').href=route()
  el('help').textContent=branch?'Ranked by '+metric+'. Tied scores share a rank.':'Select a branch to see names, roll numbers and results.'
  el('finder').hidden=!!branch||!!activeClass
  el('finderHint').textContent='Search the class of '+year.value+' and compare each semester with the branch median.'
  el('roll').value=''
  if(activeClass) el('help').textContent=namedView?'Select a name to see all semester grades.':'Choose a branch to see names, roll numbers and scores from your file.'
  for (const id of ['back','distribution']) el(id).hidden=!branch
  el('privacy').hidden=!branch||namedView
  el('csv').hidden=!!branch||!!activeClass
  el('clear').hidden=!privateClasses.size&&!hasSaved
  el('clear').textContent=hasSaved?'Forget all':'Clear roster'
  el('clear').title=hasSaved?'Remove all rosters from this browser and tab':'Close the roster in this tab'
  el('lookup').ariaLabel=activeClass?(branch?'Search roster':'Search branches'):'Find student'
  el('source').hidden=!!activeClass
  el('accessTitle').textContent=activeClass?'Private roster · Class of '+year.value:'Private files'
  el('accessHint').textContent=activeClass?
    (namedView?activeClass.groups.get(branch).length+' in '+branch:activeClass.students.length+' students')+' · '+memoryLabel(activeClass):
    privateClasses.size?'Showing public results. Private classes in this tab: '+[...privateClasses.keys()].join(', ')+'.':
    'Optional local view for your own class files.'
  if(activeClass) el('scores').before(el('access'))
  else el('distribution').after(el('access'))
  el('access').classList.toggle('optional',!activeClass&&!privateClasses.size)
  el('importLabel').textContent=privateClasses.size?'Add or update':'Open roster'
  for(const option of year.options) {
    const cls=privateClasses.get(option.value)
    option.textContent='Class of '+option.value+(cls?.savedAt?' · Saved':cls?' · Tab':'')
  }
  if(activeClass?.students.some(s=>s.duplicate)) el('accessHint').textContent+=' Repeated roll numbers in the source are flagged and kept separate.'
  document.querySelector('#scores table').classList.toggle('people',namedView)
  document.querySelector('#scores table').classList.toggle('ranking',!!branch)
  query.value=''
  query.placeholder=namedView?'Name, roll no. or score':branch?'Filter by '+metric:'Search branch'
  query.setAttribute('aria-label',query.placeholder)
  query.inputMode=branch&&!namedView?'decimal':'search'
  key=branch?0:3
  dir=branch?1:-1
  const stats=branch?summary.find(row=>row[0]===branch):summary[0]
  el('cards').innerHTML=[3,4,2,1].map((k,i)=>`
    <article><span><svg class="statIcon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${['Median '+metric,'Highest '+metric,'Lowest '+metric,activeClass||report||cohort?'Graded students':'Students'][i]}</span>
      <b>${k===1?stats[k].toLocaleString('en-US'):fmt(stats[k])}</b>
      ${miniChart(k,i)}
    </article>`).join('')
  rankings=[]
  if(branch) buildRanking(stats[1])
  // Don't build thousands of hidden score rows while opening student results.
  visible=[]
  el('rows').replaceChildren()
  showLeaderboard()
}

function buildRanking(total) {
  const groups=namedView?null:frequencies[year.value].at(+term.value)
  let pairs=namedView?[]:groups[branch]
  if(branch==='All'&&groups){
    const counts=new Map()
    for(const values of Object.values(groups)){
      for(let i=0;i<values.length;i+=2)counts.set(values[i],(counts.get(values[i])||0)+values[i+1])
    }
    pairs=[...counts].sort((a,b)=>b[0]-a[0]).flat()
  }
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

const glyphs=[
 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
 'M4 5h16v12H4zM8 21h8m-4-4v4M10 8l-3 3 3 3m4-6 3 3-3 3',
 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 'M3 20V4m0 16h18M7 15l4-5 4 2 6-8m-5 0h5v5',
 'M12 2a5 5 0 0 0-5 4 4 4 0 0 0-3 6 5 5 0 0 0 3 8c1 2 4 2 5 0 2 2 4 2 5 0a5 5 0 0 0 3-8 4 4 0 0 0-3-6 5 5 0 0 0-5-4v18M7 6v3m10-3v3M4 12h3l2 2m11-2h-3l-2 2',
 'M5 6c0-4 14-4 14 0S5 10 5 6v12c0 4 14 4 14 0V6M5 12c0 4 14 4 14 0',
 'M3 9a15 15 0 0 1 18 0M6 13a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 3h.01',
 'M14 2 4 14h7l-1 8 10-13h-7z',
 'M4 4h16v16H4zM8 8l8 8m0-8-8 8',
 'M3 20h18M5 20V8m5 12V8m4 12V8m5 12V8M2 8l10-5 10 5z',
 'M6 3c0 10 12 8 12 18M18 3c0 10-12 8-12 18M7 6h10M7 18h10',
 'M8 6l-6 6 6 6m8 0 6-6-6-6M14 4l-4 16'
]
const branchIcons={CSAI:4,CS:11,CSE:11,CSDS:5,CSDA:3,MAC:8,IT:1,ITNS:6,ECIOT:6,CIOT:6,EE:7,ECE:2,ECAM:2,CE:9,BT:10,BS:10,ME:8,MEEV:7,ICE:3,VLSI:2,VSLI:2,GI:9}
function branchIcon(code){
  const i=branchIcons[code]??1
  return '<svg aria-hidden="true" class="branchIcon tint'+(i%7)+'" viewBox="0 0 24 24"><path d="'+glyphs[i]+'"/></svg>'
}
function miniChart(column,index){
  const samples=summary.slice(1).filter(row=>row[column]!=null)
  if(samples.length<2)return ''
  const values=samples.map(row=>row[column])
  const max=Math.max(...values), min=index===3?0:Math.min(...values)
  const pts=values.map((n,j)=>[2+j*104/(values.length-1),35-29*(max===min ? .5 : (n-min)/(max-min))])
  const title=['Median','Highest','Lowest','Students'][index]+' by branch · '+samples.map(row=>row[0]+' '+row[column]).join(' · ')
  let path='M'+pts[0].join(' ')
  pts.slice(1).forEach(([x,y],j)=>{
    const mid=(x+pts[j][0])/2
    path+=' C'+[mid,pts[j][1],mid,y,x,y].join(' ')
  })
  const focus=samples.findIndex(row=>row[0]===branch)
  const point=focus<0?'':'<circle cx="'+pts[focus][0]+'" cy="'+pts[focus][1]+'" r="3" fill="currentColor" stroke="var(--panel)" stroke-width="1.3"/>'
  const bars=pts.map(([x,y])=>'<rect x="'+(x-1.8)+'" y="'+y+'" width="3.6" height="'+(37-y)+'" rx="1.7"/>').join('')
  return '<svg class="spark" viewBox="0 0 108 40" role="img"><title>'+escapeHTML(title)+'</title>'+
    (index===3?bars:'<defs><linearGradient id="fill'+index+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path fill="url(#fill'+index+')" d="'+path+' L106 40H2Z"/><path fill="none" stroke="currentColor" stroke-width="2" d="'+path+'"/>')+point+'</svg>'
}

function branchRow([code,n,low,median,high]) {
  return `<tr data-branch="${code}">
    <td><a href="${route(code)}" aria-label="View ${code} results">${branchIcon(code)}${year.value==='2028'&&code==='BT'&&!activeClass&&(officialTerm()||typeof cohorts!=='undefined'&&cohorts[year.value])?'BT + BS':code}</a></td>
    <td>${n}</td><td>${fmt(low)}</td><td>${fmt(median)}</td><td>${fmt(high)}</td>
    <td>${n?`<div class="track"><i style="left:${low*10}%;width:${10*(high-low)}%"></i><em style="left:${median*10}%"></em></div>`:'Awaiting grades'}</td>
  </tr>`
}

const scoreText = score => score.toFixed(metric==='CGPA'&&(activeClass||typeof cohorts==='undefined'||!cohorts[year.value])?3:2)
function scoreRow([rank,score,percentile,tied]) {
  return `<tr>
    <td>#${rank}${tied>1?'<span>Tied × '+tied+'</span>':''}</td>
    <td>${scoreText(score)}</td><td>${percentile.toFixed(1)}%</td>
    <td><div class="track"><i style="width:${score*10}%"></i></div></td>
  </tr>`
}

function personRow([rank,name,roll,score,percentile,person],i) {
  return `<tr data-person="${i}">
    <td>${rank==null?'—':'#'+rank}</td>
    <td><button type="button">${escapeHTML(name)}</button><small>${escapeHTML(roll)}</small>${person.duplicate?'<span class="duplicate">Repeated roll number</span>':''}</td>
    <td>${escapeHTML(roll)}</td><td>${score==null?'—':scoreText(score)}</td>
    <td>${percentile==null?'—':percentile.toFixed(1)+'%'}</td>
  </tr>`
}
function render() {
  const search=query.value.trim().toUpperCase()
  const columns=namedView?['Rank','Name','Roll number',metric,'Percentile']:branch?[branch==='All'?'Class rank':'Branch rank',metric,'Percentile']:labels
  const rows=namedView?rankings.filter(([,name,roll,score])=>name.toUpperCase().includes(search)||roll.includes(search)||(score!=null&&scoreText(score).startsWith(search))):
    branch?rankings.filter(row=>scoreText(row[1]).startsWith(search)):
    summary.slice(1).filter(row=>row[0].includes(search))
  visible=rows.sort((a,b)=>{
    if(a[key]==null||b[key]==null) return Number(a[key]==null)-Number(b[key]==null)
    return dir*(typeof a[key]==='string'?a[key].localeCompare(b[key]):a[key]-b[key])
  })
  el('count').textContent=visible.length.toLocaleString('en-US')
  el('head').innerHTML=columns.map((label,i)=>`
    <th scope="col" aria-sort="${key===i?dir===1?'ascending':'descending':'none'}">
      <button data-index="${i}">${label} ${key===i?dir===1?'↑':'↓':'↕'}</button>
    </th>`).join('')+(namedView?'':'<th>'+(branch?metric:'Score range')+' · 0 – 10</th>')
  el('rows').innerHTML=visible.map(namedView?personRow:branch?scoreRow:branchRow).join('')||
    '<tr><td colspan="'+columns.length+'">No matching '+(namedView?'student':branch?'score':'branch')+'</td>'+(namedView?'':'<td></td>')+'</tr>'
  el('scoreViewport').scrollTop=0
  el('csv').disabled=!visible.length
}
el('rows').onclick=e=>{
  const person=e.target.closest('[data-person]')
  if(person) {
    const student=visible[+person.dataset.person][5]
    el('performance').hidden=true
    el('goBranch').hidden=true
    el('grades').hidden=false
    el('profileMode').textContent='Private roster · '+memoryLabel(activeClass)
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
  render()
  el('head').querySelectorAll('button')[key].focus({preventScroll:true})
}
el('csv').onclick=()=>{
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([[labels,...visible].map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
  link.download='NSUT-'+year.value+'-'+term.selectedOptions[0].text+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

el('showList').onclick=()=>{
  el('defaultYear').textContent='Without a Year column the class is '+year.value+'.'
  el('issue').textContent=''
  el('viewer').showModal()
}
el('dismiss').onclick=()=>el('viewer').close()
el('closeProfile').onclick=()=>el('profile').close()
el('printReport').onclick=()=>window.print()
el('goBranch').onclick=()=>el('profile').close()
function forgetProfile(){
  for(const id of ['personName','personInfo','grades','metrics','progress','benchmark','profileMode']) el(id).replaceChildren()
}
el('profile').onclose=()=>{if(!el('profile').open)forgetProfile()}
let loadVersion=0
const rosterChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('ANUSUT-RESULTS.private.v1'):null
function storageMessage(message=''){
  el('storageMessage').textContent=message
  el('storageMessage').hidden=!message
}
function fileBusy(busy){
  for(const id of ['savePicker','temporaryPicker','dismiss']) el(id).disabled=busy
}
el('viewer').oncancel=e=>{if(el('dismiss').disabled)e.preventDefault()}
el('viewer').onclose=()=>{
  loadVersion++
  el('file').value=''
  el('savedFile').value=''
  fileBusy(false)
}
el('savePicker').onclick=()=>el('savedFile').click()
el('temporaryPicker').onclick=()=>el('file').click()
el('savedFile').onchange=el('file').onchange=async e=>{
  const files=[...e.target.files]
  if(!files.length)return
  const remember=e.target.id==='savedFile'
  const version=++loadVersion
  fileBusy(true)
  el('issue').textContent='Reading class files…'
  try {
    const data=new Map()
    for(const file of files){
      if(file.size>20*1024*1024)throw new Error('Choose files smaller than 20 MB each.')
      const text=await file.text()
      if(version!==loadVersion||!el('viewer').open)return
      for(const [batch,cls] of Roster.parse(text,year.value,Object.keys(results))){
        if(data.has(batch))throw new Error('Use one file per graduating class, or combine the rows in one CSV.')
        data.set(batch,cls)
      }
    }
    let message=''
    if(remember) {
      try {
        el('issue').textContent='Saving on this device…'
        const stamp=await RosterStore.save(data)
        if(version!==loadVersion)return
        hasSaved=true
        for(const cls of data.values())cls.savedAt=stamp
      } catch {
        message='Browser storage failed. These files are open for this tab only. Any previously saved copies are unchanged.'
      }
    } else if(hasSaved) {
      message='Temporary files are open for this tab only. Saved copies will reopen after reload.'
    }
    if(version!==loadVersion)return
    storageMessage(message)
    const batch=data.has(year.value)?year.value:data.keys().next().value
    const cls=data.get(batch)
    const code=cls.groups.has(branch)?branch:''
    const i=cls.terms.at(+term.value)[0][1]?+term.value:
      cls.terms.at(-1)[0][1]?-1:cls.terms.findIndex(t=>t[0][1])
    for(const [year,cls] of data)privateClasses.set(year,cls)
    history.replaceState(null,'','#'+batch+'/'+(i===-1?'cgpa':'sem'+(i+1))+(code?'/'+code:''))
    openView()
    window.scrollTo(0,0)
  } catch(error) {
    e.target.value=''
    el('issue').textContent=error.name==='Error'?error.message:'Could not read this file. Try the CSV template.'
  } finally {
    if(version===loadVersion)fileBusy(false)
  }
}
function clearTab(){
  loadVersion++
  privateClasses.clear()
  hasSaved=false
  el('file').value=''
  el('savedFile').value=''
  forgetProfile()
  storageMessage()
  openView()
}
el('clear').onclick=async()=>{
  if(!hasSaved){clearTab();return}
  el('clear').disabled=true
  try{
    await RosterStore.forget()
    clearTab()
    rosterChannel?.postMessage('forgotten')
  }catch{
    storageMessage('Could not remove the saved classes. Retry or clear site data in this browser.')
  }finally{
    el('clear').disabled=false
  }
}
if(rosterChannel)rosterChannel.onmessage=e=>{
  if(e.data==='forgotten')clearTab()
}
async function restore(){
  const version=++loadVersion
  document.querySelector('main').inert=true
  el('lookup').disabled=true
  try {
    const {classes,failed}=await RosterStore.load(Object.keys(results))
    if(version!==loadVersion)return
    privateClasses=classes
    hasSaved=!!classes.size||failed
    storageMessage(failed?'Some saved classes could not be read. Reopen the original files or use Forget all.':'')
  }catch{
    storageMessage('Saved classes are unavailable. You can still open files for this tab.')
  }finally{
    document.querySelector('main').inert=false
    el('lookup').disabled=false
    if(version===loadVersion)openView()
  }
}
window.addEventListener('pagehide',()=>{leaving=true;clearTab()})
window.addEventListener('pageshow',e=>{leaving=false;if(e.persisted)restore()})
el('lookup').onclick=()=>{
  if(publicView){
    selectTab(false)
    el('liveQuery').focus()
    el('liveQuery').scrollIntoView({block:'center'})
    return
  }
  if(activeClass) {
    query.focus()
    query.scrollIntoView({block:'center'})
    return
  }
  document.body.classList.add('searchOpen')
  el('roll').focus()
  el('roll').scrollIntoView({block:'center'})
}
function applyTheme(light){
  document.documentElement.classList.toggle('light',light)
  el('theme').title=el('theme').ariaLabel=light?'Switch to dark theme':'Switch to light theme'
}
try{applyTheme(localStorage.getItem('pulse-appearance')==='light')}catch{}
el('theme').onclick=()=>{
  const light=!document.documentElement.classList.contains('light')
  applyTheme(light)
  try{localStorage.setItem('pulse-appearance',light?'light':'dark')}catch{}
}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape')document.body.classList.remove('searchOpen')
  if(event.key!=='/'||event.ctrlKey||event.metaKey||event.altKey||event.target.matches('input,select,textarea')||document.querySelector('dialog[open]'))return
  event.preventDefault()
  el('lookup').click()
})
document.addEventListener('pointerdown',event=>{
  if(!event.target.closest('.actions'))document.body.classList.remove('searchOpen')
})
el('report').onsubmit=e=>{
  e.preventDefault()
  const text=el('roll').value.trim()
  if(!text||activeClass||branch)return
  const admission=text.match(/^(20\d\d)[a-z]{2,4}\d{3,}$/i)?.[1]
  const batch=String(Number(admission)+4)
  classQuery=text
  location.hash=admission&&Object.hasOwn(results,batch)&&!privateClasses.has(batch)
    ?'#'+batch+'/'+defaultResult(batch)+'/All':route('All')
}
el('updated').dateTime=refreshed
el('updated').textContent=new Date(refreshed+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
Object.keys(results).reverse().forEach(y=>year.add(new Option(y,y)))
year.onchange=()=>{
  const terms=privateClasses.get(year.value)?.terms
  const result=terms&&!terms.at(-1)[0][1]?'sem'+(terms.findIndex(t=>t[0][1])+1):defaultResult(year.value)
  location.hash='#'+year.value+'/'+result
}
term.onchange=()=>{location.hash=route(branch)}
query.oninput=render
window.onhashchange=()=>{
  openView()
  window.scrollTo(0,0)
  el('title').focus({preventScroll:true})
}
restore()
