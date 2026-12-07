// Server-side candidate: a registered intake station signs an exact-byte scan verdict.
// No browser-held secrets. Registry must atomically consume a nonce and check current device status.
const HEX=/^[a-f0-9]{64}$/;const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowed={policies_procedures:'center_scanner',direct_debit:'center_scanner',enrollment:'kumon_download'};
const utf8=new TextEncoder();
export const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export function canonicalScan(x){
 return JSON.stringify(['ekms-scan-v1',x.device_id,x.actor_id,x.request_id,x.nonce,x.kind,x.source,x.sha256,x.size,x.scanned_at,x.engine,x.signature_date,x.pdf_valid,x.malware_clean]);
}
const exact=(x)=>typeof x==='string'&&x.length>0&&x.length<=120;
export function createAttestationVerifier({getDevice,consumeNonce,now=()=>Date.now()}){
 if(typeof getDevice!=='function'||typeof consumeNonce!=='function')throw Error('Trusted registry required');
 return async({actor,input,bytes,attestation:a,signature})=>{
  try{
   if(!a||!actor?.active||!['owner','instructor'].includes(actor.role)||!UUID.test(actor.id)||!UUID.test(a.device_id)||a.actor_id!==actor.id||!UUID.test(input.request_id)||a.request_id!==input.request_id||!UUID.test(a.nonce)||!Object.hasOwn(allowed,input.kind)||a.kind!==input.kind||a.source!==allowed[input.kind]||input.kind==='direct_debit'&&actor.role!=='owner')return false;
   if(!(bytes instanceof Uint8Array)||bytes.length<10||bytes.length>20_000_000||a.size!==bytes.length||!HEX.test(a.sha256)||a.sha256!==await sha256(bytes)||a.pdf_valid!==true||a.malware_clean!==true||!exact(a.engine)||!Number.isSafeInteger(a.scanned_at)||!Number.isSafeInteger(a.signature_date))return false;
   const t=now();if(a.scanned_at>t+30000||t-a.scanned_at>300000||a.signature_date>a.scanned_at||a.scanned_at-a.signature_date>86400000)return false;
   if(!(signature instanceof Uint8Array)||signature.length!==64)return false;
   const d=await getDevice(a.device_id);if(!d?.active||!Array.isArray(d.kinds)||!d.kinds.includes(input.kind)||!d.public_key)return false;
   const key=await crypto.subtle.importKey('jwk',d.public_key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
   if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,utf8.encode(canonicalScan(a))))return false;
   return await consumeNonce({device_id:a.device_id,actor_id:actor.id,request_id:a.request_id,nonce:a.nonce,kind:a.kind,sha256:a.sha256})===true;
  }catch{return false}
 };
}
