;(async()=>{
 const status=document.querySelector('[role=status]'),form=document.querySelector('form')
 const sw=navigator.serviceWorker,decoder=new TextDecoder()
 const valid=/^#[\w-]{43}$/
 const fragment=valid.test(location.hash)?location.hash:''
 // Opening a second link to the same page can be a fragment-only navigation.
 window.addEventListener('hashchange',()=>{if(valid.test(location.hash))location.reload()})
 const retry=document.getElementById('retry')
 retry.onclick=()=>location.reload()
 form.onsubmit=e=>{
  e.preventDefault()
  const fragment=form.querySelector('input').value.trim().split('#').at(-1)
  if(valid.test('#'+fragment)){
   location.hash=fragment
   location.reload()
  }else status.textContent='Check that you copied the full link.'
 }
 function unlock(){
  form.hidden=false
  status.textContent='Open the original private link on this device.'
 }
 async function download(file){
  const response=await fetch(file,{cache:file.startsWith('objects/')?'force-cache':'no-store',referrerPolicy:'no-referrer'})
  if(!response.ok)throw Error('Preview unavailable')
  return response.arrayBuffer()
 }
 const header=()=>download('release.bin?t='+Date.now())
 async function read(key,bytes){
  return JSON.parse(decoder.decode(await vault.open(key,bytes,'release-v1')))
 }
 async function start(){
  if(!sw||!globalThis.DecompressionStream)throw Error('Browser support required')
  const last=await vault.store()
  const key=fragment?await crypto.subtle.importKey('raw',
   Uint8Array.from(atob(fragment.slice(1).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),
   'AES-GCM',false,['decrypt']):last?.key
  if(!key)return unlock()
  const bytes=await header()
  let meta
  try{meta=await read(key,bytes)}catch(err){if(err.name==='OperationError')return unlock();throw err}
  await sw.register('./sw.js',{updateViaCache:'none'})
  await navigator.serviceWorker.ready
  if(!sw.controller)await new Promise((resolve,reject)=>{
   sw.addEventListener('controllerchange',resolve,{once:true})
   setTimeout(()=>reject(Error('Activation timeout')),10000)
  })
  async function loadBlock(name){
   const sealed=await download('objects/'+name)
   const raw=await vault.open(key,sealed,name)
   const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
   return new Response(stream).arrayBuffer()
  }
  const [assets,...blocks]=await Promise.all([download('objects/'+meta.assets),...meta.chunks.map(loadBlock)])
  await vault.open(key,assets,meta.assets)
  const html=await new Blob(blocks).arrayBuffer()
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',html)),b=>b.toString(16).padStart(2,'0')).join('')
  if(digest!==meta.sha)throw Error('Build mismatch')
  await vault.store({key,header:bytes,assets})
  await new Promise((resolve,reject)=>{
   const channel=new MessageChannel()
   channel.port1.onmessage=()=>resolve()
   sw.controller.postMessage({type:'activate-preview',fragment},[channel.port2])
   setTimeout(()=>reject(Error('Activation timeout')),10000)
  })
  const url=new URL(location.href)
  if(!url.search){url.search='?demo';history.replaceState(null,'',url)}
  document.open()
  document.write(decoder.decode(html))
  document.close()
  document.documentElement.dataset.build=meta.revision
  // iOS often resumes an existing document. Never discard a form or a draft.
  let checking=false
  async function check(){
   if(document.hidden||checking||document.getElementById('preview-update'))return
   checking=true
   try{
    const next=await read(key,await header())
    if(next.revision===meta.revision)return
    const box=document.createElement('div')
    box.id='preview-update'
    box.setAttribute('role','status')
    box.style.cssText='position:fixed;inset:max(12px,env(safe-area-inset-top)) 12px auto;z-index:2147483646;background:#31253b;color:white;border-radius:18px;display:flex;align-items:center;justify-content:space-evenly;font:16px system-ui;padding:6px;box-shadow:0 4px 20px #24182a22'
    box.textContent='New version'
    for(const label of ['Reload','Later']){
     const button=document.createElement('button')
     button.style.cssText='font:inherit;color:white;min-height:44px;padding:0 10px;border:0;background:transparent;text-decoration:underline'
     button.textContent=label
     button.onclick=()=>label==='Reload'?location.reload():box.remove()
     box.append(button)
    }
    document.body.append(box)
   }catch{}finally{checking=false}
  }
  window.addEventListener('pageshow',e=>{if(e.persisted)check()})
  document.addEventListener('visibilitychange',check)
  setInterval(check,300000)
 }
 try{await start()}catch{
  status.textContent='Could not open the preview. Check your connection and open the link in an up-to-date browser with website storage enabled.'
  retry.hidden=false
 }
})()
