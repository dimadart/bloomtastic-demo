importScripts('vault.js')
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
const mime={webp:'image/webp',png:'image/png',ttf:'font/ttf',mp4:'video/mp4',html:'text/html; charset=utf-8'}
let current,media,fragment=''
self.addEventListener('message',e=>{
 if(!e.source?.url.startsWith(self.registration.scope)||e.data?.type!=='activate-preview')return
 current=media=null
 fragment=e.data.fragment
 e.ports[0].postMessage('ready')
})
async function serve(name,request){
 const entry=await (current||=vault.store())
 if(!entry)return new Response(null,{status:404})
 const {key,header,assets}=entry
 const meta=JSON.parse(new TextDecoder().decode(await vault.open(key,header,'release-v1')))
 const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
 if(name==='manifest.webmanifest'){
  const manifest={...meta.manifest,start_url:meta.manifest.start_url+fragment}
  if(new URL(request.url).searchParams.has('practice')){
   manifest.name=manifest.short_name='Bloom Practice'
   manifest.id='./?practice'
   manifest.start_url=meta.manifest.start_url+'&practice'+fragment
  }
  return new Response(JSON.stringify(manifest),{headers:{...headers,'Content-Type':'application/manifest+json'}})
 }
 if(!Object.hasOwn(meta.index,name))return new Response(null,{status:404})
 const data=await (media||=vault.open(key,assets,meta.assets))
 const [offset,size]=meta.index[name]
 headers['Content-Type']=mime[name.split('.').pop()]
 headers['Accept-Ranges']='bytes'
 const range=/^bytes=(\d+)-(\d*)$/.exec(request.headers.get('Range')||'')
 const start=range?+range[1]:0,end=range?.[2]?Math.min(size-1,+range[2]):size-1
 if(start>end)return new Response(null,{status:416})
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 headers['Content-Length']=String(end-start+1)
 return new Response(data.slice(offset+start,offset+end+1),{status:range?206:200,headers})
}
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(!url.href.startsWith(self.registration.scope))return
 const name=url.pathname.slice(new URL(self.registration.scope).pathname.length)
 if(name==='manifest.webmanifest'||/^flower-\d+\.png$/.test(name)||name==='pay.html'||name.startsWith('sites/assets/'))
  e.respondWith(serve(name,e.request))
})
