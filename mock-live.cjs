// Synthetic, deliberately small responses for offline UI and privacy tests.
module.exports=async (route)=>{
  const params=new URL(route.request().url()).searchParams
  const [year,branch,query]=['year','branch','query'].map(k=>params.get(k))
  const page=Number(params.get('page'))
  const headers={'access-control-allow-origin':'*'}
  if(query==='failed')return route.fulfill({status:503,headers,body:'unavailable'})
  const names=['ARUN EXAMPLE','SAMPLE STUDENT','DEMO NAME','TEST USER','ANOTHER STUDENT','SAMPLE WITH A VERY LONG DISPLAY NAME','EXAMPLE SEVEN','EXAMPLE EIGHT','<img src=x>','DEMO TEN']
  const rows=names.map((name,i)=>({
    name,branch_code:branch||'UCA',year_of_study:year,rollNo:year+(branch||'UCA')+'0'+(900+i),
    rank:i+1,percentile:100-i*2.5,cgpa:9.643-i*.09,
    semesters:[{semester:1,sgpa:9.5-i*.07},{semester:2,sgpa:9.7-i*.09}]
  }))
  const data=rows.filter(row=>!query||(row.name+' '+row.rollNo).includes(query.toUpperCase()))
  const json={success:true,appliedFilters:{year,branch,query},data,pagination:{page,limit:20,total:data.length,totalPages:1}}
  await route.fulfill({headers,json})
}
