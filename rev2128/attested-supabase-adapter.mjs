// Server-only REST adapter. Service key never leaves server. Production scanning must be injected.
export function createSupabaseAdapters({url,serviceKey,publishableKey,validatePdf,fetcher=fetch}){
 if(!url||!serviceKey||!publishableKey||typeof validatePdf!=='function')throw Error('Missing server configuration');
 const base=url.replace(/\/$/,'');
 const privileged={apikey:serviceKey,Authorization:'Bearer '+serviceKey};
 const rpc=async(name,payload)=>{const r=await fetcher(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{...privileged,'Content-Type':'application/json'},body:JSON.stringify(payload)});if(!r.ok)throw Error('Registry request failed');if(r.status===204)return null;return r.json()};
 const auth=async token=>{
  const u=await fetcher(base+'/auth/v1/user',{headers:{apikey:publishableKey,Authorization:'Bearer '+token}});if(!u.ok)return null;
  const {id}=await u.json();if(!/^[0-9a-f-]{36}$/i.test(id))return null;
  const p=await fetcher(base+'/rest/v1/staff_profiles?select=user_id,role,active&user_id=eq.'+encodeURIComponent(id),{headers:privileged});if(!p.ok)return null;
  const rows=await p.json();if(rows.length!==1||rows[0].active!==true||!['owner','instructor'].includes(rows[0].role))return null;
  return {id,role:rows[0].role,active:true};
 };
 const path=(b,p)=>base+'/storage/v1/object/'+encodeURIComponent(b)+'/'+encodeURIComponent(p);
 return {
  authenticateToken:auth, authenticate:async session=>session,
  registry:(action,actor,payload)=>rpc('ekms_vault_registry_backend',{p_action:action,p_actor:actor,p_payload:payload}),
  audit:({action,actor,document_id,kind})=>rpc('ekms_vault_audit_backend',{p_actor:actor,p_action:action,p_document:document_id,p_kind:kind}),
  validatePdf,
  getDevice:device=>rpc('ekms_vault_scan_device',{p_device:device}),
  issueChallenge:({device_id,actor_id,request_id,kind})=>rpc('ekms_vault_issue_scan_nonce',{p_device:device_id,p_actor:actor_id,p_request:request_id,p_kind:kind}),
  consumeNonce:({device_id,actor_id,request_id,nonce,kind,sha256})=>rpc('ekms_vault_consume_scan_nonce',{p_device:device_id,p_actor:actor_id,p_request:request_id,p_nonce:nonce,p_kind:kind,p_sha256:sha256}),
  storage:{
   put:async (b,p,bytes)=>{const r=await fetcher(path(b,p),{method:'POST',headers:{...privileged,'Content-Type':'application/pdf','x-upsert':'false'},body:bytes});if(r.ok)return 'stored';if(r.status===409)return 'already_exists';throw Error('Storage upload failed')},
   get:async(b,p)=>{const r=await fetcher(base+'/storage/v1/object/authenticated/'+encodeURIComponent(b)+'/'+encodeURIComponent(p),{headers:privileged});if(!r.ok)throw Error('Storage retrieval failed');const size=Number(r.headers.get('content-length'));if(size>20_000_000)throw Error('Invalid stored size');const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length>20_000_000)throw Error('Invalid stored size');return bytes}
  }
 };
}
