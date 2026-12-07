// Server-side only. Never configure a public scanning service with confidential documents.
export function createPrivateScanner({url,token,fetcher=fetch,timeoutMs=15000}={}){
 let endpoint;try{endpoint=new URL(url)}catch{return async()=>false}
 if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!token||!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>30000)return async()=>false;
 return async bytes=>{
  if(!(bytes instanceof Uint8Array)||bytes.length<10||bytes.length>20000000)return false;
  const body=bytes.slice(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),b=>b.toString(16).padStart(2,'0')).join('');
  const controller=new AbortController();let timer;
  try{
   const result=await Promise.race([fetcher(endpoint.href,{method:'POST',headers:{'Authorization':'Bearer '+token,'Content-Type':'application/pdf','X-Content-SHA256':digest,'Cache-Control':'no-store'},body,signal:controller.signal,redirect:'error',cache:'no-store'}).then(async r=>{if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json'))return false;const v=await r.json();return v?.decision==='clean'&&v.sha256===digest&&v.pdf_valid===true&&v.malware_scan_complete===true&&v.policy_scan_complete===true&&typeof v.engine_version==='string'&&v.engine_version.length>0;}),new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(false)},timeoutMs)})]);
   return result===true;
  }catch{return false}finally{clearTimeout(timer)}
 };
}
