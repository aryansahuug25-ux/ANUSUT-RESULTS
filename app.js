const el=id=>document.getElementById(id)
const year=el('year'),term=el('term'),query=el('query')
const labels=['Branch','Students','Low','Median','High']
const icons=['M4 18V9 M12 18V4 M20 18V12','M5 18L19 4M6 4H19V17','M5 5L19 19M6 19H19V6','M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8 M1 21q0-6 7-6t7 6M16 5q6 3 0 6M18 15q4 1 4 6']
let key=3,dir=-1,visible
const fmt=x=>(Math.round((x+1e-10)*100)/100).toFixed(2)
function render(){
 const [all,...list]=results[year.value].at(+term.value)
 const metric=term.value==='-1'?'CGPA':'SGPA'
 el('source').href='https://www.resulthubdtu.com/NSUT/Results/'+year.value
 el('cards').innerHTML=[3,4,2,1].map((k,i)=>`<article><div>${['Median '+metric,'Highest '+metric,'Lowest '+metric,'Students'][i]}<b>${k===1?all[k].toLocaleString('en-US'):fmt(all[k])}</b></div><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"><path d="${icons[i]}"/></svg></article>`).join('')
 visible=list.filter(r=>r[0].includes(query.value.trim().toUpperCase())).sort((a,b)=>dir*(key?a[key]-b[key]:a[0].localeCompare(b[0])))
 el('count').textContent='('+visible.length+')'
 el('head').innerHTML=labels.map((l,i)=>`<th><button data-index="${i}">${l} ${key===i?dir===1?'↑':'↓':'↕'}</button></th>`).join('')+'<th>Score range · 0 – 10</th>'
 el('rows').innerHTML=visible.map(([name,n,l,m,h])=>`<tr><td>${name}</td><td>${n}</td><td>${fmt(l)}</td><td>${fmt(m)}</td><td>${fmt(h)}</td><td><div class="track"><i style="left:${10*l}%;width:${10*(h-l)}%"></i><em style="left:${10*m}%"></em></div></td></tr>`).join('')||'<tr><td colspan="5">No matching branch</td><td></td></tr>'
 el('csv').disabled=!visible.length
}
el('head').onclick=e=>{
 if(!e.target.matches('button'))return
 const i=+e.target.dataset.index
 dir=i===key?-dir:i?-1:1
 key=i
 render()
}
el('csv').onclick=()=>{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([[labels,...visible].map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}))
 link.download='NSUT-'+year.value+'-'+term.selectedOptions[0].text+'.csv'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
Object.keys(results).reverse().forEach(y=>year.add(new Option(y,y)))
year.onchange=()=>{
 term.replaceChildren(new Option('Cumulative CGPA',-1))
 results[year.value].slice(0,-1).forEach((_,i)=>term.add(new Option('Semester '+(i+1),i)))
 query.value=''
 render()
}
term.onchange=query.oninput=render
year.onchange()
