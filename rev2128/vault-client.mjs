// Browser adapter: no service credentials, no signed URLs, no storage object paths.
export function createVaultClient({client,endpoint,enabled=false,fetcher=fetch}){
 const request=async(body,metadata)=>{
  if(!enabled)throw Error('Document upload not accepted');
  const {data,error}=await client.auth.getSession();
  if(error||!data?.session?.access_token)throw Error('Sign in required');
  const headers={Authorization:'Bearer '+data.session.access_token,'Content-Type':metadata?'application/pdf':'application/json'};
  if(metadata)headers['X-eKMS-Metadata']=JSON.stringify(metadata);
  const r=await fetcher(endpoint,{method:'POST',headers,cache:'no-store',credentials:'omit',body:metadata?body:JSON.stringify(body)});
  if(!r.ok)throw Error('Document request not completed');
  return r;
 };
 return {
  async challenge(device_id,request_id,kind){const r=await request({action:'scan_challenge',device_id,request_id,kind}),x=await r.json();if(x.device_id!==device_id||x.request_id!==request_id||x.kind!==kind||typeof x.nonce!=='string')throw Error('Invalid station challenge');return x},
  async upload(file,metadata){const r=await request(file,metadata),x=await r.json();if(x?.permission_granted!==false||x.status!=='pending_review'||typeof x.id!=='string')throw Error('Invalid registration response');return x},
  async list(student_id,kind){const r=await request({action:'list',student_id,kind}),x=await r.json();if(!Array.isArray(x.documents))throw Error('Invalid response');return x.documents},
  async retrieve(student_id,kind,document_id){const r=await request({action:'retrieve',student_id,kind,document_id});if(r.headers.get('content-type')!=='application/pdf')throw Error('Invalid response');return r.blob()}
 };
}
export function documentCompleteness(records,required){
 // Recorded originals are not proof of consent. Only reviewed records count as complete.
 return required.map(kind=>({kind,status:records.some(d=>d.kind===kind&&d.status==='reviewed')?'reviewed':records.some(d=>d.kind===kind&&d.status==='pending_review')?'pending_review':'missing'}));
}
