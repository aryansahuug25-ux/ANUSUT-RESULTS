'use strict'

// Reserve a row for every result. Fill the visible range on demand and
// discard the in-memory list on a new search or navigation.
const LiveResults=(()=>{
  const byId=id=>document.getElementById(id)
  const input=byId('liveQuery')
  const body=byId('liveRows')
  const endpoint='https://api.resulthubnsut.com/api/nsut/filter'
  const viewport=byId('liveViewport')
  let source=null, selectedTerm=-1, search='', pending=null, list=null
  const grade=(value,places=2)=>value==null?'—':value.toFixed(places)
  const number=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
  const score=v=>{
    const x=number(v)
    return x!==null&&x>=0&&x<=10?x:null
  }

  function normalize(row,config){
    if((config.code&&row.branch_code!==config.code)||String(row.year_of_study)!==config.batch||
        !/^[A-Z0-9]{2,8}$/.test(row.branch_code)||
        typeof row.name!=='string'||typeof row.rollNo!=='string')throw new Error('Branch mismatch')
    const semesters=new Map()
    for(const record of row.semesters||[]){
      const n=Number(record.semester)
      if(Number.isInteger(n)&&n>=1&&n<=8)semesters.set(n,score(record.sgpa))
    }
    const percentile=number(row.percentile)
    const branches=Leaderboard.branches(config.year,row.branch_code,results[config.year].at(-1))
    return {
      branch:branches.length===1?branches[0]:null,
      label:branches.length?branches.join(' + '):row.branch_code,
      name:row.name.trim(),roll:row.rollNo.trim(),cgpa:score(row.cgpa),
      rank:number(row.rank),percentile:percentile!==null&&percentile>=0&&percentile<=100?percentile:null,
      semesters
    }
  }

  function node(tag,text){
    const element=document.createElement(tag)
    if(text!=null)element.textContent=text
    return element
  }
  function profile(student){
    byId('personName').textContent=student.name
    byId('personInfo').textContent=[student.roll,student.label,'Class of '+source.year].join(' · ')
    byId('profileMode').textContent='NSUT Pulse · Unofficial academic report'
    byId('goBranch').hidden=!student.branch||source.code!==null
    if(student.branch){
      byId('goBranch').href='#'+source.year+'/cgpa/'+student.branch
      byId('goBranch').textContent='View '+student.branch+' results →'
    }
    byId('grades').hidden=true
    byId('performance').hidden=false
    const terms=results[source.year]
    const median=i=>terms.at(i)?.find(r=>r[0]===student.branch)?.[3]
    const metrics=byId('metrics')
    const chart=byId('progress')
    metrics.replaceChildren()
    chart.replaceChildren()
    function metric(label,value){
      const box=node('div')
      box.append(node('small',label),node('b',value))
      metrics.append(box)
    }
    const semesters=[...student.semesters].sort((a,b)=>a[0]-b[0])
    const valid=semesters.filter(([,s])=>s!=null)
    const best=valid.reduce((a,b)=>!a||b[1]>a[1]?b:a,null)
    const difference=x=>(x>0?'+':'')+grade(x)
    metric('CGPA',grade(student.cgpa,3))
    if(median(-1)!=null&&student.cgpa!=null)metric('vs. '+student.branch+' median',difference(student.cgpa-median(-1)))
    else metric('Graded terms',valid.length)
    metric(best?'Best · Sem '+best[0]:'Best SGPA',best?grade(best[1]):'—')
    let compared=false
    for(const [semester,sgpa] of semesters){
      const row=node('div')
      const track=node('div')
      const bar=node('i')
      const ref=semester<terms.length?median(semester-1):null
      bar.style.width=((sgpa??0)*10)+'%'
      track.append(bar)
      if(ref!=null){
        const marker=node('span')
        marker.style.left=(ref*10)+'%'
        marker.title='Branch median '+grade(ref)
        track.append(marker)
        compared=true
      }
      row.append(node('span','Sem '+semester),track,node('b',grade(sgpa)),node('small',ref==null?'—':grade(ref)))
      chart.append(row)
    }
    if(semesters.length){
      const header=node('div')
      header.className='chartKey'
      header.append(node('span','Term'),node('span','Score out of 10'),node('span','SGPA'),node('span','Median'))
      chart.prepend(header)
    }else chart.append(node('p','No semester scores available yet.'))
    const last=valid.at(-1),previous=valid.at(-2)
    const movement=previous?'SGPA changed by '+difference(last[1]-previous[1])+' from Sem '+previous[0]+' to Sem '+last[0]+'. ':''
    byId('benchmark').textContent=movement+(compared?'Markers show '+student.branch+' medians as of '+byId('updated').textContent+'.':'No separate branch comparison is available for these terms.')
    byId('profile').showModal()
  }

  function render(page,entries){
    const latest=selectedTerm===-1
    byId('sgpaLabel').textContent=latest?'Latest SGPA':'Sem '+(selectedTerm+1)+' SGPA'
    const offset=(page-1)*list.limit
    for(const [i,student] of entries.entries()){
      const tr=list.slots[offset+i]
      tr.replaceChildren()
      tr.classList.remove('waiting','unavailable')
      tr.dataset.loaded='true'
      const nameCell=node('td')
      const button=node('button',student.name)
      button.type='button'
      button.onclick=()=>profile(student)
      if(!source.code)button.append(node('span',student.label))
      nameCell.append(button,node('small',student.roll))
      tr.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())button.click()}
      const semester=latest?Math.max(0,...student.semesters.keys()):selectedTerm+1
      const sgpa=node('td',grade(student.semesters.get(semester)))
      if(latest&&semester)sgpa.append(node('small','S'+semester))
      const percentile=search||student.percentile==null?'—':student.percentile.toFixed(1)+'%'
      const rank=search?'·':student.rank==null?'—':'#'+student.rank
      tr.append(node('td',rank),nameCell,
        node('td',student.roll),node('td',grade(student.cgpa,3)),sgpa,node('td',percentile))
    }
  }

  function notice(message,retry=false){
    byId('liveNotice').hidden=!message
    byId('liveStatus').textContent=message
    byId('retry').hidden=!retry
    byId('liveTable').hidden=!!message
    byId('listTools').hidden=!!message||!list||list.total<=list.limit
  }
  function cancel(){
    pending?.abort()
    pending=null
    if(list){
      list.observer.disconnect()
      clearTimeout(list.timer)
      list=null
    }
    body.replaceChildren()
    byId('rowNumber').value=''
    byId('listTools').hidden=true
    byId('retryRange').hidden=true
    byId('liveCount').textContent=''
    byId('live').removeAttribute('aria-busy')
  }

  function schedule(){
    if(!list)return
    clearTimeout(list.timer)
    list.timer=setTimeout(loadVisible,80)
  }

  function loadVisible(){
    if(!list||pending||byId('live').hidden||!list.visible.size)return
    const first=Math.min(...list.visible),last=Math.max(...list.visible)
    const formatted=list.total.toLocaleString('en-US')
    byId('liveRange').textContent='Rows '+(first+1)+'–'+(last+1)+' of '+formatted
    for(let page=Math.floor(first/list.limit)+1;page<=Math.floor(last/list.limit)+1;page++){
      if(!list.pages.has(page)&&!list.failed.has(page)){
        request(page)
        break
      }
    }
  }

  function reserve(meta){
    const state={limit:meta.limit,total:meta.total,pages:new Map(),failed:new Set(),
      visible:new Set(),slots:[],timer:null}
    list=state
    const fragment=document.createDocumentFragment()
    for(let i=0;i<state.total;i++){
      const row=node('tr')
      row.className='waiting'
      row.dataset.index=i
      const cell=node('td')
      cell.colSpan=6
      cell.setAttribute('aria-label','Result '+(i+1)+' loading')
      row.append(cell)
      state.slots.push(row)
      fragment.append(row)
    }
    body.replaceChildren(fragment)
    viewport.scrollTop=0
    byId('rowNumber').max=state.total
    byId('liveRange').textContent=state.total.toLocaleString('en-US')+' entries'
    state.observer=new IntersectionObserver(changes=>{
      if(list!==state)return
      for(const change of changes){
        const i=Number(change.target.dataset.index)
        if(change.isIntersecting)state.visible.add(i)
        else state.visible.delete(i)
      }
      schedule()
    },{root:viewport,rootMargin:'-42px 0px 0px'})
    for(const row of state.slots)state.observer.observe(row)
  }

  function failedPage(page){
    list.failed.add(page)
    byId('retryRange').hidden=false
    const start=(page-1)*list.limit
    const end=Math.min(start+list.limit,list.total)
    for(const row of list.slots.slice(start,end)){
      row.classList.add('unavailable')
      row.cells[0].removeAttribute('aria-label')
      row.cells[0].textContent='Row '+(+row.dataset.index+1)+' temporarily unavailable'
    }
  }
  byId('retryRange').onclick=()=>{
    if(!list)return
    for(const page of list.failed){
      const start=(page-1)*list.limit
      for(const row of list.slots.slice(start,start+list.limit)){
        row.classList.remove('unavailable')
        row.cells[0].textContent=''
      }
    }
    list.failed.clear()
    byId('retryRange').hidden=true
    schedule()
  }

  async function request(page=1){
    if(!source)return
    if(page===1)cancel()
    else if(!list||pending)return
    const controller=new AbortController()
    pending=controller
    const timeout=setTimeout(()=>controller.abort(),15000)
    const url=new URL(endpoint)
    url.search=new URLSearchParams({year:source.batch,page:String(page)})
    if(source.code)url.searchParams.set('branch',source.code)
    if(search)url.searchParams.set('query',search)
    byId('resetLive').hidden=!search
    byId('live').setAttribute('aria-busy','true')
    byId('rankLabel').textContent=search?'Match':'Rank'
    byId('liveTable').classList.toggle('filtered',!!search)
    if(page===1)notice('Loading results…')
    try{
      const response=await fetch(url,{
        signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'
      })
      if(!response.ok)throw new Error('Results unavailable')
      const result=await response.json()
      if(pending!==controller)return
      const {pagination:meta,appliedFilters:filters,data}=result
      if(!result.success||!Array.isArray(data)||String(filters?.year)!==source.batch||filters.branch!==source.code||
         meta?.page!==page||!Number.isInteger(meta.total)||meta.total<0||meta.total>20000||
         !Number.isInteger(meta.limit)||meta.limit<1||
         (list&&(meta.limit!==list.limit||meta.total!==list.total))||
         data.length!==Math.min(meta.limit,meta.total-(page-1)*meta.limit))throw new Error('Unexpected response')
      const rows=data.map(row=>normalize(row,source))
      byId('liveCount').textContent=meta.total.toLocaleString('en-US')
      if(!rows.length){
        notice(search?'No match in this '+(source.code?'branch':'class')+'. Check the name, roll number or graduating year.':'No published results yet.')
        return
      }
      if(page===1)reserve(meta)
      list.pages.set(page,rows)
      render(page,rows)
      notice('')
      if(search&&page===1&&meta.total===1&&!byId('viewer').open&&!byId('live').hidden)profile(rows[0])
    }catch{
      if(pending!==controller)return
      if(page===1)notice('Live results are temporarily unavailable. Please try again.',true)
      else failedPage(page)
    }finally{
      clearTimeout(timeout)
      if(pending===controller){
        pending=null
        byId('live').removeAttribute('aria-busy')
        schedule()
      }
    }
  }

  function open(config,term,initialQuery=''){
    selectedTerm=term
    if(config && source?.year===config.year && config.code===source.code && config.label===source.label){
      if(list)for(const [page,rows] of list.pages)render(page,rows)
      return
    }
    cancel()
    source=config
    input.value=search=initialQuery
    if(!source)return
    byId('liveLabel').textContent=source.code?source.label+' students':'All branches'
    byId('liveHint').textContent=(source.combined?'ResultHub groups BT and BS together. ':'')+
      'Ranked by CGPA · '+source.batch+' intake'+(source.code?' · '+source.code:'')
    request(1)
  }

  function reset(){
    input.value=search=''
    request(1)
  }
  byId('liveSearch').onsubmit=e=>{
    e.preventDefault()
    const next=input.value.trim()
    if(next===search&&pending)return
    search=next
    request(1)
  }
  byId('resetLive').onclick=reset
  input.onsearch=()=>{if(!input.value&&search)reset()}
  byId('retry').onclick=()=>request()
  byId('jumpForm').onsubmit=e=>{
    e.preventDefault()
    const row=list?.slots[byId('rowNumber').valueAsNumber-1]
    if(!row)return
    const header=byId('liveTable').tHead.getBoundingClientRect().height
    viewport.scrollTop+=row.getBoundingClientRect().top-viewport.getBoundingClientRect().top-header
    viewport.scrollIntoView({block:'nearest'})
    viewport.focus({preventScroll:true})
    row.animate([{backgroundColor:'#bceee4'},{backgroundColor:'transparent'}],{duration:1800})
  }
  return {open}
})()
