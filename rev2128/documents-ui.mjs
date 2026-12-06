import {permissions,currentPermission,statusText,permissionTone,contactPermissions} from './documents.mjs';
const node=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const button=(label,fn)=>{const b=node('button',label);b.type='button';b.onclick=fn;return b};
export async function mountDocuments(root,client,studentId,{readOnly=true}={}){
 const rpc=async(action,payload={})=>{if(readOnly&&action!=='list')throw Error('Document writes disabled in development');const result=await client.rpc('ekms_documents_rpc',{p_action:action,p_payload:{...payload,student_id:studentId}});if(result.error)throw Error(result.error.message);return result.data};
 const badge=(state,key)=>{const e=node('span',statusText[state]||state);e.dataset.tone=permissionTone(state,key==='corporate_media'||key?.startsWith('center_')?'optional':'operational');e.className='document-state';return e};
 const showPdf=async(bucket,path)=>{const {data,error}=await client.storage.from(bucket).download(path);if(error)throw Error(error.message);const url=URL.createObjectURL(new Blob([data],{type:'application/pdf'}));const d=node('dialog');const frame=node('iframe');frame.title='Original PDF';frame.src=url;frame.style.cssText='width:min(80vw,900px);height:70vh;border:0';d.append(button('Close',()=>d.close()),frame);document.body.append(d);d.addEventListener('close',()=>{URL.revokeObjectURL(url);d.remove()},{once:true});d.showModal()};
 let revision=0;
 async function render(){const run=++revision;root.replaceChildren(node('p','Loading documents…'));try{
 const data=await rpc('list');if(run!==revision||!root.isConnected)return;root.replaceChildren(node('h3','Documents & Authorizations'),node('p','Documented permissions only — operational pickup settings are unchanged in this candidate.'));
 const section=node('section');section.append(node('h4','Student authorizations'));for(const key of Object.keys(permissions).slice(4)){const line=node('p');line.append(node('strong',permissions[key]+' — '),badge(currentPermission(data.history,key).state,key));section.append(line)}root.append(section);
 const contacts=node('section');contacts.append(node('h4','Contact permissions'));for(const c of data.contacts){const line=node('div');line.append(node('strong',c.name+' · '+c.relationship+(c.active?'':' · Inactive')));for(const p of contactPermissions(data.history,c.id)){const cell=node('p');cell.append(node('span',permissions[p.key]+' — '),badge(p.state,p.key));line.append(cell)}contacts.append(line)}root.append(contacts);
 const docs=node('section');docs.append(node('h4','Original documents'));for(const [bucket,rows] of [['ekms-enrollment-review',data.enrollment],['ekms-student-documents',data.documents]])for(const d of rows){const line=node('p');line.append(node('span',d.filename+' · '),button('View original',()=>showPdf(bucket,d.storage_path).catch(e=>status.textContent=e.message)));docs.append(line)}if(!data.enrollment.length&&!data.documents.length)docs.append(node('p','No documents on file'));root.append(docs);
 const history=node('details');history.append(node('summary','Authorization history'));for(const e of data.history){const c=data.contacts.find(c=>c.id===e.contact_id);history.append(node('p',e.effective_on+' · '+permissions[e.permission]+' · '+(c?c.name+' · ':'')+statusText[e.state]+' · '+e.reason))}root.append(history);
 const status=node('p');status.setAttribute('role','status');root.append(status);
 if(readOnly){root.append(node('p','Document mutations disabled pending backend and policy acceptance.'));return;}
 const upload=node('details');upload.append(node('summary','Upload original signed document'));
 const form=node('form'), field=(label,input)=>{const l=node('label',label+' ');l.append(input);form.append(l);return input};
 const file=field('Original PDF',node('input'));file.type='file';file.accept='application/pdf';file.required=true;
 const kind=field('Document type',node('select'));for(const k of ['enrollment','amendment','pickup','information','emergency','departure','corporate_media','center_media','revocation','other']){const o=node('option',k.replaceAll('_',' '));o.value=k;kind.append(o)}
 const version=field('Form version / academic year',node('input')), signer=field('Authorizing parent or guardian',node('input')), date=field('Signed date',node('input'));date.type='date';
 const save=node('button','Save original');save.type='submit';form.append(save);upload.append(form);root.append(upload);
 form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const f=file.files[0];if(!f||f.size>20000000||f.type!=='application/pdf'||new TextDecoder().decode(await f.slice(0,5).arrayBuffer())!=='%PDF-')throw Error('Choose a PDF up to 20 MB');const path=crypto.randomUUID()+'.pdf';const result=await client.storage.from('ekms-student-documents').upload(path,f,{contentType:'application/pdf',upsert:false});if(result.error)throw Error(result.error.message);await rpc('register',{storage_path:path,filename:f.name,kind:kind.value,form_version:version.value,signer:signer.value,signed_on:date.value});await render()}catch(err){status.textContent='Document not registered: '+err.message;save.disabled=false}};
 const record=node('details');record.append(node('summary','Record reviewed authorization evidence'));const rf=node('form');const rfField=(label,input)=>{const l=node('label',label+' ');l.append(input);rf.append(l);return input};
 const perm=rfField('Permission',node('select'));for(const [k,v] of Object.entries(permissions)){const o=node('option',v);o.value=k;perm.append(o)}
 const contact=rfField('Contact (where applicable)',node('select'));contact.append(new Option('Student-level authorization',''));for(const c of data.contacts)contact.append(new Option(c.name,c.id));
 const state=rfField('Status',node('select'));for(const k of ['pending','granted','declined','suspended','revoked'])state.append(new Option(statusText[k],k));
 const evidence=rfField('Supporting signed document',node('select'));evidence.append(new Option('Not yet on file',''));for(const d of data.documents.filter(d=>d.signed_on&&d.signer))evidence.append(new Option(d.filename,d.id));
 const reason=rfField('Review reason',node('textarea'));reason.required=true;reason.minLength=3;
 const expiry=rfField('Expiration (only if applicable)',node('input'));expiry.type='date';
 const apply=node('button','Record evidence');apply.type='submit';rf.append(apply);record.append(rf);root.append(record);
 rf.onsubmit=async e=>{e.preventDefault();apply.disabled=true;try{await rpc('event',{permission:perm.value,contact_id:contact.value,state:state.value,document_id:evidence.value,reason:reason.value,expires_on:expiry.value});await render()}catch(err){status.textContent='Authorization not recorded: '+err.message;apply.disabled=false}};
 }catch(err){if(run===revision&&root.isConnected)root.replaceChildren(node('p','Documents unavailable: '+err.message),button('Retry',render))}}
 await render();
}
