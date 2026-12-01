import {classifyOpen} from './inventory.mjs';
import {hierarchy,summarize,exceptions,cents} from './model.mjs';
const $=id=>document.getElementById(id), base='https://gscdlyzyphgldnsdwouc.supabase.co';
const origin='https://kumonmiamishores.github.io';
let anon='', token='', factor='', challenge='', customers=[], epoch=0, busy=false, idle=null;
for(const b of document.querySelectorAll('button:disabled'))b.dataset.gated='true';
const notice=t=>$('notice').textContent=t;
const clear=(el)=>el.replaceChildren();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const v=x=>x==null?'Not reported':String(x);
function reset(msg='Signed out.'){epoch++;token=anon=factor=challenge='';customers=[];busy=false;for(const id of ['currentValue','pastValue','totalValue'])$(id).textContent='Not loaded';clearTimeout(idle);$('login').hidden=false;$('loginform').hidden=false;$('mfaform').hidden=true;$('app').hidden=true;$('logout').hidden=true;for(const id of ['anon','email','password','otp','search'])$(id).value='';clear($('results'));clear($('detail'));notice(msg);}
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
async function action(fn){if(busy)return;busy=true;const g=epoch;document.querySelectorAll('button').forEach(x=>x.disabled=true);try{await fn(g);}catch(e){if(g===epoch){for(const id of ['currentValue','pastValue','totalValue'])if($(id).textContent==='Loading…')$(id).textContent='Unavailable';notice(e.message||'Unable to complete request.');}}finally{if(g===epoch){busy=false;document.querySelectorAll('button:not([data-gated])').forEach(x=>x.disabled=false);}}}
$('loginform').addEventListener('submit',e=>{e.preventDefault();action(async()=>{if(location.origin!==origin)throw Error('Live access requires the approved Miami Shores origin.');anon=$('anon').value.trim();const password=$('password').value;const email=$('email').value.trim();$('password').value='';$('anon').value='';const s=await request('/auth/v1/token?grant_type=password',{email,password},false);token=s.access_token;const u=await request('/auth/v1/user');const f=(u.factors||[]).filter(f=>f.factor_type==='totp'&&f.status==='verified');if(f.length!==1)throw Error('Verified MFA factor required');factor=f[0].id;challenge=(await request('/auth/v1/factors/'+factor+'/challenge',{})).id;$('loginform').hidden=true;$('mfaform').hidden=false;notice('Enter current authenticator code.');touch();});});
$('mfaform').addEventListener('submit',e=>{e.preventDefault();action(async()=>{const code=$('otp').value;$('otp').value='';const m=await request('/auth/v1/factors/'+factor+'/verify',{challenge_id:challenge,code});token=m.access_token;factor=challenge='';if(!token)throw Error('MFA verification failed');await loadIndex();$('login').hidden=true;$('app').hidden=false;$('logout').hidden=false;touch();});});
$('logout').onclick=async()=>{try{if(token)await request('/auth/v1/logout?scope=local',{});}catch{}finally{reset();}};for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>{if(token)touch();});
window.addEventListener('pagehide',()=>reset());window.addEventListener('pageshow',e=>{if(e.persisted)reset();});
async function loadIndex(){notice('Loading authorized customer index…');customers=await pages('customers',{include_inactive:true});$('indexstatus').textContent=customers.length+' accounting customer records · not student count';if(studentContext)$('search').value=studentContext.verifiedId||studentContext.name;renderSearch();notice('Customer index retrieved. Select a customer, or load invoice inventory.');}
$('refresh').onclick=()=>action(async()=>{clear($('detail'));await loadIndex();});$('search').oninput=renderSearch;$('inactive').onchange=renderSearch;
function renderSearch(){clear($('results'));const q=$('search').value.trim().toLowerCase();if(!q){$('results').append(el('p','Enter a name or QBO customer ID.'));return;}for(const c of customers.filter(c=>($('inactive').checked||c.active!==false)&&(String(c.id)===q||q.split(/[\s,]+/).filter(Boolean).every(t=>[c.display_name,c.company_name,...(c.student_fields||[]).map(f=>f.value)].some(x=>String(x??'').toLowerCase().includes(t))))).slice(0,50)){const b=el('button',v(c.display_name)+' · #'+c.id+(c.active===false?' · inactive':''),'result');b.onclick=()=>action(()=>loadFamily(c.id));$('results').append(b);}}
function table(head,rows){const t=el('table'),tr=el('tr');head.forEach(x=>tr.append(el('th',x)));t.append(tr);for(const row of rows){const tr=el('tr');row.forEach(x=>tr.append(el('td',v(x))));t.append(tr);}return t;}
function metric(label,value,cls=''){const n=el('div',undefined,'metric '+cls);n.append(el('span',label),el('b',value));return n;}
function detail(title,body){const n=el('details');n.append(el('summary',title),body);return n;}
function fieldRows(fields){return (fields||[]).map(x=>[x.name,x.value,x.definition_id]);}
function lineRows(lines){return (lines||[]).flatMap(x=>[[x.detail_type,x.item_name,x.description,x.quantity,x.unit_price,x.amount],...lineRows(x.group_lines)]);}

