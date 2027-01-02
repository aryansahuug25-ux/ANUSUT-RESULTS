'use strict'

// Live records stay in this tab and are never written to storage.
const LiveResults=(()=>{
  const byId=id=>document.getElementById(id)
  const input=byId('liveQuery')
  const body=byId('liveRows')
  const endpoint='https://api.resulthubnsut.com/api/nsut/filter'
  const viewport=byId('liveViewport')
  let source=null, selectedTerm=-1, search='', list=null
  const grade=(value,places=2)=>value==null?'—':value.toFixed(places)
  const rankText=value=>value==null?'—':'#'+value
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
      code:row.branch_code,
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
  let detailRequest
  byId('profile').addEventListener('close',()=>detailRequest?.abort())
  async function loadHistory(student){
    const control=byId('fullHistory')
    detailRequest?.abort()
    const controller=new AbortController()
    detailRequest=controller
    control.disabled=true
    control.textContent='Loading history…'
    const timeout=setTimeout(()=>controller.abort(),12000)
    const config=source
    try{
      const url=new URL(endpoint)
      url.search=new URLSearchParams({year:config.batch,branch:student.code,query:student.roll,page:'1'})
      const response=await fetch(url,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
        redirect:'error',signal:controller.signal})
      if(!response.ok)throw Error('Unavailable')
      const {success,data}=await response.json()
      const matches=data?.filter(row=>row.rollNo===student.roll&&row.branch_code===student.code)
      if(!success||matches?.length!==1)throw Error('No exact match')
      const row=normalize(matches[0],config)
      if(controller.signal.aborted||source!==config||!byId('profile').open)return
      if(row.name.toUpperCase().replace(/\s/g,'')!==student.name.toUpperCase().replace(/\s/g,''))throw Error('Unconfirmed match')
      row.semesters.set(student.official,student.semesters.get(student.official))
      profile({...student,semesters:row.semesters,cgpa:row.cgpa,history:true})
    }catch{
      if(controller===detailRequest)control.textContent='History unavailable · Retry'
    }finally{
      clearTimeout(timeout)
      if(controller===detailRequest)control.disabled=false
    }
  }
  function profilePosition(student,semester){
    if(student.official)return semester===student.official?student:{}
    if(!student.full&&semester===0)return student
    // Search results and branch lists must not replace the original cohort.
    const cohort=bundle?.rows||views.get(null)?.rows
    if(cohort)return Leaderboard.profileRank(cohort,student,semester)
    if(list?.complete&&!list.query)return Leaderboard.profileRank(list.rows,student,semester,!source.code)
    return {}
  }
  function semesterRank(current,previous,semester){
    const cell=node('span')
    cell.className='semesterRank'
    cell.append(node('strong',rankText(current)))
    appendRankChange(cell,current,previous,semester)
    return cell
  }
  function appendRankChange(cell,current,previous,semester){
    if(current==null||previous==null)return cell
    // Smaller rank numbers are better. Equal ranks have no direction.
    const change=previous-current
    const places=Math.abs(change)
    const direction=change>0?'up':change<0?'down':'same'
    const badge=node('span',change===0?'Same':(change>0?'↑ ':'↓ ')+places)
    badge.className='rankChange '+direction
    const description=change===0?'Rank unchanged':'Moved '+direction+' '+places+(places===1?' place':' places')
    badge.title=description+' from #'+previous+' in Sem '+(semester-1)+' to #'+current+' in Sem '+semester
    badge.setAttribute('role','img')
    badge.setAttribute('aria-label',badge.title)
    cell.append(badge)
  }
  function profile(student){
    const control=byId('fullHistory')
    control.hidden=!student.official||!!student.history||student.duplicate
    control.disabled=false
    control.textContent='Load CGPA and semester history'
    control.onclick=control.hidden?null:()=>loadHistory(student)
    byId('personName').textContent=student.name
    byId('personInfo').textContent=[student.roll,student.label,'Class of '+source.year].join(' · ')
    byId('profileMode').textContent=student.full?
      'NSUT regular gazettes · Calculated from '+student.graded+' of '+student.marks.length+' semesters'+
        (student.conflict?' · Different names under this roll are kept separate':'')+
        (student.repeats?' · Repeated results counted once':''):student.official?
      'NSUT gazette · Sem '+student.official+(student.history?' · Other results from ResultHub':'')+
        (student.duplicate?' · Repeated roll number in this report':''):'NSUT Pulse · Unofficial academic report'
    byId('goBranch').hidden=!student.branch||source.code!==null
    if(student.branch){
      byId('goBranch').href='#'+source.year+'/'+(student.full&&selectedTerm>=0?'sem'+(selectedTerm+1):student.official?'sem'+student.official:'cgpa')+'/'+student.branch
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
    const singleTerm=student.official&&!student.history
    const overall=profilePosition(student,singleTerm?student.official:0)
    if(singleTerm)metric('Sem '+student.official+' SGPA',grade(student.semesters.get(student.official)))
    else metric(student.full?(student.graded<student.marks.length?'Partial CGPA':'Calculated CGPA'):'CGPA',grade(student.cgpa,student.full?2:3))
    metric(singleTerm?'Branch rank':'CGPA branch rank',rankText(overall.branchRank))
    metric(singleTerm?'Class rank':'CGPA class rank',rankText(overall.classRank))
    const highlights=[]
    if(median(-1)!=null&&student.cgpa!=null)highlights.push(difference(student.cgpa-median(-1))+' vs. '+student.branch+' median')
    if(best)highlights.push('Best SGPA '+grade(best[1])+' in Sem '+best[0])
    if(highlights.length)metrics.append(node('p',highlights.join('  ·  ')))
    let compared=false,previousSemester,previousRanks
    for(const [semester,sgpa] of semesters){
      const row=node('div')
      const ranks=profilePosition(student,semester)
      const prior=previousSemester===semester-1?previousRanks:null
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
      row.append(node('span','Sem '+semester),track,node('b',grade(sgpa)),node('small',grade(ref)),
        semesterRank(ranks.branchRank,prior?.branchRank,semester),
        semesterRank(ranks.classRank,prior?.classRank,semester))
      chart.append(row)
      previousSemester=semester
      previousRanks=ranks
    }
    if(semesters.length){
      const header=node('div')
      header.className='chartKey'
      for(const title of ['Term','Score out of 10','SGPA','Median','Branch rank','Class rank'])header.append(node('span',title))
      chart.prepend(header)
    }else chart.append(node('p','No semester scores available yet.'))
    const last=valid.at(-1),previous=valid.at(-2)
    const movement=previous?'SGPA changed by '+difference(last[1]-previous[1])+' from Sem '+previous[0]+' to Sem '+last[0]+'. ':''
    byId('benchmark').textContent=(student.full?'CGPA uses total credit points divided by credits across available regular results. Missing terms and later revisions can change the official value. ':'')+movement+(compared?'Markers show '+student.branch+' medians as of '+byId('updated').textContent+'.':'No separate branch comparison is available for these terms.')
    if(!byId('profile').open)byId('profile').showModal()
  }

  const format=n=>n.toLocaleString('en-US')
  const progress=byId('listProgress')
  function preview(active){
    const live=byId('live')
    if(live.classList.contains('pendingList')===active)return
    live.classList.toggle('pendingList',active)
    live.dispatchEvent(new Event('previewchange'))
  }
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
    preview(false)
    const latest=selectedTerm===-1
    const needle=search.toUpperCase()
    const entries=needle&&!list.query?list.rows.filter(student=>
      student.name.toUpperCase().includes(needle)||student.roll.toUpperCase().includes(needle)
    ):list.rows
    byId('liveTable').classList.toggle('officialRows',!!bundle?.semester)
    const termCount=bundle?.full?bundle.terms:bundle?.semester?0:results[source.year].length-1
    byId('allTerms').hidden=!termCount
    const expanded=termCount>0&&byId('allTerms').getAttribute('aria-pressed')==='true'
    byId('liveTable').classList.toggle('allTerms',!!expanded)
    byId('allTerms').textContent=expanded?'Compact view':'All semesters'
    byId('sgpaLabel').textContent=latest?'Latest SGPA':'Sem '+(selectedTerm+1)+' SGPA'
    byId('liveTable').classList.toggle('branchView',!!source.code)
    const headings=byId('liveTable').tHead.rows[0]
    const changes=bundle?.changes
    for(const cell of [headings.cells[0],headings.cells[1]]){
      cell.querySelector('.rankPeriod')?.remove()
      if(changes){
        const period=node('span','S'+(changes.semester-1)+' → S'+changes.semester)
        period.className='rankPeriod'
        cell.append(period)
      }
    }
    while(headings.cells.length>7)headings.deleteCell(-1)
    if(expanded)for(let i=1;i<=termCount;i++)headings.append(node('th','Sem '+i))
    const fragment=document.createDocumentFragment()
    for(const student of entries){
      const tr=node('tr')
      tr.dataset.loaded='true'
      const nameCell=node('td')
      const button=node('button',student.name)
      button.type='button'
      if(student.conflict)button.append(node('span','Name differs'))
      if(student.duplicate)button.append(node('span','Repeated roll'))
      button.onclick=()=>profile(student)
      if(!source.code)button.append(node('span',student.label))
      nameCell.append(button,node('small',student.roll))
      tr.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())button.click()}
      const semester=latest?(student.full?student.marks.findLastIndex(x=>x!==null)+1:Math.max(0,...student.semesters.keys())):selectedTerm+1
      const sgpa=node('td',grade(student.semesters.get(semester)))
      if(latest&&semester)sgpa.append(node('small','S'+semester))
      const percentile=student.percentile==null?'—':student.percentile.toFixed(1)+'%'
      const cg=node('td',grade(student.cgpa,student.full?2:3))
      if(student.full&&student.cgpa!=null&&student.graded<student.marks.length)cg.append(node('small','Partial'))
      const branchCell=node('td',rankText(student.branchRank))
      const classCell=node('td',rankText(student.classRank))
      if(changes){
        const now=changes.current.get(student.historyId)
        const prior=changes.previous.get(student.historyId)
        appendRankChange(branchCell,now?.branchRank,prior?.branchRank,changes.semester)
        appendRankChange(classCell,now?.classRank,prior?.classRank,changes.semester)
      }
      tr.append(branchCell,classCell,nameCell,node('td',student.roll),cg,sgpa,node('td',percentile))
      if(expanded)for(let i=0;i<termCount;i++){
        const value=student.full?student.marks[i]:student.semesters.get(i+1)
        tr.append(node('td',value==='-'?'Held':grade(value)))
      }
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

  // Respect the provider's browser freshness window and keep only this
  // year's complete, unfiltered views in tab memory. Never cache searches.
  const views=new Map()
  let currentYear=null
  // A class is only indexed here when an authorized feed was included in this
  // build. A single same-origin response covers all its branches and terms.
  let bundle=null
  // Only the selected university edition is held in memory. Check every
  // student's SGPA against the official branch histogram before rendering.
  const reader='https://nsut-pulse-gazette-aryan.sappylapel128.chatgpt.site/api/gazette/'
  function decode(glyphs){
    if(!glyphs||glyphs.length%4||glyphs.length>320||!/^[0-9a-f]+$/i.test(glyphs))throw Error('Invalid cell')
    let value=''
    for(let i=0;i<glyphs.length;i+=4)value+=String.fromCharCode(parseInt(glyphs.slice(i,i+4),16)+29)
    return value.trim().replace(/\s+/g,' ')
  }
  function gazetteRows(text,year,semester,report){
    const [file,...fields]=text.split('\n')
    const counts=frequencies[year][semester-1]
    const expected=new Map(), seen=new Map(), rows=[]
    for(const [branch,pairs] of Object.entries(counts)){
      const code=Leaderboard.filters(year,branch).code
      for(let i=0;i<pairs.length;i+=2)expected.set(code+'/'+pairs[i],pairs[i+1])
    }
    if(file!==report.file||fields.length!==(results[year][semester-1][0][1]+report.ungraded)*3)throw Error('Incomplete report')
    let ungraded=0
    for(let i=0;i<fields.length;i+=3){
      const roll=decode(fields[i]),name=decode(fields[i+1])
      const match=/^(20\d\d)(U[A-Z]{2})\d{3,6}$/.exec(roll)
      if(!match||Number(match[1])+4!==Number(year)||!/^[-A-Za-z .']+$/.test(name))throw Error('Invalid row')
      seen.set(roll,1+(seen.get(roll)||0))
      const code=match[2]
      const sgpa=fields[i+2]?Number(decode(fields[i+2])):null
      if(sgpa==null)ungraded++
      else{
        const key=code+'/'+sgpa
        if(!expected.get(key))throw Error('Unexpected result')
        expected.set(key,expected.get(key)-1)
      }
      const branches=Leaderboard.branches(year,code,results[year].at(-1))
      const branch=branches.length===1?branches[0]:null
      rows.push({roll,name,code,branch,label:branches.join(' + ')||code,cgpa:null,
        semesters:new Map([[semester,sgpa]]),official:semester})
    }
    if(ungraded!==report.ungraded||[...expected.values()].some(Boolean))throw Error('Score totals changed')
    for(const row of rows)row.duplicate=seen.get(row.roll)>1
    return rows.sort((a,b)=>(b.semesters.get(semester)??-1)-(a.semesters.get(semester)??-1)||a.roll.localeCompare(b.roll))
  }
  function preloadGazette(year,semester,report){
    const controller=new AbortController()
    const task={controller,semester,year}
    bundle=task
    const timeout=setTimeout(()=>controller.abort(),14000)
    task.ready=fetch(reader+year+'-'+semester,{
      credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal
    }).then(response=>{
      if(!response.ok)throw Error('Unavailable')
      return response.text()
    }).then(text=>{
      if(bundle===task)task.rows=Leaderboard.rankClass(gazetteRows(text,year,semester,report),r=>r.semesters.get(semester))
    }).catch(()=>{task.failed=true}).finally(()=>clearTimeout(timeout))
  }
  function cohortInfo(year){
    return year&&typeof cohorts!=='undefined'&&cohorts[year]
  }
  function preloadHistory(year,meta){
    const controller=new AbortController()
    const task={controller,year,full:true,terms:meta.terms}
    bundle=task
    const timeout=setTimeout(()=>controller.abort(),9000)
    const url=reader.replace('/gazette/','/history/')+year+'?v='+meta.digest
    task.ready=fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      cache:'no-store',signal:controller.signal}).then(async res=>{
      if(!res.ok)throw Error('History unavailable')
      const bytes=await res.arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      const version=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
      if(version!==meta.digest)throw Error('History version changed')
      const data=JSON.parse(new TextDecoder().decode(bytes))
      if(String(data.year)!==year||data.students.length!==meta.total||results[year].length!==meta.terms+1)throw Error('Wrong cohort')
      const rows=data.students.map(([roll,name,marks,cgpa,repeats,graded,conflict],historyId)=>{
        const match=/^(20\d\d)(U[A-Z]{2})\d{3,6}$/.exec(roll)
        if(!match||Number(match[1])+4!==Number(year)||!name||marks.length!==meta.terms||
          (cgpa!=null&&score(cgpa)!==cgpa))throw Error('Student data mismatch')
        const code=match[2]
        const branches=Leaderboard.branches(year,code,results[year].at(-1))
        const branch=branches.length===1?branches[0]:null
        const label=code==='UBT'&&year==='2028'?'BT + BS':branches.join(' + ')||code
        const semesters=new Map(marks.map((value,i)=>[i+1,score(value)]))
        return {historyId,code,roll,name,cgpa,branch,label,semesters,marks,repeats,graded,conflict,full:true}
      })
      if(bundle===task)task.rows=rows
    }).catch(()=>{task.failed=true}).finally(()=>clearTimeout(timeout))
  }

  function rankHistory(rows,term){
    const group=[]
    for(const student of rows){
      if(term!==-1&&student.marks[term]==null)continue
      const value=term===-1?student.cgpa:student.semesters.get(term+1)
      const duplicate=term>=0&&!!(student.repeats&(1<<term))
      group.push({...student,value,duplicate})
      if(duplicate)group.push({...student,value,duplicate})
    }
    group.sort((a,b)=>(b.value??-1)-(a.value??-1)||a.roll.localeCompare(b.roll))
    return Leaderboard.rankClass(group,row=>row.value)
  }
  function rankChanges(data,term){
    const semester=term<0?data.terms:term+1
    if(semester<2)return null
    if(data.changes?.semester===semester)return data.changes
    // Rank the complete class once per period. History IDs keep conflicting
    // records separate even when the gazette uses the same roll number.
    function positions(index){
      const rows=index===term?data.ranked:rankHistory(data.rows,index)
      return new Map(rows.map(({historyId,branchRank,classRank})=>[historyId,{branchRank,classRank}]))
    }
    return {semester,current:positions(semester-1),previous:positions(semester-2)}
  }
  function hint(){
    if(!source)return
    if(bundle?.full){
      const by=selectedTerm<0?'calculated CGPA':'semester '+(selectedTerm+1)+' SGPA'
      const semester=selectedTerm<0?bundle.terms:selectedTerm+1
      byId('liveHint').textContent='NSUT gazettes · Ranked by '+by+(semester>1?
        ' · Arrows show SGPA rank changes from Sem '+(semester-1)+' to Sem '+semester+'.':
        ' · No earlier semester to compare.')
      return
    }
    byId('liveHint').textContent=(source.combined?'BT and BS share a list. ':'')+
      (bundle?.semester?'NSUT gazette · Ranked by semester '+bundle.semester+' SGPA':'Ranked by CGPA')+
      ' · '+source.batch+' intake'+(source.code?' · '+source.code:'')+
      (bundle?.digest?' · Snapshot from '+byId('updated').textContent:'')+
      (fallback?' · Live fallback from ResultHub':'')
  }
  let fallback=false
  function preload(year,digest){
    const controller=new AbortController()
    const task={controller,digest}
    bundle=task
    const config=Leaderboard.filters(year,'All')
    const timeout=setTimeout(()=>controller.abort(),15000)
    task.ready=fetch('./class-'+year+'-'+digest+'.json',{
      signal:controller.signal,credentials:'omit',redirect:'error',cache:'no-store'
    }).then(response=>{
      if(!response.ok)throw new Error('Class unavailable')
      return response.json()
    }).then(result=>{
      if(bundle!==task)return
      if(result.year!==year||!Array.isArray(result.data)||!result.data.length)throw new Error('Class mismatch')
      task.rows=Leaderboard.providerClass(result.data.map(row=>normalize(row,config)))
    }).catch(()=>{task.failed=true}).finally(()=>clearTimeout(timeout))
  }
  function showPublished(state){
    if(state!==list)return
    if(bundle.failed&&bundle.full){
      bundle=null
      const report=selectedTerm>=0&&gazette[source.year+'-'+(selectedTerm+1)]
      if(report?.reader)preloadGazette(source.year,selectedTerm+1,report)
      else fallback=true
      hint()
      start()
      return
    }
    if(bundle.failed&&bundle.semester){
      bundle=null
      fallback=true
      hint()
      start()
      return
    }
    if(bundle.failed){
      state.failed=true
      viewport.removeAttribute('aria-busy')
      notice('Could not load the class snapshot. Please retry.',true)
      return
    }
    if(bundle.full&&bundle.rankedTerm!==selectedTerm){
      bundle.ranked=rankHistory(bundle.rows,selectedTerm)
      bundle.rankedTerm=selectedTerm
      bundle.changes=rankChanges(bundle,selectedTerm)
    }
    state.rows=bundle.full||bundle.semester?Leaderboard.rankedView(bundle.ranked??bundle.rows,source.code):
      source.code?Leaderboard.branchRows(bundle.rows,source.code):bundle.rows
    state.complete=true
    viewport.removeAttribute('aria-busy')
    render(true)
  }
  function evict(code){
    clearTimeout(views.get(code)?.timer)
    views.delete(code)
  }
  function resetViews(year,term){
    if(currentYear===year&&bundle?.full)return
    if(currentYear===year&&(selectedTerm===term||(!bundle?.semester&&
       !(year&&term>=0&&typeof gazette!=='undefined'&&gazette[year+'-'+(term+1)]?.reader))))return
    fallback=false
    currentYear=year
    for(const code of views.keys())evict(code)
    bundle?.controller.abort()
    bundle=null
    const digest=year&&typeof published!=='undefined'&&published[year]
    if(/^[a-f0-9]{16}$/.test(digest)){
      preload(year,digest)
      return
    }
    const all=cohortInfo(year)
    if(all){
      preloadHistory(year,all)
      return
    }
    const report=year&&term>=0&&typeof gazette!=='undefined'&&gazette[year+'-'+(term+1)]
    if(report?.reader){
      preloadGazette(year,term+1,report)
      return
    }
    // Establish the connection while the public dashboard is open, without
    // requesting any grades until a visitor selects their list or searches.
    if(year&&!document.getElementById('resultsConnection')&&!navigator.connection?.saveData){
      const link=node('link')
      link.id='resultsConnection'
      link.rel='preconnect'
      link.href=endpoint
      link.crossOrigin='anonymous'
      document.head.append(link)
    }
  }
  function remember(state){
    const ttl=state.expires-Date.now()
    if(state.query||!state.rows.length||ttl<=0)return
    const code=source.code
    if(!code)for(const key of views.keys())evict(key)
    evict(code)
    views.set(code,{rows:state.rows,expires:state.expires,timer:setTimeout(()=>evict(code),ttl)})
  }
  function recent(){
    const {code}=source
    const exact=views.get(code)
    if(exact?.expires>Date.now())return exact.rows
    const whole=views.get(null)
    if(code&&whole?.expires>Date.now()){
      const branch=Leaderboard.branchRows(whole.rows,code)
      if(branch.length)return branch
    }
    return null
  }

  function cancel(){
    if(list){
      clearTimeout(list.timer)
      for(const controller of list.active.values())controller.abort()
    }
    list=null
    preview(false)
    body.replaceChildren()
    byId('rowNumber').value=''
    byId('listTools').hidden=true
    byId('liveCount').textContent=''
    viewport.removeAttribute('aria-busy')
  }

  function loading(){
    preview(!search)
    const total=list.total
    viewport.setAttribute('aria-busy','true')
    const waiting=nextRequest>Date.now()
    notice(bundle?.full?'Loading CGPA and all semesters…':bundle?.semester?'Reading the NSUT semester '+bundle.semester+' gazette…':waiting?'Waiting for the results service…':total==null?'Loading student details…':
      'Loading student details · '+format(list.received)+' of '+format(total))
    progress.hidden=false
    if(waiting||total==null)progress.removeAttribute('value')
    else{
      progress.max=total
      progress.value=list.received
    }
  }

  // The first response determines how many pages are needed. Keep a small
  // window of requests in flight and assemble their results in page order.
  const concurrency=3
  let nextRequest=0
  function resume(){
    if(!list||bundle||list.complete||list.failed||list.timer||byId('live').hidden||document.hidden)return
    const delay=nextRequest-Date.now()
    if(delay>0){
      list.timer=setTimeout(()=>{
        list.timer=null
        resume()
      },delay)
      return
    }
    for(let page=1;page<=list.pageCount&&list.active.size<concurrency;page++){
      if(!list.pages.has(page)&&!list.active.has(page))request(list,page)
    }
  }
  document.addEventListener('visibilitychange',resume)

  function settle(state){
    if(state.failed){
      if(state.active.size)return
      viewport.removeAttribute('aria-busy')
      if(state.changed)notice('The results changed while loading. Retry to refresh the list.',true)
      else if(state.limited)notice('The results service is busy. Retry to continue when it is ready.',true)
      else if(state.received)notice('Loaded '+format(state.received)+' of '+format(state.total)+' results. Retry to continue.',true)
      else notice('Live results are temporarily unavailable. Please try again.',true)
      return
    }
    if(state.received===state.total&&state.pages.size===state.pageCount){
      state.rows=Array.from({length:state.pageCount},(_,i)=>state.pages.get(i+1)).flat()
      // A branch-only response cannot establish a student's class position.
      if(!state.query)state.rows=source.code?state.rows.map(row=>({...row,branchRank:row.rank})):
        Leaderboard.providerClass(state.rows)
      state.pages.clear()
      state.complete=true
      remember(state)
      viewport.removeAttribute('aria-busy')
      render(true)
      return
    }
    loading()
    resume()
  }

  async function request(state,page){
    const controller=new AbortController()
    state.active.set(page,controller)
    const timeout=setTimeout(()=>controller.abort(),15000)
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
      const control=response.headers.get('Cache-Control')||''
      const maxAge=/no-store|no-cache/i.test(control)?0:Number(control.match(/\bmax-age=(\d+)/i)?.[1]||0)
      state.expires=Math.min(state.expires,Date.now()+maxAge*1000)
      const result=await response.json()
      if(list!==state)return
      const {pagination:meta,appliedFilters:filters,data}=result
      if(!result.success||!Array.isArray(data)||String(filters?.year)!==source.batch||filters.branch!==source.code||
         meta?.page!==page||!Number.isInteger(meta.total)||meta.total<0||meta.total>20000||
         !Number.isInteger(meta.limit)||meta.limit<1)throw new Error('Unexpected response')
      if(page>1&&(meta.limit!==state.limit||meta.total!==state.total)){
        state.changed=true
        throw new Error('Results changed')
      }
      if(data.length!==Math.min(meta.limit,meta.total-(page-1)*meta.limit))throw new Error('Incomplete page')
      const students=data.map(row=>normalize(row,source))
      state.limit=meta.limit
      state.total=meta.total
      state.pageCount=Math.max(1,Math.ceil(meta.total/meta.limit))
      state.pages.set(page,students)
      state.received+=students.length
    }catch{
      if(list===state)state.failed=true
    }finally{
      clearTimeout(timeout)
      state.active.delete(page)
      if(list===state)settle(state)
    }
  }

  function start(){
    cancel()
    if(bundle){
      const state={active:new Map(),query:''}
      list=state
      if(bundle.rows)return showPublished(state)
      loading()
      bundle.ready.then(()=>showPublished(state))
      return
    }
    const rows=recent()
    list={active:new Map(),query:rows?'':search}
    if(rows){
      list.complete=true
      list.rows=rows
      render(true)
      return
    }
    Object.assign(list,{received:0,pages:new Map(),pageCount:1,expires:Date.now()+300000})
    loading()
    resume()
  }

  function open(config,term,initialQuery='',year){
    const before=bundle, previousTerm=selectedTerm
    resetViews(year,term)
    selectedTerm=term
    if(config&&before?.full&&bundle===before&&previousTerm!==term&&source?.code===config.code)initialQuery=search
    if(config && (!bundle?.full||previousTerm===term) && before===bundle && source?.year===config.year && config.code===source.code && config.label===source.label){
      if(list?.complete)render()
      return
    }
    // A compact choice lasts for this view, including searches and term changes.
    if(config&&(source?.year!==config.year||source?.code!==config.code||source?.label!==config.label)){
      byId('allTerms').setAttribute('aria-pressed','true')
      viewport.scrollLeft=0
    }
    source=config
    input.value=search=initialQuery
    byId('resetLive').hidden=!search
    if(!source)return cancel()
    byId('liveLabel').textContent=source.code?source.label+' students':'All branches'
    hint()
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
    if(bundle){
      preload(source.year,bundle.digest)
      return start()
    }
    if(list.changed)return start()
    list.failed=list.limited=false
    loading()
    resume()
  }
  byId('allTerms').onclick=()=>{
    const btn=byId('allTerms')
    btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'))
    render()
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
