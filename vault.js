// Only this browser stores the non-exportable key. All hosted data is sealed.
const vault=(()=>{
 const db=new Promise((resolve,reject)=>{
  const op=indexedDB.open('mobile-preview:'+new URL('.',location.href).pathname,1)
  op.onupgradeneeded=()=>op.result.createObjectStore('preview')
  op.onsuccess=()=>resolve(op.result)
  op.onerror=()=>reject(op.error)
 })
 async function store(value){
  const conn=await db
  return new Promise((resolve,reject)=>{
   const tx=conn.transaction('preview',value?'readwrite':'readonly'),s=tx.objectStore('preview')
   const op=value?s.put(value,'current'):s.get('current')
   tx.oncomplete=()=>resolve(op.result)
   tx.onabort=()=>reject(tx.error)
  })
 }
 async function open(key,bytes,name){
  return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12),additionalData:new TextEncoder().encode(name)},key,bytes.slice(12))
 }
 return {store,open}
})()
