import {hierarchy,summarize,exceptions,cents,reviewDraft,newestFirst} from './model.mjs';
const $=id=>document.getElementById(id), base='https://gscdlyzyphgldnsdwouc.supabase.co';
const origin='https://kumonmiamishores.github.io';
let anon='', token='', factor='', challenge='', customers=[], epoch=0, busy=false, idle=null;
const notice=t=>$('notice').textContent=t;
const clear=(el)=>el.replaceChildren();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const v=x=>x==null?'Not reported':String(x);
function reset(msg='Signed out.'){epoch++;token=anon=factor=challenge='';customers=[];busy=false;clearTimeout(idle);$('login').hidden=false;$('loginform').hidden=false;$('mfaform').hidden=true;$('app').hidden=true;$('logout').hidden=true;for(const id of ['anon','email','password','otp','search'])$(id).value='';clear($('results'));clear($('detail'));clear($('draftreview'));$('draftfile').value='';$('filtersconfirmed').checked=false;$('rosterpanel').open=false;notice(msg);}
function touch(){clearTimeout(idle);idle=setTimeout(()=>reset('Session cleared after 15 minutes of inactivity.'),900000);}
async function request(path,body,auth=true){
  const generation=epoch;
  const headers={apikey:anon};if(auth&&token)headers.Authorization='Bearer '+token;
  if(body!==undefined)headers['Content-Type']='application/json';
  const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(45000)});
  if(generation!==epoch)throw Error('Session changed');
  if(!r.ok){if([401,403].includes(r.status)&&path.startsWith('/functions/'))reset('Administrator session no longer authorized. Sign in again.');throw Error('Request rejected (HTTP '+r.status+').');}
  return r.json();
}
async function read(body){const r=await request('/functions/v1/quickbooks-read-candidate',body);if(r.success!==true||r.environment!=='production'||r.record_type!==body.record_type||!Array.isArray(r[body.record_type])||r.count!==r[body.record_type].length||(body.customer_id&&r.customer_id!==body.customer_id))throw Error('Unexpected accounting response');return r;}
async function pages(type,opts={},max=30){let start=1,all=[],seen=new Set();for(let p=0;p<max;p++){const r=await read({record_type:type,page_size:100,start_position:start,...opts});for(const x of r[type]){if(typeof x.id!=='string'||seen.has(x.id))throw Error('Incomplete or duplicate '+type+' inventory');seen.add(x.id);all.push(x);}if(!r.may_have_more)return all;if(!Number.isSafeInteger(r.next_start_position)||r.next_start_position<=start)throw Error('Invalid page position');start=r.next_start_position;}throw Error('Page limit reached; no incomplete totals displayed');}
async function action(fn){if(busy)return;busy=true;const g=epoch;document.querySelectorAll('button').forEach(x=>x.disabled=true);try{await fn(g);}catch(e){if(g===epoch)notice(e.message||'Unable to complete request.');}finally{if(g===epoch){busy=false;document.querySelectorAll('button').forEach(x=>x.disabled=false);}}}
$('loginform').addEventListener('submit',e=>{e.preventDefault();action(async()=>{if(location.origin!==origin)throw Error('Live access requires the approved Miami Shores origin.');anon=$('anon').value.trim();const password=$('password').value;const email=$('email').value.trim();$('password').value='';$('anon').value='';const s=await request('/auth/v1/token?grant_type=password',{email,password},false);token=s.access_token;const u=await request('/auth/v1/user');const f=(u.factors||[]).filter(f=>f.factor_type==='totp'&&f.status==='verified');if(f.length!==1)throw Error('Verified MFA factor required');factor=f[0].id;challenge=(await request('/auth/v1/factors/'+factor+'/challenge',{})).id;$('loginform').hidden=true;$('mfaform').hidden=false;notice('Enter current authenticator code.');touch();});});
$('mfaform').addEventListener('submit',e=>{e.preventDefault();action(async()=>{const code=$('otp').value;$('otp').value='';const m=await request('/auth/v1/factors/'+factor+'/verify',{challenge_id:challenge,code});token=m.access_token;factor=challenge='';if(!token)throw Error('MFA verification failed');await loadIndex();$('login').hidden=true;$('app').hidden=false;$('logout').hidden=false;touch();});});
$('logout').onclick=async()=>{try{if(token)await request('/auth/v1/logout?scope=local',{});}catch{}finally{reset();}};for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>{if(token)touch();});
window.addEventListener('pagehide',()=>reset());window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
async function loadIndex(){notice('Loading authorized customer index…');customers=await pages('customers',{include_inactive:true});$('indexstatus').textContent=customers.length+' accounting customer records · not student count';renderSearch();notice('Customer index retrieved. Select a customer.');}
$('refresh').onclick=()=>action(async()=>{clear($('detail'));await loadIndex();});$('search').oninput=renderSearch;$('inactive').onchange=renderSearch;
function renderSearch(){clear($('results'));const q=$('search').value.trim().toLowerCase();if(!q){$('results').append(el('p','Enter a name or QBO customer ID.'));return;}for(const c of customers.filter(c=>($('inactive').checked||c.active!==false)&&[c.id,c.display_name].some(x=>String(x??'').toLowerCase().includes(q))).slice(0,50)){const b=el('button',v(c.display_name)+' · #'+c.id+(c.active===false?' · inactive':''),'result');b.onclick=()=>action(()=>loadFamily(c.id));$('results').append(b);}}
function table(head,rows){const t=el('table'),tr=el('tr');head.forEach(x=>tr.append(el('th',x)));t.append(tr);for(const row of rows){const tr=el('tr');row.forEach(x=>tr.append(el('td',v(x))));t.append(tr);}return t;}
function metric(label,value,cls=''){const n=el('div',undefined,'metric '+cls);n.append(el('span',label),el('b',value));return n;}
function detail(title,body){const n=el('details');n.append(el('summary',title),body);return n;}
function fieldRows(fields){return (fields||[]).map(x=>[x.name,x.value,x.definition_id]);}
function lineRows(lines){return (lines||[]).flatMap(x=>[[x.detail_type,x.item_name,x.description,x.quantity,x.unit_price,x.amount],...lineRows(x.group_lines)]);}
async function loadFamily(id){
  const g=epoch;clear($('detail'));notice('Retrieving accounting family, invoices and recurring schedules…');
  const group=hierarchy(customers,id),ids=new Set(group.map(c=>c.id));
  const results=[];for(const c of group){
    const invoices=await pages('invoices',{customer_id:c.id,include_lines:true});
    const payments=await pages('payments',{customer_id:c.id});
    const credits=await pages('credit_memos',{customer_id:c.id});
    const r=await read({record_type:'recurring_transactions',customer_id:c.id});
    if(r.inventory_complete!==true)throw Error('Incomplete recurring schedule inventory');
    results.push({c,invoices,payments,credits,templates:r.recurring_transactions});
  }
  if(g!==epoch)return;
  const all=results.flatMap(x=>x.invoices),today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const d=Object.fromEntries(today.map(x=>[x.type,x.value])),sum=summarize(all,ids,d.year+'-'+d.month+'-'+d.day);
  const root=$('detail');root.append(el('h2',v(group[0].display_name)),el('p','QBO accounting hierarchy only — student/family identities and current enrollment not yet verified against K-SIS. Retrieved '+new Date().toLocaleString('en-US',{timeZone:'America/New_York'})));
  const cards=el('div',undefined,'cards');cards.append(metric('Outstanding',money(sum.outstanding)),metric(sum.unknownDue?'Known overdue (partial)':'Overdue',money(sum.overdue),'warn'),metric('Unique invoices',sum.count,'neutral'));root.append(cards);
  root.append(el('p','Invoice balances summed once; customer aggregate balances excluded. Unapplied credits/payments are shown separately; no automatic netting.'));
  for(const {c,invoices,payments,credits,templates} of results){
    root.append(el('h3',v(c.display_name)+' · Customer #'+c.id),el('p','Parent: '+v(c.parent_id)+' · Active: '+v(c.active)+' · Bill with parent: '+v(c.bill_with_parent)));
    root.append(el('h3','Outstanding invoices'));
    for(const i of invoices.filter(i=>i.balance>0).sort(newestFirst)){const b=el('div');b.append(table(['Invoice date','Due date','Total','Outstanding'],[[i.invoice_date,i.due_date,i.total_amount,i.balance]]),table(['Student field','Source value','Definition'],fieldRows(i.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(i.lines)),el('p','Student charge attribution requires verified Kumon identity; shared invoice outstanding not allocated by student.'));root.append(detail('Invoice '+v(i.invoice_number)+' · '+money(cents(i.balance)),b));}
    for(const t of templates){const b=el('div');b.append(table(['Template ID','Reference','Type','Active','Amount','Next invoice'],[[t.id,t.recurring_reference,t.recurring_type,t.active,t.total_amount,t.next_date]]),table(['Start','End','Interval','Every','Day','Days before','Max occurrences'],[[t.start_date,t.end_date,t.interval_type,t.num_interval,t.day_of_month,t.days_before,t.max_occurrences]]),table(['Student field','Source value','Definition'],fieldRows(t.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(t.lines)));root.append(detail('Recurring · '+v(t.template_name),b));}
    const history=el('div');
    for(const i of invoices.filter(i=>i.balance===0).sort(newestFirst)){const b=el('div');b.append(table(['Invoice date','Due date','Total','Outstanding'],[[i.invoice_date,i.due_date,i.total_amount,i.balance]]),table(['Student field','Source value','Definition'],fieldRows(i.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(i.lines)),el('p','Student charge attribution requires verified Kumon identity; shared invoice outstanding not allocated by student.'));history.append(detail('Invoice '+v(i.invoice_number)+' · '+money(cents(i.balance)),b));}
    root.append(detail('Paid / zero-balance invoice history ('+invoices.filter(i=>i.balance===0).length+')',history));
    root.append(detail('Payments ('+payments.length+')',table(['Date','Amount','Unapplied','Linked invoice IDs'],[...payments].sort(newestFirst).map(p=>[p.payment_date,p.total_amount,p.unapplied_amount,(p.linked_invoices||[]).map(x=>x.invoice_id).join(', ')]))),detail('Credit memos ('+credits.length+')',table(['Date','Amount','Remaining credit'],[...credits].sort(newestFirst).map(c=>[c.credit_date,c.total_amount,c.remaining_credit]))));
    for(const issue of exceptions(c,invoices,templates))root.append(el('div',issue,'flag'));
  }
  root.append(el('h3','Reconciliation review'),el('p','K-SIS roster, effective-dated tuition policy, deposits, financial closeout and Accounting To-Do persistence require verified mappings and separately authorized data services. No accounting correction can be executed here.'));
  notice('Live accounting evidence retrieved. Review exceptions before using student attribution.');
}

$('reviewdraft').onclick=()=>action(async g=>{
 clear($('draftreview'));
 if(!token||$('app').hidden||!$('filtersconfirmed').checked)throw Error('Confirm source filters before preview');
 const f=$('draftfile').files[0];if(!f||f.size>5*1024*1024)throw Error('Select a draft JSON under 5 MB');
 const d=JSON.parse(await f.text());if(g!==epoch)return;
 const r=reviewDraft(d);
 $('draftreview').append(el('h3','UNVERIFIED OCR DRAFT — '+d.month),el('p','Rows '+r.rows+' / '+r.expected+' · candidate unique IDs '+r.candidateIds+' · flagged '+r.flagged+' · '+(r.countMatches?'Count matches only':'COUNT MISMATCH: stop review')),el('p','Every row requires source verification. No approval, persistence, automatic linking or status change.'),table(['Source','Row','Kumon ID','Student','Subject','ST1','ST2','Enroll date','ST2 end','Flags'],d.rows.map(x=>[x.source_file+'/'+x.source_page,x.row,x.kumon_id,x.last_name+', '+x.first_name,x.subject,x.st1,x.st2,x.enroll_date,x.st2_end_month,x.flags.join('; ')])));
 $('draftfile').value='';notice('Local draft preview only. No roster records changed.');
});