function richTable(headers,rows){const t=el('table'),thead=el('thead'),h=el('tr');headers.forEach(x=>h.append(el('th',x)));thead.append(h);t.append(thead);const b=el('tbody');for(const row of rows){const tr=el('tr');for(const x of row){const td=el('td');if(x instanceof Node)td.append(x);else td.textContent=v(x);tr.append(td);}b.append(tr);}t.append(b);return t;}
function invoiceStatus(i){if(cents(i.balance)===0)return 'Paid / zero open';if(!/^\d{4}-\d{2}-\d{2}$/.test(i.due_date||''))return 'Due date unavailable';return i.due_date<todayMiami()?'Past due':'Current';}
function invoiceEvidence(i){const b=el('div');b.append(table(['Customer','Invoice date','Due date','Total','Outstanding'],[[sourceCustomer(i.customer_id),i.invoice_date,i.due_date,i.total_amount,i.balance]]),table(['Student field','Source value','Definition'],fieldRows(i.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(i.lines)),el('p','Source student fields are not verified Kumon identity. No allocation of shared balances.'));return detail('Invoice '+v(i.invoice_number||i.id),b);}
function invoiceRegister(invoices,{familyButton=false,filter=true}={}){
 const outer=el('div',undefined,'register-panel'),tools=el('div',undefined,'register-tools'),q=el('input'),select=el('select'),results=el('div',undefined,'register-scroll');
 q.type='search';q.placeholder='Search invoice, student field or customer';q.setAttribute('aria-label','Search invoices');
 for(const value of ['Outstanding','All invoices','Paid'])select.append(el('option',value));select.setAttribute('aria-label','Invoice filter');
 if(!filter){select.value='All invoices';select.hidden=true;}
 const draw=()=>{const needle=q.value.trim().toLowerCase();const list=invoices.filter(i=>(select.value==='All invoices'||(select.value==='Paid'?cents(i.balance)===0:cents(i.balance)>0))&&[i.invoice_number,sourceCustomer(i.customer_id),...(i.student_fields||[]).map(f=>f.value)].join(' ').toLowerCase().includes(needle));clear(results);
 results.append(richTable(['Invoice','Student(s) / source','Date / due','Original','Open','Pending','Eligible','Status',...(familyButton?['Action']:[])],list.map(i=>{const entry=[invoiceEvidence(i),(i.student_fields||[]).map(x=>x.value).filter(Boolean).join(' / ')||'Unverified',v(i.invoice_date)+' / '+v(i.due_date),money(cents(i.total_amount)),money(cents(i.balance)),'Not reconciled','Not established',invoiceStatus(i)];if(familyButton){const b=el('button','Review family');b.onclick=()=>action(()=>loadFamily(i.customer_id));entry.push(b);}return entry;})));
 if(!list.length)results.append(el('p','No invoices match these filters.'));
 };q.oninput=select.onchange=draw;tools.append(q,select);outer.append(tools,results);draw();return outer;
}
function recurringRegister(templates,{family=false}={}){
 const outer=el('div',undefined,'register-panel'),tools=el('div',undefined,'register-tools'),q=el('input'),from=el('input'),to=el('input'),type=el('select'),status=el('select'),results=el('div',undefined,'register-scroll');
 q.type='search';q.placeholder='Search template, student or customer';from.type=to.type='date';from.setAttribute('aria-label','Next date from');to.setAttribute('aria-label','Next date through');
 for(const v of ['All',...new Set(templates.map(x=>x.recurring_type).filter(Boolean))])type.append(el('option',v));for(const v of ['All','Active','Inactive','Unknown'])status.append(el('option',v));
 type.setAttribute('aria-label','Recurring type');status.setAttribute('aria-label','Recurring status');
 const draw=()=>{const needle=q.value.trim().toLowerCase();let list=templates.filter(t=>(type.value==='All'||type.value===t.recurring_type)&&(status.value==='All'||status.value===(t.active===true?'Active':t.active===false?'Inactive':'Unknown'))&&(!from.value||t.next_date&&t.next_date>=from.value)&&(!to.value||t.next_date&&t.next_date<=to.value)&&[t.template_name,sourceCustomer(t.customer_id),...(t.student_fields||[]).map(x=>x.value)].join(' ').toLowerCase().includes(needle));clear(results);
 results.append(richTable(['Template','Customer / student source','Type','Next','Amount','Status','Action'],list.map(t=>{const b=el('div');b.append(table(['Reference','Start','End','Interval','Every','Day'],[[t.recurring_reference,t.start_date,t.end_date,t.interval_type,t.num_interval,t.day_of_month]]),table(['Student field','Source value','Definition'],fieldRows(t.student_fields)),table(['Type','Product','Description','Qty','Rate','Amount'],lineRows(t.lines)));return [v(t.template_name||t.id),sourceCustomer(t.customer_id)+' · '+(t.student_fields||[]).map(x=>x.value).join(' / '),t.recurring_type,t.next_date,t.total_amount==null?'Not reported':money(cents(t.total_amount)),t.active===true?'Active':t.active===false?'Inactive':'Unknown',detail('View source',b)];})));
 if(!list.length)results.append(el('p','No templates match these filters.'));
 };for(const x of [q,from,to,type,status])x.oninput=draw;tools.append(q,from,to,type,status);outer.append(tools,results);draw();return outer;
}

async function loadFamily(id){
  const g=epoch;clear($('detail'));notice('Retrieving accounting family, invoices and recurring schedules…');
  const group=hierarchy(customers,id),ids=new Set(group.map(c=>c.id));
  const results=[];for(const c of group){
    const invoices=await pages('invoices',{customer_id:c.id,include_lines:true});
    const payments=await pages('payments',{customer_id:c.id});
    const credits=await pages('credit_memos',{customer_id:c.id});
    let templates=null;try{const r=await read({record_type:'recurring_transactions',customer_id:c.id});if(r.inventory_complete===true)templates=r.recurring_transactions;}catch(e){if(g!==epoch)throw e;}
    results.push({c,invoices,payments,credits,templates});
  }
  if(g!==epoch)return;
  const all=results.flatMap(x=>x.invoices),today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const d=Object.fromEntries(today.map(x=>[x.type,x.value])),sum=summarize(all,ids,d.year+'-'+d.month+'-'+d.day);
  const root=$('detail');root.append(el('h2',v(group[0].display_name)),el('p','QBO accounting hierarchy only — student/family identities and current enrollment not yet verified against K-SIS. Retrieved '+new Date().toLocaleString('en-US',{timeZone:'America/New_York'})));
  const cards=el('div',undefined,'cards');cards.append(metric('Outstanding',money(sum.outstanding)),metric(sum.unknownDue?'Known overdue (partial)':'Overdue',money(sum.overdue),'warn'),metric('Unique invoices',sum.count,'neutral'));root.append(cards);
  root.append(el('p','Invoice balances summed once; customer aggregate balances excluded. Unapplied credits/payments are shown separately; no automatic netting.'));
  for(const {c,invoices,payments,credits,templates} of results){
    root.append(el('h3',v(c.display_name)+' · Customer #'+c.id),el('p','Parent: '+v(c.parent_id)+' · Active: '+v(c.active)+' · Bill with parent: '+v(c.bill_with_parent)));
    root.append(el('h3','Invoices'),invoiceRegister(invoices));
    root.append(el('h3','Recurring Transactions'));
    if(templates===null)root.append(el('p','Recurring schedules unavailable — not a zero balance or absence of billing.'));
    else root.append(recurringRegister(templates,{family:true}));
    root.append(detail('Payments ('+payments.length+')',table(['Date','Amount','Unapplied','Linked invoice IDs'],payments.map(p=>[p.payment_date,p.total_amount,p.unapplied_amount,(p.linked_invoices||[]).map(x=>x.invoice_id).join(', ')]))),detail('Credit memos ('+credits.length+')',table(['Date','Amount','Remaining credit'],credits.map(c=>[c.credit_date,c.total_amount,c.remaining_credit]))));
    for(const issue of exceptions(c,invoices,templates||[]))root.append(el('div',issue,'flag'));
  }
  root.append(el('h3','Reconciliation review'),el('p','K-SIS roster, effective-dated tuition policy, deposits, financial closeout and Accounting To-Do persistence require verified mappings and separately authorized data services. No accounting correction can be executed here.'));
  notice('Live accounting evidence retrieved. Review exceptions before using student attribution.');
}

function todayMiami(){const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day;}
function sourceCustomer(id){return customers.find(c=>c.id===id)?.display_name||('QBO customer #'+id);}
async function openInventory(mode){
 const g=epoch;clear($('detail'));for(const id of ['currentValue','pastValue','totalValue'])$(id).textContent='Loading…';notice('Retrieving complete open invoice inventory…');
 const invoices=await pages('invoices',{open_only:true,include_lines:true});
 if(g!==epoch)return;
 const v=classifyOpen(invoices,todayMiami(),cents);$('currentValue').textContent=money(v.current);$('pastValue').textContent=money(v.past);$('totalValue').textContent=money(v.current+v.past+v.unknown);
 const list=mode==='all'?[...v.groups.current,...v.groups.past,...v.groups.unknown]:v.groups[mode],root=$('detail');
 root.append(el('h2',mode==='all'?'Outstanding Tuition':mode==='past'?'Past Due Invoices':'Current Invoices'),el('p','QBO source balances; no automatic student attribution. Retrieved '+new Date().toLocaleString('en-US',{timeZone:'America/New_York'})),el('p','Unclassified due dates: '+v.groups.unknown.length+' · '+money(v.unknown)+' (included in outstanding totals, not current or past due).'));
 root.append(invoiceRegister(list,{familyButton:true,filter:false}));
 notice('Complete open invoice inventory retrieved: '+invoices.length+' records.');
}
async function centerRecurring(){
 const g=epoch;clear($('detail'));notice('Retrieving center-wide recurring invoice inventory…');const r=await read({record_type:'recurring_transactions',inventory_scope:'center'});
 if(g!==epoch)return;if(r.inventory_complete!==true||r.customer_id!==null)throw Error('Complete center recurring inventory is not enabled or verified.');
 const seen=new Set(),root=$('detail');root.append(el('h2','Recurring Transactions'),el('p','QBO invoice schedules, not verified student enrollments.'));
 for(const t of r.recurring_transactions){if(typeof t.id!=='string'||seen.has(t.id))throw Error('Duplicate recurring template');seen.add(t.id);}
 root.append(recurringRegister(r.recurring_transactions));
 notice('Recurring inventory retrieved: '+seen.size+' invoice schedules.');
}
$('currentInvoices').onclick=()=>action(()=>openInventory('current'));$('pastInvoices').onclick=()=>action(()=>openInventory('past'));$('outstanding').onclick=$('totalInvoices').onclick=()=>action(()=>openInventory('all'));$('recurringInventory').onclick=()=>action(centerRecurring);$('studentRecords').onclick=()=>{if(window.parent!==window&&location.origin===origin){window.parent.postMessage({type:'attendance-open-student-directory'},origin);return;}$('search').focus();notice('Search the source customer index; matches are candidates, not confirmed student links.');};
let studentContext=null;
window.addEventListener('message',e=>{if(e.origin!==origin||e.source!==window.parent||e.data?.type!=='attendance-student-context')return;const c=e.data;if(typeof c.name!=='string'||c.name.length>300)return;studentContext={name:c.name,verifiedId:typeof c.verifiedId==='string'&&/^\d{1,30}$/.test(c.verifiedId)?c.verifiedId:null};if(!$('app').hidden){clear($('detail'));$('search').value=studentContext.verifiedId||studentContext.name;renderSearch();notice(studentContext.verifiedId?'Verified billing link supplied; confirm the displayed customer.':'Potential matches only; compare source fields and physical folder.');}});
