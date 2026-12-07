// Runtime-independent HTTP boundary. Never expose service credentials to client.
const MAX=20_000_000;
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(status,data,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json',...extra}});
async function limitedBody(req,max){
 const declared=req.headers.get('content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>max))throw Error('size');
 if(!req.body)throw Error('body');const r=req.body.getReader();let size=0;const chunks=[];
 try{while(true){const {done,value}=await r.read();if(done)break;size+=value.byteLength;if(size>max){await r.cancel();throw Error('size')}chunks.push(value)}}finally{r.releaseLock()}
 const buf=new Uint8Array(size);let offset=0;for(const c of chunks){buf.set(c,offset);offset+=c.length}return buf;
}
export function createEndpoint({service,origin,enabled=false,authenticate,issueChallenge}){
 if(typeof authenticate!=='function'||!origin)throw Error('Configuration missing');
 return async req=>{
  if(req.headers.get('origin')!==origin)return json(403,{error:'Access denied'});
  const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin'};
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type, x-ekms-metadata'}});
  if(req.method!=='POST')return json(405,{error:'Method not allowed'},cors);
  const token=req.headers.get('authorization');if(!token?.startsWith('Bearer '))return json(401,{error:'Authentication required'},cors);
  let session;try{session=await authenticate(token.slice(7));if(!session)return json(401,{error:'Authentication required'},cors)}catch{return json(401,{error:'Authentication required'},cors)}
  if(!enabled)return json(503,{error:'Document service not accepted'},cors);
  try{
   const type=req.headers.get('content-type')||'';
   if(type==='application/pdf'){
    const m=req.headers.get('x-ekms-metadata');if(!m||m.length>12000)return json(400,{error:'Invalid metadata'},cors);
    const input=JSON.parse(m);const bytes=await limitedBody(req,MAX);
    return json(200,await service.intake(session,input,bytes),cors);
   }
   if(type!=='application/json')return json(415,{error:'Unsupported content type'},cors);
   const input=JSON.parse(new TextDecoder().decode(await limitedBody(req,12000)));
   if(input.action==='scan_challenge'){
    if(typeof issueChallenge!=='function')return json(503,{error:'Station not accepted'},cors);
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const source={enrollment:'kumon_download',policies_procedures:'center_scanner',direct_debit:'center_scanner'};
    if(!session.active||!['owner','instructor'].includes(session.role)||!uuid.test(session.id)||!uuid.test(input.device_id)||!uuid.test(input.request_id)||!Object.hasOwn(source,input.kind)||(input.kind==='direct_debit'&&session.role!=='owner'))return json(403,{error:'Access denied'},cors);
    const nonce=await issueChallenge({device_id:input.device_id,actor_id:session.id,request_id:input.request_id,kind:input.kind});
    if(!uuid.test(nonce))return json(403,{error:'Station unavailable'},cors);
    return json(200,{device_id:input.device_id,actor_id:session.id,request_id:input.request_id,kind:input.kind,source:source[input.kind],nonce},cors);
   }
   if(input.action==='list')return json(200,{documents:await service.list(session,input)},cors);
   if(input.action==='retrieve'){const r=await service.retrieve(session,input);return new Response(r.bytes,{status:200,headers:{...r.headers,...headers,...cors}})}
   return json(400,{error:'Invalid action'},cors);
  }catch(e){return json(e.message==='size'?413:400,{error:'Document request not completed'},cors)}
 };
}
