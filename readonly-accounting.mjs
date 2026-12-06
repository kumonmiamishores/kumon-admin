import {parseDepositLedger} from './deposit-ledger.mjs';
import {hierarchy,summarize,exceptions,cents,reconcile} from './readonly-accounting-model.mjs';
const $=id=>document.getElementById(id), base='https://gscdlyzyphgldnsdwouc.supabase.co';
const origin='https://kumonmiamishores.github.io';
let anon='', token='', factor='', challenge='', customers=[], epoch=0, busy=false, idle=null, contextQuery='', contextRecorded=false;
window.addEventListener('message',e=>{if(e.origin!==origin||e.source!==window.parent||e.data?.type!=='kumon-account-review-context'||typeof e.data.query!=='string'||e.data.query.length>120)return;contextQuery=e.data.query;contextRecorded=e.data.recorded===true;if(!$('app').hidden){$('search').value=contextQuery;renderSearch();}});
const notice=t=>$('notice').textContent=t;
const clear=(el)=>el.replaceChildren();
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
const money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
const v=x=>x==null?'Not reported':String(x);
function reset(msg='Signed out.'){epoch++;token=anon=factor=challenge='';customers=[];busy=false;clearTimeout(idle);$('login').hidden=false;$('loginform').hidden=false;$('mfaform').hidden=true;$('app').hidden=true;$('logout').hidden=true;for(const id of ['anon','email','password','otp','search'])$(id).value='';clear($('results'));clear($('detail'));notice(msg);}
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
async function loadIndex(){notice('Loading authorized customer index…');customers=await pages('customers',{include_inactive:true});$('indexstatus').textContent=customers.length+' accounting customer records · not student count';if(contextQuery)$('search').value=contextQuery;if(location.hash==='#security-deposits')$('inactive').checked=true;renderSearch();notice(contextQuery?(contextRecorded?'Current recorded customer reference; review actual QBO information.':'Student surname search prefilled; verify actual payer before selecting.'):'Customer index retrieved. Select a customer.');if(location.hash==='#security-deposits')mountDepositLedger();else if(location.hash==='#recurring-audit')await loadB12Audit();else if(location.hash.startsWith('#outstanding')||location.hash==='#recurring')await loadCenterReport();else if(contextRecorded&&customers.some(c=>c.id===contextQuery))await loadFamily(contextQuery);}
$('refresh').onclick=()=>action(async()=>{clear($('detail'));await loadIndex();});$('search').oninput=renderSearch;$('inactive').onchange=renderSearch;
function renderSearch(){clear($('results'));const q=$('search').value.trim().toLowerCase();if(!q){$('results').append(el('p','Enter a name or QBO customer ID.'));return;}for(const c of customers.filter(c=>($('inactive').checked||c.active!==false)&&[c.id,c.display_name].some(x=>String(x??'').toLowerCase().includes(q))).slice(0,50)){const b=el('button',v(c.display_name)+' · #'+c.id+(c.active===false?' · inactive':''),'result');b.onclick=()=>action(()=>loadFamily(c.id));$('results').append(b);}}
function table(head,rows){const t=el('table'),tr=el('tr');head.forEach(x=>tr.append(el('th',x)));t.append(tr);for(const row of rows){const tr=el('tr');row.forEach(x=>tr.append(el('td',v(x))));t.append(tr);}return t;}
function metric(label,value,cls=''){const n=el('div',undefined,'metric '+cls);n.append(el('span',label),el('b',value));return n;}
function detail(title,body){const n=el('details');n.append(el('summary',title),body);return n;}
function fieldRows(fields){return (fields||[]).map(x=>[x.name,x.value,x.definition_id]);}
function lineRows(lines){return (lines||[]).flatMap(x=>[[x.detail_type,x.item_name,x.description,x.quantity,x.unit_price,x.amount],...lineRows(x.group_lines)]);}
function mountDepositLedger(){
 const root=$('detail'),mount=el('section'),input=el('input'),status=el('p'),out=el('div');mount.dataset.depositLedger='true';input.type='file';input.accept='.csv,text/csv';mount.append(el('h2','Security deposit liability reconciliation'),el('p','Select the authorized All Dates Customer Security Deposits transaction report. The file is processed in this authenticated browser only; neither the report nor family balances are uploaded. A historical snapshot is not a current or verified held balance.'),input,status,out);root.append(mount);
 input.onchange=async()=>{clear(out);const f=input.files?.[0];if(!f)return;const g=epoch;try{if(f.size>20*1024*1024)throw Error('Report exceeds 20 MB');const ledger=parseDepositLedger(await f.text());if(g!==epoch||!mount.isConnected)return;
 status.textContent='Report totals reconciled: '+ledger.count+' lines, '+ledger.groups.length+' report groups · '+money(ledger.total)+' recorded liability. Confirm the report effective date before any decision.';
 const cards=el('div',undefined,'cards');cards.append(metric('Positive groups',ledger.positive+' · '+money(ledger.positiveTotal)),metric('Negative groups',ledger.negative+' · '+money(ledger.negativeTotal),'warn'),metric('Deleted positive groups',ledger.deletedPositive+' · '+money(ledger.deletedTotal),'warn'),metric('Zero groups',ledger.zero));out.append(cards);
 const filter=el('select'),q=el('input'),list=el('div');for(const n of ['Exceptions (negative or deleted positive)','All nonzero','Positive','Negative','Deleted positive','All groups'])filter.append(el('option',n));q.placeholder='Find report customer';out.append(filter,q,list);
 const render=()=>{clear(list);const query=q.value.trim().toLowerCase(),mode=filter.value;const groups=ledger.groups.filter(x=>x.name.toLowerCase().includes(query)&&(mode==='All groups'||mode==='All nonzero'&&x.balance!==0||mode==='Positive'&&x.balance>0||mode==='Negative'&&x.balance<0||mode==='Deleted positive'&&x.deleted&&x.balance>0||mode.startsWith('Exceptions')&&(x.balance<0||x.deleted&&x.balance>0)));list.append(el('p',groups.length+' groups · amounts are report balances, not confirmed deposits.'));for(const x of groups){const body=el('div');body.append(el('p',x.unassigned?'No customer assigned; accounting review required.':x.deleted?'Deleted report customer; verify legacy identity and disposition.':'Historical report customer; verify current billing identity.'),table(['Date','Type','Reference','Description','Amount','Student fields'],x.lines.map(l=>[l.date,l.type,l.number,l.description,money(l.amount),l.students.join('; ')])));
 const name=x.name.replace(/\\s*\\(deleted\\)$/,'').trim().toLowerCase(),matches=x.unassigned?[]:customers.filter(c=>String(c.display_name||'').trim().toLowerCase()===name);if(matches.length===1&&!x.deleted&&matches[0].active!==false){const btn=el('button','Review current QBO invoices');btn.onclick=()=>action(()=>loadFamily(matches[0].id));body.append(btn,el('p','Exact customer name candidate only; verify ID and relationship.'));}else body.append(el('p','No unique active report-name candidate; use customer search and independent evidence.'));
 list.append(detail(x.name+' · '+money(x.balance)+(x.unassigned?' · Unassigned':x.deleted?' · Deleted':''),body));}};filter.onchange=q.oninput=render;render();
 }catch(e){if(g===epoch&&mount.isConnected)status.textContent='Report rejected: '+e.message;}};
}
function depositLineRows(lines){
 const found=[];for(const l of Array.isArray(lines)?lines:[]){if(/security\s*deposit|deposit\s*(application|refund|credit)/i.test([l.item_name,l.description].join(' ')))found.push(l);found.push(...depositLineRows(l.group_lines));}return found;
}
function correctionDraft(i,c){
 const b=el('div'),field=el('select'),original=el('input'),proposed=el('input'),reason=el('textarea'),status=el('p');
 for(const f of ['Student field','Line item / description','Invoice date','Due date','Invoice total','Deposit application','Other'])field.append(el('option',f));
 const fill=()=>{original.value=({'Invoice date':i.invoice_date,'Due date':i.due_date,'Invoice total':i.total_amount,'Student field':(i.student_fields||[]).map(x=>x.value).join('; ')})[field.value]??'';};field.onchange=fill;fill();
 for(const [label,input] of [['Field to review',field],['Original value from evidence',original],['Proposed value',proposed],['Reason for correction',reason]]){const l=el('label',label);l.append(input);b.append(l);}
 const send=el('button','Prepare internal review task');send.onclick=()=>{const summary='Invoice '+v(i.invoice_number)+' | Field: '+field.value+' | Original: '+original.value.trim()+' | Proposed: '+proposed.value.trim()+' | Reason: '+reason.value.trim();if(!original.value.trim()||!proposed.value.trim()||!reason.value.trim()||summary.length>1500){status.textContent='Enter original, proposed and reason (maximum 1500 characters combined).';return;}if(window.parent===window||location.origin!=='https://kumonmiamishores.github.io'){status.textContent='Open this reader from the integrated audit to prepare a review task.';return;}window.parent.postMessage({type:'ekms-invoice-correction-draft',invoice_id:String(i.id),customer_id:String(c.id),summary},location.origin);status.textContent='Review the task dialog in eKMS. No invoice changes have been made.';};b.append(el('p','Internal request only. Original invoice remains unchanged.'),send,status);return detail('Propose invoice correction',b);
}
async function loadFamily(id){
  const g=epoch;const ledgerMount=location.hash==='#security-deposits'?$('detail').querySelector('[data-deposit-ledger]'):null;clear($('detail'));if(ledgerMount)$('detail').append(ledgerMount);notice('Retrieving accounting family, invoices and recurring schedules…');
  const group=hierarchy(customers,id),ids=new Set(group.map(c=>c.id));
  const results=[];for(const c of group){
    const opts={customer_id:c.id},errors=[];
    const fetchType=async(label,f)=>{try{return await f()}catch(e){if(g!==epoch)throw e;errors.push(label+' unavailable: '+e.message);return null}};
    const [invoices,payments,credits,templates]=await Promise.all([
      fetchType('Invoices',()=>pages('invoices',{...opts,include_lines:true})),
      fetchType('Payments',()=>pages('payments',opts)),
      fetchType('Credits',()=>pages('credit_memos',opts)),
      fetchType('Recurring transactions',async()=>{const r=await read({record_type:'recurring_transactions',...opts});if(r.inventory_complete!==true)errors.push('Recurring inventory incomplete');return r.recurring_transactions;})
    ]);
    results.push({c,invoices:invoices||[],payments:payments||[],credits:credits||[],templates:templates||[],errors,invoiceComplete:invoices!==null,paymentComplete:payments!==null,creditComplete:credits!==null});
  }
  if(g!==epoch)return;
  const all=results.flatMap(x=>x.invoices),today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const d=Object.fromEntries(today.map(x=>[x.type,x.value])),sum=summarize(all,ids,d.year+'-'+d.month+'-'+d.day);
  const root=$('detail');root.append(el('h2',v(group[0].display_name)),el('p','Currently recorded QBO accounting hierarchy. Retrieved '+new Date().toLocaleString('en-US',{timeZone:'America/New_York'})));
  const complete=results.every(x=>x.invoiceComplete);const cards=el('div',undefined,'cards');cards.append(metric('Outstanding',complete?money(sum.outstanding):'Unavailable'),metric(sum.unknownDue?'Known overdue (partial)':'Overdue',complete?money(sum.overdue):'Unavailable','warn'),metric('Retrieved unique invoices',sum.count,'neutral'));root.append(cards);
  root.append(el('p','Invoice balances summed once; customer aggregate balances excluded. Unapplied credits/payments are shown separately; no automatic netting.'));
  const depositMode=location.hash==='#security-deposits';if(depositMode)root.append(el('p','Deposit-related descriptions are evidence candidates only. Verify the liability register and actual payments/refunds separately.'));const filter=el('select');for(const name of ['Past due','Current','Outstanding','Paid','All invoices','Deposit-related invoices']){const o=el('option',name);filter.append(o);}if(depositMode)filter.value='Deposit-related invoices';const invoiceDate=d.year+'-'+d.month+'-'+d.day;const panels=[];const filterLabel=el('label','Invoice display (family totals above remain unfiltered)');filterLabel.append(filter);root.append(filterLabel);
  for(const {c,invoices,payments,credits,templates,errors} of results){
    root.append(el('h3',v(c.display_name)+' · Customer #'+c.id),el('p','Parent: '+v(c.parent_id)+' · Active: '+v(c.active)+' · Bill with parent: '+v(c.bill_with_parent)));for(const error of errors)root.append(el('p',error,'flag'));
    for(const i of invoices){const b=el('div');b.append(table(['Invoice date','Due date','Total','Outstanding'],[[i.invoice_date,i.due_date,i.total_amount,i.balance]]),table(['Student field','Source value','Definition'],fieldRows(i.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(i.lines)),el('p','Student charge attribution requires verified Kumon identity; shared invoice outstanding not allocated by student.'));if(depositMode||location.hash==='#recurring-audit'||location.hash==='#reconciliation')b.append(correctionDraft(i,c));const panel=detail('Invoice '+v(i.invoice_number)+' · '+money(cents(i.balance))+(depositMode&&depositLineRows(i.lines).length?' · Deposit evidence':''),b);panels.push({panel,i});root.append(panel);}
    for(const t of templates){const b=el('div');b.append(table(['Template ID','Reference','Type','Active','Amount','Next invoice'],[[t.id,t.recurring_reference,t.recurring_type,t.active,t.total_amount,t.next_date]]),table(['Start','End','Interval','Every','Day','Days before','Max occurrences'],[[t.start_date,t.end_date,t.interval_type,t.num_interval,t.day_of_month,t.days_before,t.max_occurrences]]),table(['Student field','Source value','Definition'],fieldRows(t.student_fields)),table(['Line type','Product','Description','Qty','Rate','Amount'],lineRows(t.lines)));root.append(detail('Recurring · '+v(t.template_name)+(depositMode&&depositLineRows(t.lines).length?' · Possible recurring deposit application':''),b));}
    root.append(detail('Payments ('+payments.length+')',table(['Date','Amount','Unapplied','Linked invoice IDs'],payments.map(p=>[p.payment_date,p.total_amount,p.unapplied_amount,(p.linked_invoices||[]).map(x=>x.invoice_id).join(', ')]))),detail('Credit memos ('+credits.length+')',table(['Date','Amount','Remaining credit'],credits.map(c=>[c.credit_date,c.total_amount,c.remaining_credit]))));
    for(const issue of (errors.length?[]:exceptions(c,invoices,templates)))root.append(el('div',issue,'flag'));
  }
  function applyFilter(){for(const {panel,i} of panels){const b=cents(i.balance),due=i.due_date,valid=/^\d{4}-\d{2}-\d{2}$/.test(due||'');panel.hidden=!(filter.value==='All invoices'||filter.value==='Deposit-related invoices'&&depositLineRows(i.lines).length>0||filter.value==='Paid'&&b===0||filter.value==='Outstanding'&&b>0||filter.value==='Past due'&&b>0&&valid&&due<invoiceDate||filter.value==='Current'&&b>0&&valid&&due>=invoiceDate);}}filter.onchange=applyFilter;applyFilter();
  if(!results.every(x=>x.invoiceComplete&&x.paymentComplete&&x.creditComplete)){root.append(el('p','Allocation reconciliation unavailable: one or more required data sets could not be retrieved.'));notice('Partial data retrieved. Review unavailable sections.');return;}
  const review=reconcile(all,results.flatMap(x=>x.payments),results.flatMap(x=>x.credits),ids);
  const section=el('section');section.id='reconciliation';section.append(el('h3','QBO payment allocation reconciliation'),el('p','Compares invoice balance reduction with identifiable payment allocations. Differences can reflect credits, adjustments, returns or missing links. A match is not proof of bank settlement.'));
  section.append(table(['Invoice','Customer ID','Balance reduction','Known linked payments','Difference','Review'],review.rows.map(r=>[r.number,r.customer,money(r.reduction),money(r.linked),money(r.difference),r.state])));
  for(const issue of review.issues)section.append(el('div',issue,'flag'));
  section.append(el('p','K-SIS identity, tuition policy and independent bank settlement still require verification. No accounting correction can be executed here.'));
  root.append(section);if(location.hash==='#reconciliation')section.scrollIntoView();
  notice('Live accounting evidence retrieved. Review exceptions before using student attribution.');
}

async function loadCenterReport(){
 const recurring=location.hash==='#recurring',root=$('detail'),g=epoch;clear(root);
 root.append(el('h2',recurring?'Recurring invoice templates':'Center-wide outstanding tuition'));
 const status=el('p','Retrieving complete authorized inventory…');root.append(status);
 try{
 const rows=recurring?await (async()=>{const r=await read({record_type:'recurring_transactions'});if(r.inventory_complete!==true)throw Error('Incomplete template inventory');return r.recurring_transactions;})():await pages('invoices',{open_only:true,include_lines:true});
 if(g!==epoch)return;
 const customer=new Map(customers.map(c=>[c.id,c.display_name])), search=el('input'),filter=el('select'),sort=el('select'),out=el('div');search.placeholder='Search customer, student field, reference or ID';
 const choices=recurring?['All','Active','Inactive','Unknown']:['All','Current','Past due','Unknown due date'];
 for(const choice of choices)filter.append(el('option',choice));
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});if(location.hash.endsWith('-current'))filter.value='Current';if(location.hash.endsWith('-past'))filter.value='Past due';
 const columns=recurring?['Customer','Student (QBO field)','Template','Active','Amount','Next invoice']:['Customer','Student (QBO field)','Invoice','Due date','Balance','Status'];
 for(const label of columns)sort.append(el('option',label));const labels=el('div');for(const [label,input] of [['Search',search],['Filter',filter],['Sort by',sort]]){const l=el('label',label);l.append(input);labels.append(l);}root.append(labels,out);
 function cells(r){const name=customer.get(r.customer_id)||('#'+r.customer_id),student=(r.student_fields||[]).map(f=>f.value).join('; ')||'Not reported',state=recurring?(r.active===true?'Active':r.active===false?'Inactive':'Unknown'):(/^\d{4}-\d{2}-\d{2}$/.test(r.due_date||'')?(r.due_date<today?'Past due':'Current'):'Unknown due date');return recurring?[name,student,r.template_name,state,r.total_amount,r.next_date]:[name,student,r.invoice_number,r.due_date,r.balance,state];}
 function render(){clear(out);const q=search.value.toLowerCase(),ix=columns.indexOf(sort.value),visible=rows.map(r=>({r,c:cells(r)})).filter(({r,c})=>(filter.value==='All'||c[recurring?3:5]===filter.value)&&[...c,r.customer_id,r.id].join(' ').toLowerCase().includes(q));visible.sort((a,b)=>ix===4?Number(a.c[ix])-Number(b.c[ix]):String(a.c[ix]??'').localeCompare(String(b.c[ix]??'')));
 status.textContent=visible.length+' of '+rows.length+' retrieved records'+(recurring?' · invoice templates only':' · total outstanding '+money(rows.reduce((n,r)=>n+cents(r.balance),0)));
 const t=table([...columns,'Details'],[]);for(const {r,c} of visible){const tr=el('tr');c.forEach(x=>tr.append(el('td',v(x))));const td=el('td'),b=el('button','View customer');b.onclick=()=>action(()=>loadFamily(r.customer_id));td.append(b);tr.append(td);t.append(tr);}out.append(t);}
 search.oninput=filter.onchange=sort.onchange=render;render();notice('Read-only report retrieved. Missing student fields are not inferred.');
 }catch(e){if(g===epoch){status.textContent='Inventory unavailable: '+e.message+(recurring?' · Center-wide recurring read requires the scoped backend update. Individual customer review remains available.':'');notice('Report could not be retrieved; no zero balance assumed.');}}
}


