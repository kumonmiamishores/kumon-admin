// Server only. Inject adapters backed by trusted session verification, scanner and private storage.
// Never bundle this service or service credentials into the browser.
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pathPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$/i;
const bucket=k=>k==='direct_debit'?'ekms-direct-debit-restricted':'ekms-student-documents';
function requireThat(ok,msg){if(!ok)throw Error(msg)}
export function createVaultService({authenticate,registry,storage,validatePdf,audit}){
 for(const fn of [authenticate,registry,validatePdf,audit])requireThat(typeof fn==='function','Trusted adapters required');
 async function actor(session,kind){
  const a=await authenticate(session);
  requireThat(a?.active===true&&uuid.test(a.id)&&['owner','instructor'].includes(a.role),'Access denied');
  requireThat(kind!=='direct_debit'||a.role==='owner','Access denied');
  return a.id;
 }
 function location(r,k){requireThat(r?.bucket===bucket(k)&&pathPattern.test(r.path),'Invalid vault location');return r}
 return {
 async intake(session,input,bytes){
  const k=input.kind;requireThat(['policies_procedures','enrollment','direct_debit'].includes(k),'Invalid kind');
  const id=await actor(session,k);
  requireThat(uuid.test(input.request_id)&&Array.isArray(input.student_ids)&&input.student_ids.every(x=>uuid.test(x))&&new Set(input.student_ids.map(x=>x.toLowerCase())).size===input.student_ids.length&&input.student_ids.length>=1&&input.student_ids.length<=20,'Invalid assignment');
  requireThat(input.assignment_reviewed===true&&(input.student_ids.length===1||input.family_reviewed===true)&&(k!=='enrollment'||input.student_ids.length===1),'Assignment review required');
  requireThat((x=>x instanceof Uint8Array)(bytes)&&bytes.length>=10&&bytes.length<=20000000&&new TextDecoder().decode(bytes.subarray(0,5))==='%PDF-'&&new TextDecoder().decode(bytes.subarray(-1024)).trimEnd().endsWith('%%EOF'),'Invalid PDF');
  // Signature is only a format precheck. A production validator must scan actual bytes.
  const original=new Uint8Array(bytes);requireThat(await validatePdf(new Uint8Array(original))===true,'PDF validation failed');
  const sha=await hash(original);
  const r=location(await registry('reserve',id,{request_id:input.request_id,kind:k,student_ids:input.student_ids,form_version:input.form_version,filename:'original.pdf',assignment_reviewed:true,family_reviewed:input.family_reviewed===true,size:original.length,verified_sha256:sha}),k);
  if(!r.document_id){
   // Adapter must return already_exists only for a verified storage conflict, not other errors.
   const result=await storage.put(r.bucket,r.path,original,{contentType:'application/pdf',upsert:false});
   requireThat(['stored','already_exists'].includes(result),'Upload failed');
  }
  const stored=await storage.get(r.bucket,r.path);
  requireThat((x=>x instanceof Uint8Array)(stored)&&stored.length===original.length&&(await hash(stored))===sha,'Stored bytes mismatch');
  const done=await registry('finalize',id,{request_id:input.request_id,verified_sha256:sha});
  requireThat(uuid.test(done?.document_id)&&done.permission_granted===false,'Registration failed');
  await audit({action:'intake',actor:id,document_id:done.document_id,kind:k});
  return {id:done.document_id,status:'pending_review',permission_granted:false};
 },
 async list(session,{kind,student_id}){
  requireThat(['ordinary','direct_debit'].includes(kind)&&uuid.test(student_id),'Invalid scope');
  const id=await actor(session,kind);
  return registry('list',id,{kind,student_id});
 },
 async retrieve(session,{kind,student_id,document_id}){
  requireThat(['ordinary','direct_debit'].includes(kind)&&uuid.test(student_id)&&uuid.test(document_id),'Invalid scope');
  const id=await actor(session,kind);
  const r=location(await registry('get',id,{kind,student_id,document_id}),kind);
  const bytes=await storage.get(r.bucket,r.path);
  requireThat((x=>x instanceof Uint8Array)(bytes)&&(await hash(bytes))===r.sha256,'Stored bytes mismatch');
  await audit({action:'retrieve',actor:id,document_id,kind});
  return {bytes,headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="document.pdf"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}};
 }
 };
}
