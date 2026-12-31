'use strict'

// Public mode holds one page in memory. Never persist a ResultHub response
// or join identities to the separate, anonymous statistics snapshot.
const LiveResults=(()=>{
  const byId=id=>document.getElementById(id)
  const input=byId('liveQuery')
  const body=byId('liveRows')
  const endpoint='https://api.resulthubnsut.com/api/nsut/filter'
  let source=null, selectedTerm=-1, currentPage=1, search='', pending=null, entries=[]
  const grade=(value,places=2)=>value==null?'—':value.toFixed(places)
  const number=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
  const score=v=>{
    const x=number(v)
    return x!==null&&x>=0&&x<=10?x:null
  }

  function normalize(row,config){
    if(row.branch_code!==config.code||String(row.year_of_study)!==config.batch||
        typeof row.name!=='string'||typeof row.rollNo!=='string')throw new Error('Branch mismatch')
    const semesters=new Map()
    for(const record of row.semesters||[]){
      const n=Number(record.semester)
      if(Number.isInteger(n)&&n>=1&&n<=8)semesters.set(n,score(record.sgpa))
    }
    const percentile=number(row.percentile)
    return {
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
    byId('personInfo').textContent=[student.roll,source.label,'Class of '+source.year].join(' · ')
    byId('profileMode').textContent='ResultHub NSUT · '+source.code
    const grades=byId('grades')
    grades.replaceChildren()
    const add=(label,value)=>grades.append(node('dt',label),node('dd',value))
    add('Cumulative CGPA',grade(student.cgpa,3))
    for(const [semester,sgpa] of [...student.semesters].sort((a,b)=>a[0]-b[0])){
      add('Semester '+semester+' SGPA',grade(sgpa))
    }
    byId('profile').showModal()
  }

  function render(){
    const latest=selectedTerm===-1
    byId('sgpaLabel').textContent=latest?'Latest SGPA':'Sem '+(selectedTerm+1)+' SGPA'
    body.replaceChildren()
    for(const student of entries){
      const tr=node('tr')
      const nameCell=node('td')
      const button=node('button',student.name)
      button.type='button'
      button.onclick=()=>profile(student)
      nameCell.append(button,node('small',student.roll))
      tr.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())button.click()}
      const semester=latest?Math.max(0,...student.semesters.keys()):selectedTerm+1
      const sgpa=node('td',grade(student.semesters.get(semester)))
      if(latest&&semester)sgpa.append(node('small','S'+semester))
      const percentile=student.percentile==null?'—':student.percentile.toFixed(1)+'%'
      tr.append(node('td',student.rank==null?'—':'#'+student.rank),nameCell,
        node('td',student.roll),node('td',grade(student.cgpa,3)),sgpa,node('td',percentile))
      body.append(tr)
    }
  }

  function notice(message,retry=false){
    byId('liveNotice').hidden=!message
    byId('liveStatus').textContent=message
    byId('retry').hidden=!retry
    byId('liveTable').hidden=!!message
    byId('livePager').hidden=!!message
  }
  function cancel(){
    pending?.abort()
    pending=null
    entries=[]
    body.replaceChildren()
    byId('liveCount').textContent=''
    byId('live').removeAttribute('aria-busy')
  }

  async function request(page){
    if(!source)return
    cancel()
    currentPage=page
    const controller=new AbortController()
    pending=controller
    const timeout=setTimeout(()=>controller.abort(),15000)
    const url=new URL(endpoint)
    url.search=new URLSearchParams({year:source.batch,branch:source.code,page:String(page)})
    if(search)url.searchParams.set('query',search)
    byId('resetLive').hidden=!search
    byId('live').setAttribute('aria-busy','true')
    byId('rankLabel').textContent=search?'Match':'Rank'
    notice('Loading '+source.label+' results…')
    try{
      const response=await fetch(url,{
        signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'
      })
      if(!response.ok)throw new Error('Results unavailable')
      const result=await response.json()
      if(pending!==controller)return
      const {pagination:meta,appliedFilters:filters,data}=result
      if(!result.success||!Array.isArray(data)||String(filters?.year)!==source.batch||filters.branch!==source.code||
         meta?.page!==page||!Number.isInteger(meta.total)||meta.total<0||!Number.isInteger(meta.limit)||meta.limit<1||
         data.length>meta.limit)throw new Error('Unexpected response')
      const rows=data.map(row=>normalize(row,source))
      entries=rows
      byId('liveCount').textContent=meta.total.toLocaleString('en-US')
      if(!rows.length){
        notice(search?'No matching student in this branch.':'No published results for this branch yet.')
        return
      }
      const start=(page-1)*meta.limit
      byId('liveRange').textContent=(start+1)+'–'+(start+rows.length)+' of '+meta.total
      byId('prevLive').disabled=page===1
      byId('nextLive').disabled=start+rows.length>=meta.total
      render()
      notice('')
    }catch{
      if(pending!==controller)return
      notice('Could not load live results. Try again or open the source link below.',true)
    }finally{
      clearTimeout(timeout)
      if(pending===controller){
        pending=null
        byId('live').removeAttribute('aria-busy')
      }
    }
  }

  function open(config,term){
    selectedTerm=term
    if(config && source?.url===config.url && config.label===source.label){
      render()
      return
    }
    cancel()
    source=config
    input.value=search=''
    if(!source)return
    byId('liveLabel').textContent=source.label+' students'
    byId('liveHint').textContent=(source.combined?'ResultHub groups BT and BS together. ':'')+
      'Ranked by CGPA · '+source.batch+' intake · '+source.code
    byId('fullList').href=source.url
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
  byId('retry').onclick=()=>request(currentPage)
  function flip(step){
    request(currentPage+step)
    byId('live').scrollIntoView({block:'start'})
  }
  byId('prevLive').onclick=()=>flip(-1)
  byId('nextLive').onclick=()=>flip(1)
  return {open}
})()
