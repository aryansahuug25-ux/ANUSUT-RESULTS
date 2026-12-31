'use strict'

// This store is local to the browser profile. The browser also holds the key
// for automatic opening. It isn't a password or a barrier to same-origin code.
const RosterStore = (() => {
  const database = 'ANUSUT-RESULTS.private.v1'
  const store = 'classes'
  const encoder = new TextEncoder()

  async function transaction(mode, action) {
    const db = await new Promise((resolve,reject)=>{
      const request = indexedDB.open(database,1)
      request.onupgradeneeded = ()=>request.result.createObjectStore(store)
      request.onsuccess = ()=>resolve(request.result)
      request.onerror = ()=>reject(request.error)
    })
    try {
      return await new Promise((resolve,reject)=>{
        const tx = db.transaction(store,mode)
        tx.onabort = ()=>reject(tx.error)
        let request
        try {
          request = action(tx.objectStore(store))
        } catch(error) {
          tx.abort()
          reject(error)
          return
        }
        tx.oncomplete = ()=>resolve(request?.result)
      })
    } finally {
      db.close()
    }
  }

  async function save(classes) {
    const records=[]
    const stamp=Date.now()
    for(const [year,cls] of classes) {
      const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const bytes=encoder.encode(JSON.stringify(cls.students))
      const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(year)},key,bytes)
      records.push({year,key,iv,sealed,stamp})
    }
    await transaction('readwrite',table=>{
      for(const record of records)table.put(record,record.year)
    })
    return stamp
  }

  async function load(years) {
    const records=await transaction('readonly',table=>table.getAll())
    const classes=new Map()
    let failed=false
    for(const {year,key,iv,sealed,stamp} of records) {
      try {
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(year)},key,sealed)
        const rows=JSON.parse(new TextDecoder().decode(bytes))
        const parsed=Roster.fromRows(rows,years)
        if(parsed.size!==1 || !parsed.has(year) || !Number.isFinite(stamp))throw new Error('Invalid class')
        const cls=parsed.get(year)
        cls.savedAt=stamp
        classes.set(year,cls)
      } catch {
        failed=true
      }
    }
    return {classes,failed}
  }

  function forget() {
    return transaction('readwrite',table=>table.clear())
  }
  return {save,load,forget}
})()
