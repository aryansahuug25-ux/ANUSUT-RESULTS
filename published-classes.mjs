// This optional importer accepts a complete, authorized JSON feed. It never
// crawls the public leaderboard. Keep raw input, secrets and SQLite staging
// out of the Pages artifact, Git history and logs.
import {DatabaseSync} from 'node:sqlite'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'

function check(valid){
  if(!valid)throw new Error('Invalid or incomplete approved results feed')
}
function grade(n){
  check(n===null||Number.isFinite(n)&&n>=0&&n<=10)
  return n
}
function buildClass(year,group){
  check(group.total>0&&group.total<=20000&&Array.isArray(group.data)&&group.data.length===group.total)
  const db=new DatabaseSync(':memory:')
  try{
    db.exec(`
      CREATE TABLE student(roll TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL, cgpa REAL) STRICT;
      CREATE TABLE grades(roll TEXT, semester INTEGER, sgpa REAL, PRIMARY KEY(roll,semester),
        FOREIGN KEY(roll) REFERENCES student(roll)) STRICT;
      BEGIN;
    `)
    const add=db.prepare('INSERT INTO student VALUES (?,?,?,?)')
    const term=db.prepare('INSERT INTO grades VALUES (?,?,?)')
    for(const row of group.data){
      check(String(row.year_of_study)===String(+year-4)&&typeof row.rollNo==='string'&&
        /^[a-z0-9/-]{3,32}$/i.test(row.rollNo)&&typeof row.name==='string'&&row.name.trim()&&
        row.name.length<=160&&typeof row.branch_code==='string'&&/^[A-Z0-9]{2,8}$/.test(row.branch_code))
      const roll=row.rollNo.toUpperCase()
      add.run(roll,row.name.trim(),row.branch_code,grade(row.cgpa))
      check(Array.isArray(row.semesters)&&row.semesters.length<=8)
      for(const {semester,sgpa} of row.semesters){
        check(Number.isInteger(semester)&&semester>0&&semester<=8)
        term.run(roll,semester,grade(sgpa))
      }
    }
    db.exec('COMMIT')
    const grades=db.prepare('SELECT semester,sgpa FROM grades WHERE roll=? ORDER BY semester')
    const ranked=db.prepare('SELECT *,rank() OVER (ORDER BY cgpa DESC) AS pos FROM student ORDER BY cgpa DESC,roll')
    const data=ranked.all().map(({roll,name,code,cgpa,pos})=>({
      rollNo:roll,name,branch_code:code,year_of_study:String(+year-4),cgpa,
      rank:cgpa===null?null:pos,percentile:cgpa===null?null:Math.round(100*(group.total-pos)/group.total),
      semesters:grades.all(roll)
    }))
    return JSON.stringify({year,data})
  }finally{db.close()}
}

export async function publishedClasses(years,dir,env,request=fetch){
  if(env.PUBLIC_RESULTS_APPROVED!=='true')return {}
  try{
    const url=new URL(env.APPROVED_RESULTS_URL)
    check(url.protocol==='https:'&&!url.username&&!url.password)
    const response=await request(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
    check(response.ok)
    const feed=await response.json()
    check(feed.version===1&&Array.isArray(feed.classes)&&feed.classes.length>0)
    const outputs=new Map()
    for(const group of feed.classes){
      const year=String(group.year)
      check(years.includes(year)&&!outputs.has(year))
      outputs.set(year,buildClass(year,group))
    }
    const manifest={}
    for(const [year,json] of outputs){
      const digest=createHash('sha256').update(json).digest('hex').slice(0,16)
      writeFileSync(join(dir,'class-'+year+'-'+digest+'.json'),json)
      manifest[year]=digest
    }
    return manifest
  }catch{
    // Never include a signed URL, a database exception or a student's details.
    throw new Error('Approved feed unavailable or invalid. No new deployment was published.')
  }
}
