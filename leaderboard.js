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
  return {filters,branches}
})()
