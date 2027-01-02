'use strict'

// ResultHub NSUT uses admission year and the three-letter branch code.
// Map the dashboard's graduation years and branch names to API filters.
const Leaderboard = (() => {
  const codes = Object.freeze({
    BT:'UBT', BS:'UBT', CE:'UCE', CIOT:'UCI', CS:'UCS', CSE:'UCS',
    CSAI:'UCA', CSDA:'UCB', CSDS:'UCD', ECAM:'UEA', ECE:'UEC',
    ECIOT:'UEI', EE:'UEE', GI:'UGI', ICE:'UIC', IT:'UIT', ITNS:'UIN',
    MAC:'UCM', ME:'UME', MEEV:'UMV', VLSI:'UEV', VSLI:'UEV'
  })
  function filters(year,branch) {
    if(!['2026','2027','2028','2029'].includes(year))return null
    const batch=String(Number(year)-4)
    if(branch==='All')return {year,batch,code:null,combined:false}
    if(!Object.hasOwn(codes,branch))return null
    const code=branch==='GI' && Number(year)<2028?'UCG':codes[branch]
    const combined=year==='2028' && code==='UBT'
    return {year,batch,code,combined}
  }
  function branches(year,code,rows){
    return rows.slice(1).map(row=>row[0]).filter(branch=>filters(year,branch)?.code===code)
  }
  // Walk a sorted class once, tracking ties independently in each branch.
  // Keep the full-class positions before applying a branch or name filter.
  function rankClass(rows,valueOf){
    const branches=new Map()
    const whole={count:0}
    function position(group,value){
      if(value==null)return null
      group.count++
      if(group.last!==value){
        group.last=value
        group.rank=group.count
      }
      return group.rank
    }
    return rows.map(row=>{
      if(!branches.has(row.code))branches.set(row.code,{count:0})
      const value=valueOf(row)
      return {...row,branchRank:position(branches.get(row.code),value),classRank:position(whole,value)}
    })
  }
  function rankedView(rows,code){
    const group=code?rows.filter(row=>row.code===code):rows
    const total=group.reduce((n,row)=>n+(row.classRank!=null),0)
    return group.map(row=>{
      const rank=code?row.branchRank:row.classRank
      return {...row,rank,percentile:rank==null?null:100*(total-rank+1)/total}
    })
  }
  // For one profile, count strictly higher scores in the original class.
  // Semester lists include repeated gazette entries, while CGPA counts each history once.
  function profileRank(rows,student,semester,wholeClass=true){
    const scoreOf=row=>semester===0?row.cgpa:row.semesters.get(semester)
    const score=scoreOf(student)
    if(score==null)return {branchRank:null,classRank:null}
    let branchRank=1,classRank=1
    for(const row of rows){
      const value=scoreOf(row)
      if(value==null||value<=score)continue
      const count=semester>0&&(row.repeats&(1<<(semester-1)))?2:1
      classRank+=count
      if(row.code===student.code)branchRank+=count
    }
    return {branchRank,classRank:wholeClass?classRank:null}
  }
  // Snapshot and paginated fallback sources already provide CGPA positions.
  function providerClass(rows){
    return rankClass(rows,row=>row.rank).map(row=>({...row,classRank:row.rank}))
  }
  function branchRows(rows,code){
    const group=rows.filter(row=>row.code===code)
    return group.map(row=>{
      const rank=row.branchRank
      return {...row,rank,percentile:rank==null?null:Math.round(100*(group.length-rank)/group.length)}
    })
  }
  return {filters,branches,rankClass,rankedView,profileRank,providerClass,branchRows}
})()
