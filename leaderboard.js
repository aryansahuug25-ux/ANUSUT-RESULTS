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
  // The class is already ordered by CGPA. Preserve the provider's ties, but
  // count only classmates in this branch for its rank and filtered percentile.
  function branchRows(rows,code){
    const group=rows.filter(row=>row.code===code)
    let rank=0
    return group.map((row,i)=>{
      if(row.rank==null)return {...row,percentile:null}
      if(!i||row.rank!==group[i-1].rank)rank=i+1
      return {...row,rank,percentile:Math.round(100*(group.length-rank)/group.length)}
    })
  }
  return {filters,branches,branchRows}
})()
