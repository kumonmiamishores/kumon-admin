import {parseDraft,reconcile} from './ksis-model.mjs';
const $=id=>document.getElementById(id),base='https://fgxvthlzqouczldezgqw.supabase.co';
const node=(t,txt)=>{const n=document.createElement(t);if(txt!=null)n.textContent=txt;return n;};
let selected=new Set();
let key='',token='',factor='',challenge='',generation=0,students=[],draft=null,busy=false,timer;
const notice=t=>$('notice').textContent=t;
function reset(){generation++;key=token=factor=challenge='';students=[];draft=null;selected.clear();busy=false;clearTimeout(timer);for(const i of ['anon','email','password','otp','draft'])$(i).value='';$('source').checked=false;$('rows').replaceChildren();$('counts').textContent='';$('app').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('loginform').hidden=false;$('mfaform').hidden=true;}
function touch(){clearTimeout(timer);timer=setTimeout(()=>{reset();notice('Session cleared after inactivity.');},900000);}
async function req(path,body,auth=true,range){
 const g=generation,headers={apikey:key};if(auth&&token)headers.Authorization='Bearer '+token;
 if(body!==undefined)headers['Content-Type']='application/json';if(range){headers.Range=range;headers.Prefer='count=exact';}
 const r=await fetch(base+path,{headers,method:body===undefined?'GET':'POST',body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
 if(g!==generation)throw Error('Session ended');if(!r.ok)throw Error('Request rejected (HTTP '+r.status+'). Check permission or source conflict.');
 return {data:await r.json(),range:r.headers.get('content-range')};
}
async function action(fn){if(busy)return;busy=true;let g=generation;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn(g);}catch(e){if(g===generation)notice(e.message);}finally{if(g===generation){busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}}}
async function loadStudents(){
 const q='/rest/v1/students?select=id,kumon_id,first_name,last_name,subjects,active,retired_duplicate_of,ksis_verified_kumon_id,ksis_verified_first_name,ksis_verified_last_name,ksis_verified_at&order=id';
 const r=await req(q,undefined,true,'0-999');if(!Array.isArray(r.data)||!r.range||Number(r.range.split('/')[1])!==r.data.length||!r.data.length)throw Error('Attendance roster incomplete or unauthorized');
 students=r.data;
}
async function enter(){await loadStudents();$('login').hidden=true;$('app').hidden=false;$('logout').hidden=false;touch();notice('Attendance roster retrieved.');}
$('loginform').onsubmit=e=>{e.preventDefault();action(async()=>{
 if(location.origin!=='https://kumonmiamishores.github.io')throw Error('Approved origin required');
 key=$('anon').value.trim();let payload;try{payload=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));}catch{}if(payload?.role!=='anon'||payload?.ref!=='fgxvthlzqouczldezgqw'){key='';$('anon').value='';throw Error('Use only the Attendance legacy anon key, never a service-role key');}const email=$('email').value.trim(),password=$('password').value;$('anon').value=$('password').value='';
 const r=await req('/auth/v1/token?grant_type=password',{email,password},false);token=r.data.access_token;
 const u=await req('/auth/v1/user');const fs=(u.data.factors||[]).filter(f=>f.status==='verified');
 if(fs.length){if(fs.length!==1||fs[0].factor_type!=='totp')throw Error('Unsupported MFA configuration');factor=fs[0].id;challenge=(await req('/auth/v1/factors/'+factor+'/challenge',{})).data.id;$('loginform').hidden=true;$('mfaform').hidden=false;notice('Enter current authenticator code.');touch();}
 else await enter();
});};
$('mfaform').onsubmit=e=>{e.preventDefault();action(async()=>{const code=$('otp').value;$('otp').value='';token=(await req('/auth/v1/factors/'+factor+'/verify',{challenge_id:challenge,code})).data.access_token;await enter();});};
$('logout').onclick=async()=>{try{if(token)await fetch(base+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token},credentials:'omit',redirect:'error'});}catch{}finally{reset();notice('Signed out.');}};
for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,()=>{if(token)touch();});
window.addEventListener('pagehide',reset);window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
$('load').onclick=()=>action(async g=>{if(!$('source').checked)throw Error('Confirm report settings first');const f=$('draft').files[0];if(!f||f.size>5e6)throw Error('Select local JSON under 5 MB');const d=parseDraft(JSON.parse(await f.text()));if(g!==generation)return;await loadStudents();draft=d;selected.clear();$('draft').value='';render();notice('Local report compared; no student data changed.');});
$('refresh').onclick=()=>action(async()=>{await loadStudents();selected.clear();render();notice('Attendance refreshed.');});
$('exceptions').onchange=render;
function editRow(r){
 const div=node('details');div.className='flag';div.append(node('summary','File '+r.source_file+' · page '+r.source_page+' · row '+r.row+' · '+r.last_name+', '+r.first_name));div.append(node('p','Source '+r.source_file+'/'+r.source_page+' · row '+r.row+' · '+r.original.flags.join('; ')));
 for(const k of ['kumon_id','first_name','last_name','subject','st1','st2','enroll_date','st2_end_month']){
  const label=node('label',k.replaceAll('_',' '));const input=node('input');input.value=r.pending?.[k]??r[k];input.maxLength=300;input.oninput=()=>{r.pending={...(r.pending||{}),[k]:input.value};selected.clear();document.querySelectorAll('.identity-select').forEach(c=>c.checked=false);updateSelection();};label.append(input);div.append(label);
 }
 const b=node('button','Confirm corrections against original source');b.onclick=()=>{Object.assign(r,r.pending||{});delete r.pending;r.checked=true;selected.clear();render();};div.append(b);return div;
}
function sourceRef(m){return 'K-SIS '+draft.month+'; '+m.rows.map(x=>x.source_file+'/'+x.source_page+' row '+x.row).join(', ');}
async function verify(m){const rr=await req('/rest/v1/rpc/ksis_verify_student',{p_student_id:m.student.id,p_kumon_id:m.id,p_first_name:m.first,p_last_name:m.last,p_source_reference:sourceRef(m)});if(!['verified','already_verified'].includes(rr.data))throw Error('Unexpected verification response');return rr.data;}
function eligible(m){return m.canVerify&&m.state==='Initial verification'&&!m.rows.some(x=>x.pending);}
function updateSelection(){ $('selectioncount').textContent=selected.size+' individually selected for verification'; }
$('bulk').onclick=()=>action(async g=>{
 if(!draft||draft.rows.some(x=>x.pending))throw Error('Confirm or discard pending corrections first');
 const list=reconcile(draft.rows,students).matches.filter(m=>selected.has(m.id)&&eligible(m));
 if(!list.length||list.length!==selected.size)throw Error('Selection changed; review again');
 if(!confirm('Confirm that you personally checked the original K-SIS source for all '+list.length+' selected identities. Only these identities will be recorded.'))return;
 let done=0,failed=false;
 for(const m of list){if(g!==generation)return;try{await verify(m);done++;selected.delete(m.id);touch();notice('Recorded '+done+' of '+list.length);}catch{failed=true;break;}}
 if(g!==generation)return;selected.clear();try{await loadStudents();render();}catch{students=[];draft=null;$('rows').replaceChildren();$('counts').textContent='';updateSelection();throw Error(done+' recorded; roster refresh failed. Reimport before continuing.');}
 notice(done+' of '+list.length+' recorded or already verified.'+(failed?' Stopped at first rejection; refresh and review before retrying.':''));
});
$('save').onclick=()=>action(async()=>{
 if(!draft||draft.rows.some(x=>x.pending))throw Error('Confirm pending corrections first');
 const rows=draft.rows.map(r=>{const {original,index,checked,pending,...data}=r;return {...data,flags:[...r.flags],original_source:original.original_source??original};});
 const payload={schema:'ksis-draft-v1',center:'Miami Shores',status:'UNVERIFIED_DRAFT',month:draft.month,expected:rows.length,rows};
 const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
 const a=node('a');a.href=url;a.download='ksis-'+draft.month+'-corrected-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 notice('Corrected local draft saved. OCR flags retained; source review required upon reimport.');
});
function render(){
 const root=$('rows');root.replaceChildren();if(!draft)return;
 const r=reconcile(draft.rows,students);
 const recognized=r.matches.filter(x=>x.state==='Verified identity').length;
 const initial=r.matches.filter(eligible).length;
 const conflicts=r.matches.filter(x=>x.state!=='Verified identity'&&x.state!=='Initial verification').length;
 const enrollment=r.matches.filter(x=>x.subjectDiff||x.student&&!x.student.active||x.rows.some(y=>y.st1!=='C'||y.st2)).length;
 $('counts').textContent=draft.month+' · '+draft.rows.length+' subject rows · '+r.matches.length+' candidate IDs · '+recognized+' recognized · '+initial+' initial matches · '+conflicts+' identity exceptions · '+r.exceptions.length+' invalid rows · '+enrollment+' enrollment review · '+r.absent.length+' Attendance exceptions';
 for(const id of selected)if(!r.matches.some(m=>m.id===id&&eligible(m)))selected.delete(id);updateSelection();
 function group(title,items){const d=node('details');d.open=true;d.className='panel';d.append(node('summary',title+' ('+items.length+')'));for(const x of items)d.append(x);root.append(d);}
 group('Invalid OCR rows',r.exceptions.map(editRow));
 const buckets=[[],[],[],[]];
 for(const m of r.matches){
  const enrollmentReview=m.subjectDiff||m.student&&!m.student.active||m.rows.some(y=>y.st1!=='C'||y.st2);
  if($('exceptions').checked&&m.state==='Verified identity'&&!enrollmentReview)continue;
  const box=node('details');box.className='panel';box.append(node('summary',m.last+', '+m.first+' · '+m.id+' · '+m.state));
  box.append(node('p','K-SIS: '+m.last+', '+m.first+' | Attendance: '+(m.student?m.student.last_name+', '+m.student.first_name:'No exact ID match')));
  box.append(node('p','Reported subjects: '+m.subjectSet+' | Attendance: '+(m.student?.subjects.join('/')??'No match')+(m.subjectDiff?' · subject difference':'')+(m.student&&!m.student.active?' · Attendance inactive':'')));
  for(const x of m.rows){box.append(node('p','Source '+x.source_file+'/'+x.source_page+' row '+x.row+' · '+x.subject+' · ST1 '+x.st1+' · ST2 '+x.st2+' · Enrolled '+x.enroll_date));box.append(editRow(x));}
  if(eligible(m)){const label=node('label',' I checked ID and name against original K-SIS source');label.className='check';const c=node('input');c.type='checkbox';c.className='identity-select';c.checked=selected.has(m.id);c.onchange=()=>{if(c.checked)selected.add(m.id);else selected.delete(m.id);updateSelection();};label.prepend(c);box.append(label);}
  if(m.canVerify){const b=node('button','Verify this identity');b.onclick=()=>action(async()=>{if(m.rows.some(x=>x.pending))throw Error('Confirm pending row corrections first');if(!confirm('I checked the original K-SIS report and confirm the ID and name.'))return;await verify(m);selected.delete(m.id);await loadStudents();render();notice('Identity verification recorded.');});box.append(b);}
  buckets[m.state==='Initial verification'?1:m.state!=='Verified identity'?0:enrollmentReview?2:3].push(box);
 }
 group('Identity conflicts / missing matches',buckets[0]);group('Initial identity verification',buckets[1]);group('Verified identities — enrollment review only',buckets[2]);if(!$('exceptions').checked)group('Verified identities — no current exception',buckets[3]);
 group('Active Attendance students not matched',r.absent.map(s=>node('p',s.last_name+', '+s.first_name+' · '+(s.kumon_id??'Missing ID'))));
}
