'use strict'

// ResultHub NSUT uses admission year and the three-letter branch code.
// These are public navigation links, not student records.
const Leaderboard = (() => {
  const codes = Object.freeze({
    BT:'UBT', BS:'UBT', CE:'UCE', CIOT:'UCI', CS:'UCS', CSE:'UCS',
    CSAI:'UCA', CSDA:'UCB', CSDS:'UCD', ECAM:'UEA', ECE:'UEC',
    ECIOT:'UEI', EE:'UEE', GI:'UGI', ICE:'UIC', IT:'UIT', ITNS:'UIN',
    MAC:'UCM', ME:'UME', MEEV:'UMV', VLSI:'UEV', VSLI:'UEV'
  })
  function link(year,branch) {
    if(!['2026','2027','2028','2029'].includes(year)||!Object.hasOwn(codes,branch))return null
    const batch=String(Number(year)-4)
    const code=branch==='GI' && Number(year)<2028?'UCG':codes[branch]
    const combined=year==='2028' && code==='UBT'
    const url=new URL('https://www.resulthubnsut.com/result')
    url.search=new URLSearchParams({college:'nsut',batch,branch:code,page:'1'})
    return {url:url.href,batch,code,combined}
  }
  return {link}
})()
