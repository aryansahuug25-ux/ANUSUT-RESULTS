'use strict'

// Data stays in memory. A saved webpage is input text, never a DOM or script.
const Roster = (() => {
  const roman = ['I','II','III','IV','V','VI','VII','VIII']
  const check = (ok,message) => { if(!ok) throw new Error(message) }
  const invalidPage = 'No complete NSUT class data found. Save the original ResultHub Delhi class page as HTML or use a CSV.'
  const clean = value => String(value ?? '').trim()

  function splitRows(text) {
    const sep = text.split(/\r?\n/,1)[0].includes('\t') ? '\t' : ','
    const rows=[]
    let record=[], field='', quoted=false
    for(let i=0;i<=text.length;i++) {
      const c=text[i]??'\n'
      if(c==='"') {
        if(quoted && text[i+1]==='"') {field+='"'; i++}
        else quoted=!quoted
      } else if(!quoted && (c===sep||c==='\n')) {
        record.push(field.trim())
        field=''
        if(c==='\n') {
          if(record.some(Boolean)) rows.push(record)
          record=[]
        }
      } else field+=c
      check(rows.length<=20000 && record.length<100 && field.length<2000,'File is too large or incorrectly formatted.')
    }
    check(!quoted,'Check quotation marks in the CSV.')
    return rows
  }

  function parseCSV(text,selectedYear) {
    const [header,...data]=splitRows(text)
    check(header && data.length,'Include a header row and at least one student.')
    const keys=header.map(h=>h.toLowerCase().replace(/[^a-z0-9]/g,''))
    const column=(...names)=>keys.findIndex(k=>names.includes(k))
    const name=column('name','studentname','fullname')
    const roll=column('rollno','roll','rollnumber')
    const branch=column('branch','discipline','branchcode')
    const year=column('year','graduatingclass','graduationyear','class')
    const cgpa=column('cgpa','cumulativegpa')
    const sem=roman.map((r,i)=>column('sem'+(i+1),'semester'+(i+1),'sem'+r.toLowerCase(),'sgpa'+(i+1)))
    check(name>=0 && roll>=0 && branch>=0 && (cgpa>=0||sem.some(i=>i>=0)),
      'Required columns are Name, Roll No, Branch and at least one score column (CGPA or Sem 1 to Sem 8).')
    return data.map((row,i)=>{
      check(row.length===keys.length,'Check the number of fields on row '+(i+2)+'.')
      return {year:row[year]||selectedYear, name:row[name], roll:row[roll], branch:row[branch],
        grades:[...sem.map(index=>row[index]),row[cgpa]]}
    })
  }

  function parseHTML(text) {
    // Read only serialized string chunks. JSON.parse never evaluates arbitrary JS.
    let data,year
    try {
      const stream = [...text.matchAll(/\.rsc\.push\(("(?:[^"\\]|\\.)*")\)\s*;?\s*<\/script>/g)]
        .map(m=>JSON.parse(m[1])).join('')
      const start=stream.indexOf('"initialData":')
      const end=stream.indexOf(',"initialDisciplines":',start)
      const meta=stream.slice(Math.max(0,start-150),start)
      year=meta.match(/"year":"(\d{4})"/)?.[1]
      if(year && meta.includes('"college":"NSUT"') && start>=0 && end>start)
        data=JSON.parse(stream.slice(start+14,end))
    } catch { throw new Error(invalidPage) }
    check(Array.isArray(data)&&data.length,invalidPage)
    return data.map(row=>{
      const grades=roman.map(t=>{
        const s=row['SEM_'+t]
        return s==='0'||s==='5..40' ? null : s
      })
      const hasScore=grades.some(x=>x!=null && x!=='' && Number.isFinite(+x))
      grades.push(hasScore?row.CUMULATIVE_GPA:null)
      return {year,name:row.Name,roll:row.Roll_No,branch:row.Discipline,grades}
    })
  }

  function summarize(code,scores) {
    const values=scores.filter(x=>x!=null).sort((a,b)=>a-b)
    const n=values.length
    return [code,n,values[0]??null,n?(values[n>>1]+values[(n-1)>>1])/2:null,values.at(-1)??null]
  }

  function parse(text,selectedYear,years) {
    text=text.trim()
    const savedPage=text.startsWith('<')
    const data=savedPage ? parseHTML(text) : parseCSV(text,selectedYear)
    return fromRows(data,years,savedPage)
  }

  function fromRows(data,years,allowRepeated=true) {
    check(Array.isArray(data) && data.length,'Empty roster.')
    const classes=new Map()
    const ids=new Map()
    for(const [i,row] of data.entries()) {
      const at=' (record '+(i+1)+').'
      row.name=clean(row.name)
      row.roll=clean(row.roll).toUpperCase()
      row.branch=clean(row.branch).toUpperCase()
      check(years.includes(row.year) && Array.isArray(row.grades) && row.grades.length===9,'Use a supported graduating class'+at)
      check(row.name.length>0 && row.name.length<=140 && /^[A-Z0-9][A-Z0-9/._-]{2,31}$/.test(row.roll),'Invalid name or roll number'+at)
      check(/^[A-Z][A-Z0-9-]{0,12}$/.test(row.branch),'Invalid branch code'+at)
      const id=row.year+'/'+row.roll
      if(ids.has(id)) {
        check(allowRepeated,'Duplicate roll number in this class'+at)
        ids.get(id).duplicate=true
        row.duplicate=true
      }
      ids.set(id,row)
      row.grades=row.grades.map(value=>{
        const s=clean(value)
        if(/^(?:-|–|—|NA|N\/A|RL|PENDING)?$/i.test(s)) return null
        check(/^\d+(\.\d+)?$/.test(s)&&+s<=10,'Score must be between 0 and 10'+at)
        return +s
      })
      if(!classes.has(row.year)) classes.set(row.year,{students:[],groups:new Map()})
      const cls=classes.get(row.year)
      cls.students.push(row)
      if(!cls.groups.has(row.branch)) cls.groups.set(row.branch,[])
      cls.groups.get(row.branch).push(row)
    }
    for(const cls of classes.values()) {
      cls.terms=Array.from({length:9},(_,i)=>{
        const stats=(code,rows)=>summarize(code,rows.map(r=>r.grades[i]))
        return [stats('All',cls.students),...[...cls.groups].map(([code,rows])=>stats(code,rows))]
      })
      check(cls.terms.some(t=>t[0][1]),'No numeric grades found for this class.')
    }
    return classes
  }

  function rank(students,term) {
    const pairs=students.map(person=>[person,person.grades.at(term)])
    pairs.sort((a,b)=>(b[1]??-1)-(a[1]??-1)||a[0].roll.localeCompare(b[0].roll))
    const total=pairs.filter(p=>p[1]!=null).length
    let rank=0
    return pairs.map(([person,score],i)=>{
      if(score==null) return [null,person.name,person.roll,null,null,person]
      if(i===0 || score!==pairs[i-1][1]) rank=i+1
      return [rank,person.name,person.roll,score,100*(total-rank+1)/total,person]
    })
  }
  return {parse,rank,fromRows}
})()
