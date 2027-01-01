'use strict'

// Hold only the current selection in this tab. No live records go to storage.
const LiveResults=(()=>{
  const byId=id=>document.getElementById(id)
  const input=byId('liveQuery')
  const body=byId('liveRows')
  const endpoint='https://api.resulthubnsut.com/api/nsut/filter'
  const viewport=byId('liveViewport')
  let source=null, selectedTerm=-1, search='', list=null
  const grade=(value,places=2)=>value==null?'—':value.toFixed(places)
  const number=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
  const score=v=>{
    const x=number(v)
    return x!==null&&x>=0&&x<=10?x:null
  }

  function normalize(row,config){
    if((config.code&&row.branch_code!==config.code)||String(row.year_of_study)!==config.batch||
        !/^[A-Z0-9]{2,8}$/.test(row.branch_code)||
        typeof row.name!=='string'||!row.name.trim()||typeof row.rollNo!=='string'||!row.rollNo.trim())throw new Error('Branch mismatch')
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

  const format=n=>n.toLocaleString('en-US')
  const progress=byId('listProgress')
  function notice(message,retry=false){
    byId('liveNotice').hidden=!message
    byId('liveStatus').textContent=message
    byId('retry').hidden=!retry
    byId('liveTable').hidden=!!message
    viewport.hidden=!!message
    byId('listTools').hidden=!!message||body.rows.length<=1
    progress.hidden=true
  }

  // Publish only complete views. Changing the semester or filtering a finished
  // list never needs another round trip to the results service.
  function render(showMatch=false){
    const latest=selectedTerm===-1
    const needle=search.toUpperCase()
    const entries=needle&&!list.query?list.rows.filter(student=>
      student.name.toUpperCase().includes(needle)||student.roll.toUpperCase().includes(needle)
    ):list.rows
    byId('sgpaLabel').textContent=latest?'Latest SGPA':'Sem '+(selectedTerm+1)+' SGPA'
    byId('rankLabel').textContent=search?'Match':'Rank'
    byId('liveTable').classList.toggle('filtered',!!search)
    const fragment=document.createDocumentFragment()
    for(const student of entries){
      const tr=node('tr')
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
      fragment.append(tr)
    }
    body.replaceChildren(fragment)
    const count=format(entries.length)
    byId('liveCount').textContent=count
    byId('liveRange').textContent=search?count+' matches':'All '+count+' students loaded'
    byId('rowNumber').max=entries.length
    byId('rowNumber').value=''
    if(!entries.length){
      notice(search?'No match in this '+(source.code?'branch':'class')+'. Check the name, roll number or graduating year.':'No published results yet.')
      return
    }
    notice('')
    viewport.scrollTop=0
    if(showMatch&&search&&entries.length===1&&!byId('viewer').open&&!byId('live').hidden)profile(entries[0])
  }

  function cancel(){
    clearTimeout(list?.timer)
    list?.controller?.abort()
    list=null
    body.replaceChildren()
    byId('rowNumber').value=''
    byId('listTools').hidden=true
    byId('liveCount').textContent=''
    viewport.removeAttribute('aria-busy')
  }

  function loading(){
    const total=list.total
    viewport.setAttribute('aria-busy','true')
    const waiting=nextRequest-Date.now()>1000
    notice(waiting?'Waiting for the results service…':total==null?'Loading student results…':
      'Loading '+format(list.rows.length)+' of '+format(total)+' results…')
    progress.hidden=false
    if(waiting||total==null)progress.removeAttribute('value')
    else{
      progress.max=total
      progress.value=list.rows.length
    }
  }

  // Only the current, visible selection is requested, one page at a time.
  // Space request starts apart and stop on any failure until the user retries.
  const minInterval=300
  let nextRequest=0
  function resume(){
    if(!list||list.complete||list.failed||list.controller||list.timer||
       byId('live').hidden||document.hidden)return
    list.timer=setTimeout(request,Math.max(0,nextRequest-Date.now()))
  }
  document.addEventListener('visibilitychange',resume)

  async function request(){
    const state=list
    state.timer=null
    if(document.hidden||byId('live').hidden)return
    const page=state.page
    const controller=new AbortController()
    state.controller=controller
    const timeout=setTimeout(()=>controller.abort(),15000)
    nextRequest=Date.now()+minInterval
    const url=new URL(endpoint)
    url.search=new URLSearchParams({year:source.batch,page:String(page)})
    if(source.code)url.searchParams.set('branch',source.code)
    if(state.query)url.searchParams.set('query',state.query)
    try{
      const response=await fetch(url,{
        signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'
      })
      if(list!==state)return
      if(response.status===429){
        const retry=response.headers.get('Retry-After')
        const until=Number(retry)>0?Date.now()+Number(retry)*1000:Date.parse(retry)
        nextRequest=Math.max(nextRequest,until||Date.now()+60000)
        state.limited=true
      }
      if(!response.ok)throw new Error('Results unavailable')
      const result=await response.json()
      if(list!==state)return
      const {pagination:meta,appliedFilters:filters,data}=result
      if(!result.success||!Array.isArray(data)||String(filters?.year)!==source.batch||filters.branch!==source.code||
         meta?.page!==page||!Number.isInteger(meta.total)||meta.total<0||meta.total>20000||
         !Number.isInteger(meta.limit)||meta.limit<1||
         data.length!==Math.min(meta.limit,meta.total-(page-1)*meta.limit))throw new Error('Unexpected response')
      if(page>1&&(meta.limit!==state.limit||meta.total!==state.total)){
        state.changed=true
        throw new Error('Results changed')
      }
      const students=data.map(row=>normalize(row,source))
      state.limit=meta.limit
      state.total=meta.total
      state.rows.push(...students)
      state.page++
      if(state.rows.length===state.total){
        state.complete=true
        viewport.removeAttribute('aria-busy')
        render(true)
      }else loading()
    }catch{
      if(list!==state)return
      state.failed=true
      viewport.removeAttribute('aria-busy')
      if(state.changed)notice('The results changed while loading. Retry to refresh the list.',true)
      else if(state.limited)notice('The results service is busy. Retry to continue when it is ready.',true)
      else if(state.rows.length)notice('Loaded '+format(state.rows.length)+' of '+format(state.total)+' results. Retry to continue.',true)
      else notice('Live results are temporarily unavailable. Please try again.',true)
    }finally{
      clearTimeout(timeout)
      state.controller=null
      if(list===state)resume()
    }
  }

  function start(){
    cancel()
    list={query:search,rows:[],page:1}
    loading()
    resume()
  }

  function open(config,term,initialQuery=''){
    selectedTerm=term
    if(config && source?.year===config.year && config.code===source.code && config.label===source.label){
      if(list?.complete)render()
      return
    }
    source=config
    input.value=search=initialQuery
    byId('resetLive').hidden=!search
    if(!source)return cancel()
    byId('liveLabel').textContent=source.code?source.label+' students':'All branches'
    byId('liveHint').textContent=(source.combined?'ResultHub groups BT and BS together. ':'')+
      'Ranked by CGPA · '+source.batch+' intake'+(source.code?' · '+source.code:'')
    start()
  }

  function find(value){
    if(!source||!list)return
    if(value===search&&!list.complete&&!list.failed)return
    input.value=search=value
    byId('resetLive').hidden=!search
    if(list.complete&&(!list.query||list.query===search))render(true)
    else start()
  }
  byId('liveSearch').onsubmit=e=>{
    e.preventDefault()
    find(input.value.trim())
  }
  byId('resetLive').onclick=()=>find('')
  input.onsearch=()=>{if(!input.value&&search)find('')}
  byId('retry').onclick=()=>{
    if(!list?.failed)return
    if(list.changed)return start()
    list.failed=list.limited=false
    loading()
    resume()
  }
  byId('jumpForm').onsubmit=e=>{
    e.preventDefault()
    const row=body.rows[byId('rowNumber').valueAsNumber-1]
    if(!row)return
    const header=byId('liveTable').tHead.getBoundingClientRect().height
    viewport.scrollTop+=row.getBoundingClientRect().top-viewport.getBoundingClientRect().top-header
    viewport.scrollIntoView({block:'nearest'})
    viewport.focus({preventScroll:true})
    row.animate([{backgroundColor:'#bceee4'},{backgroundColor:'transparent'}],{duration:1800})
  }
  return {open,resume}
})()