const b12FlagLabels={
 unknown_prefix:'Unknown tuition classification',recurring_type_review:'Scheduled / reminder type review',active_state_review:'Inactive or unknown template status',monthly_schedule_review:'Monthly generation schedule review',dd_generation_calendar_review:'Direct deposit generation date review',renewal_and_reminder_calendar_review:'Renewal date and reminder review',zero_amount_review:'Zero-value template',amount_review:'Missing or invalid amount',possible_recurring_security_deposit_application:'Possible recurring security deposit application',line_evidence_missing:'Line evidence missing',payment_term_mapping_unverified:'Payment term mapping unverified',payment_term_review:'Payment term review',email_delivery_requires_verification:'Automatic email setting not verified',ksis_subject_and_price_verification_required:'K-SIS subjects and price not verified'};
function validateB12(r){
 if(r?.success!==true||r.environment!=='production'||r.inventory_complete!==true||!Number.isSafeInteger(r.record_count)||!Number.isSafeInteger(r.invoice_count)||!Number.isSafeInteger(r.excluded_count)||!Array.isArray(r.findings)||r.findings.length!==r.invoice_count||r.record_count!==r.invoice_count+r.excluded_count)throw Error('Incomplete or unexpected B12 response');
 const seen=new Set();for(const x of r.findings){const id=String(x.template_id??'');if(!id||seen.has(id)||!['M','DD','Y','SU','OTHER'].includes(x.category)||!Array.isArray(x.flags)||x.flags.some(f=>typeof f!=='string'))throw Error('Invalid or duplicate template record');seen.add(id);}
 for(const k of ['M','DD','Y','SU','OTHER'])if(r.counts?.[k]!==r.findings.filter(x=>x.category===k).length)throw Error('Category totals do not reconcile');
 return r;
}
async function loadB12Audit(){
 const root=$('detail'),g=epoch;clear(root);root.append(el('h2','Recurring Transactions Audit'),el('p','Consolidated B12 — read-only QuickBooks inventory. The audit flags are review prompts, not authorized corrections.'));
 const status=el('p','Retrieving complete template inventory…');root.append(status);
 try{const r=validateB12(await request('/functions/v1/quickbooks-recurring-audit-b12',{record_type:'recurring_transactions'}));if(g!==epoch)return;
 const customer=new Map(customers.map(c=>[String(c.id),c.display_name]));
 status.textContent=r.invoice_count+' invoice templates · '+r.excluded_count+' non-invoice records excluded · Complete inventory retrieved at '+new Date().toLocaleString('en-US',{timeZone:'America/New_York'});
 const metrics=el('div',undefined,'metrics');for(const k of ['M','DD','Y','SU','OTHER'])metrics.append(metric(k,String(r.counts[k])));root.append(metrics);
 root.append(el('p','Review policy: M — six calendar days before preceding month-end; DD — preceding month’s 25th; Y/SU — reminder on preceding month’s 20th based on verified renewal; invoices dated the 1st and due the 5th. Preserve late fees; staff approval before release; no automatic emails.'));
 root.append(el('p','Not established by B12 alone: verified student associations, K-SIS subjects, funding coverage, invoice dates and actual prepaid periods. Review linked student/family records, invoice and payment history before concluding duplicate billing or eligibility. No records are marked verified by this screen.'));
 const filter=el('select'),flag=el('select'),search=el('input'),out=el('div');for(const k of ['All','M','DD','Y','SU','OTHER'])filter.append(el('option',k));flag.append(new Option('All findings',''));for(const f of [...new Set(r.findings.flatMap(x=>x.flags))].sort())flag.append(new Option(b12FlagLabels[f]||f,f));search.placeholder='Search customer or template ID';
 for(const [label,input] of [['Classification',filter],['Finding',flag],['Search',search]]){const l=el('label',label);l.append(input);root.append(l);}root.append(out);
 function draw(){if(g!==epoch)return;clear(out);const q=search.value.trim().toLowerCase();const rows=r.findings.filter(x=>(filter.value==='All'||x.category===filter.value)&&(!flag.value||x.flags.includes(flag.value))&&[x.template_id,x.customer_id,customer.get(String(x.customer_id))].join(' ').toLowerCase().includes(q));
 out.append(el('p',rows.length+' of '+r.invoice_count+' templates shown'));
 const t=table(['Customer','Template ID','Class','Type / active','Schedule','Amount','Review findings','Evidence'],[]);
 for(const x of rows){const tr=el('tr');for(const v0 of [customer.get(String(x.customer_id))||('QBO #'+v(x.customer_id)),x.template_id,x.category,v(x.recurring_type)+' / '+v(x.active),[x.interval,'day '+v(x.day),'days before '+v(x.days_before),'remind '+v(x.remind_days),'next '+v(x.next_date)].join(' · '),typeof x.total==='number'&&Number.isFinite(x.total)?money(Math.round(x.total*100)):'Not reported'])tr.append(el('td',v(v0)));const findings=el('td');for(const f of x.flags)findings.append(el('div',b12FlagLabels[f]||f,'flag'));tr.append(findings);const td=el('td'),b=el('button','Review customer evidence');b.disabled=!customer.has(String(x.customer_id));b.onclick=()=>action(()=>loadFamily(String(x.customer_id)));td.append(b);tr.append(td);t.append(tr);}out.append(t);
 }filter.onchange=flag.onchange=search.oninput=draw;draw();notice('Complete B12 response retrieved. Review findings; no accounting writes.');
 }catch(e){if(g===epoch){status.textContent='Audit unavailable: '+e.message;notice('No completeness or verification inferred.');}}
}
