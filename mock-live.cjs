// Synthetic, deliberately small responses for offline UI and privacy tests.
module.exports=async (route)=>{
  const params=new URL(route.request().url()).searchParams
  const [year,branch,query]=['year','branch','query'].map(k=>params.get(k))
  const page=Number(params.get('page'))
  const headers={'access-control-allow-origin':'*','cache-control':'public, max-age=300, s-maxage=86400'}
  if(query==='failed')return route.fulfill({status:503,headers,body:'unavailable'})
  const names=['ARUN EXAMPLE','SAMPLE STUDENT','DEMO NAME','TEST USER','ANOTHER STUDENT','SAMPLE WITH A VERY LONG DISPLAY NAME','EXAMPLE SEVEN','EXAMPLE EIGHT','<img src=x>','DEMO TEN']
  const rows=names.map((name,i)=>({
    name,branch_code:branch||'UCA',year_of_study:year,rollNo:year+(branch||'UCA')+'0'+(900+i),
    rank:i+1,percentile:100-i*2.5,cgpa:9.643-i*.09,
    semesters:[{semester:1,sgpa:9.5-i*.07},{semester:2,sgpa:9.7-i*.09}]
  }))
  const matching=rows.filter(row=>!query||(row.name+' '+row.rollNo).includes(query.toUpperCase()))
  const total=query?matching.length:branch?87:2112
  const data=query?matching:Array.from({length:Math.min(20,total-20*(page-1))},(_,i)=>{
    const index=20*(page-1)+i
    if(index<rows.length)return rows[index]
    const code=branch||(index<87?'UCA':'UEE')
    return {...rows[i%rows.length],branch_code:code,rank:index+1,name:'Test student '+(index+1),rollNo:year+code+'X'+index}
  })
  const json={success:true,appliedFilters:{year,branch,query},data,pagination:{page,limit:20,total,totalPages:Math.ceil(total/20)}}
  await route.fulfill({headers,json})
}
