import {parseDraft,reconcile} from './ksis-model.mjs';
const $=id=>document.getElementById(id),base='https://fgxvthlzqouczldezgqw.supabase.co';
const node=(t,txt)=>{const n=document.createElement(t);if(txt!=null)n.textContent=txt;return n;};
let key='',token='',factor='',challenge='',generation=0,students=[],draft=null,busy=false,timer;
const notice=t=>$('notice').textContent=t;
function reset(){generation++;key=token=factor=challenge='';students=[];draft=null;busy=false;clearTimeout(timer);for(const i of ['anon','email','password','otp','draft'])$(i).value='';$('source').checked=false;$('rows').replaceChildren();$('counts').textContent='';$('app').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('loginform').hidden=false;$('mfaform').hidden=true;}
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
$('load').onclick=()=>action(async g=>{if(!$('source').checked)throw Error('Confirm report settings first');const f=$('draft').files[0];if(!f||f.size>5e6)throw Error('Select local JSON under 5 MB');const d=parseDraft(JSON.parse(await f.text()));if(g!==generation)return;await loadStudents();draft=d;$('draft').value='';render();notice('Local report compared; no student data changed.');});
$('refresh').onclick=()=>action(async()=>{await loadStudents();render();notice('Attendance refreshed.');});
$('exceptions').onchange=render;
function editRow(r){
 const div=node('details');div.className='flag';div.append(node('summary','Review or correct source row '+r.row));div.append(node('p','Source '+r.source_file+'/'+r.source_page+' · row '+r.row+' · '+r.original.flags.join('; ')));
 for(const k of ['kumon_id','first_name','last_name','subject','st1','st2','enroll_date','st2_end_month']){
  const label=node('label',k.replaceAll('_',' '));const input=node('input');input.value=r.pending?.[k]??r[k];input.maxLength=300;input.oninput=()=>{r.pending={...(r.pending||{}),[k]:input.value};};label.append(input);div.append(label);
 }
 const b=node('button','Confirm corrections against original source');b.onclick=()=>{Object.assign(r,r.pending||{});delete r.pending;r.checked=true;render();};div.append(b);return div;
}
function render(){
 const root=$('rows');root.replaceChildren();if(!draft)return;
 const r=reconcile(draft.rows,students);$('counts').textContent=draft.month+' · '+draft.rows.length+' subject rows · '+r.matches.length+' candidate IDs · '+r.matches.filter(x=>x.state==='Verified identity').length+' recognized · '+r.exceptions.length+' invalid rows · '+r.absent.length+' Attendance exceptions';
 for(const row of r.exceptions)root.append(editRow(row));
 for(const m of r.matches){
  if($('exceptions').checked&&!m.review)continue;
  const box=node('details');box.className='panel';box.append(node('summary',m.last+', '+m.first+' · '+m.id+' · '+m.state));
  box.append(node('p','Reported subjects: '+m.subjectSet+' | Attendance: '+(m.student?.subjects.join('/')??'No match')+(m.subjectDiff?' · subject difference':'')+(m.student&&!m.student.active?' · Attendance inactive':'')));
  for(const x of m.rows){box.append(node('p','Source '+x.source_file+'/'+x.source_page+' row '+x.row+' · '+x.subject+' · ST1 '+x.st1+' · ST2 '+x.st2+' · Enrolled '+x.enroll_date));box.append(editRow(x));}
  if(m.canVerify){const b=node('button','Verify identity against K-SIS source');b.onclick=()=>action(async()=>{if(m.rows.some(x=>x.pending))throw Error('Confirm pending row corrections first');if(!confirm('I checked the original K-SIS report and confirm this ID and name belong to the selected Attendance student.'))return;
    const ref='K-SIS '+draft.month+'; '+m.rows.map(x=>x.source_file+'/'+x.source_page+' row '+x.row).join(', ');
    const rr=await req('/rest/v1/rpc/ksis_verify_student',{p_student_id:m.student.id,p_kumon_id:m.id,p_first_name:m.first,p_last_name:m.last,p_source_reference:ref});if(!['verified','already_verified'].includes(rr.data))throw Error('Unexpected verification response');await loadStudents();render();notice(rr.data==='already_verified'?'Identity already verified.':'Identity verification recorded.');
  });box.append(b);}
  root.append(box);
 }
 const absent=node('details');absent.append(node('summary','Active Attendance students not matched ('+r.absent.length+')'));for(const s of r.absent)absent.append(node('p',s.last_name+', '+s.first_name+' · '+(s.kumon_id??'Missing ID')));root.append(absent);
}
