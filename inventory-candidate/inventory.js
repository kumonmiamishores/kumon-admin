let inventoryEpoch=0,inventorySnapshot=null,inventoryTasks=[],inventoryBusy=false;
const inventoryLabel=a=>({tablet:'T',pencil:'P',book:'B'}[a.kind]||'?')+'-'+String(a.number).padStart(a.kind==='book'?4:2,'0');
const inventoryDayDiff=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
function inventoryStatus(a,today){
 if(!a.loan_id)return {available:'Available',repair:'Damaged / repair',lost:'Lost',retired:'Retired'}[a.state]||'Unknown';
 const d=inventoryDayDiff(a.due_date,today);return d<0?'Overdue':d<=3?'Due soon':'On loan';
}
async function inventoryRPC(action,payload={}){
 if(!staffActive)throw Error('Staff access required');
 const {data,error}=await client.rpc('ekms_inventory_rpc',{p_action:action,p_payload:payload});
 if(error)throw Error(error.message);return data;
}
function inventoryTaskProjection(snapshot){
 return snapshot.items.flatMap(a=>{
 const status=inventoryStatus(a,snapshot.today),exception=a.loan_id&&a.student_active===false;
 if(!exception&&!['Due soon','Overdue','Damaged / repair','Lost'].includes(status))return [];
 return [{id:'inventory-'+a.id,student_id:a.student_id,assigned_to:exception||!a.loan_id?'Instructor':'Assistant',category:'Administration',status:exception||!a.loan_id?'Pending Instructor':'Pending Assistant',due:a.due_date||snapshot.today,title:inventoryLabel(a)+' — '+(exception?'Outstanding item for inactive student':status)+(a.title?' · '+a.title:''),inventoryRoute:true,reference:inventoryLabel(a)}];
 });
}
async function loadInventoryTasks(gen){
 inventoryTasks=[];try{const v=await inventoryRPC('list');if(gen!==taskEpoch||!staffActive)return;inventoryTasks=inventoryTaskProjection(v);renderTaskList();}
 catch{if(gen===taskEpoch&&staffActive){renderTaskList();$('taskListRows')?.insertAdjacentHTML('beforeend','<p class="muted">Inventory tasks unavailable — refresh. No completion inferred.</p>');}}
}
function inventoryClear(){inventoryEpoch++;inventorySnapshot=null;inventoryTasks=[];inventoryISBNCache.clear();const root=$('inventoryMount');if(root)root.replaceChildren();document.querySelectorAll('[data-inventory-dialog]').forEach(d=>d.remove());}
function inventoryElement(tag,text,attrs={}){
 const el=document.createElement(tag);if(text!==undefined)el.textContent=text;for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;
}
function inventoryButton(text,fn){const b=inventoryElement('button',text,{type:'button'});b.onclick=fn;b.disabled=inventoryBusy;return b;}
function inventoryInput(label,type='text',value=''){const wrap=inventoryElement('label');wrap.append(inventoryElement('span',label));const input=inventoryElement('input',undefined,{type});input.value=value;wrap.append(input);return [wrap,input];}
function inventorySelect(label,options){const wrap=inventoryElement('label');wrap.append(inventoryElement('span',label));const select=inventoryElement('select');for(const [v,t] of options){const o=inventoryElement('option',t,{value:v});select.append(o);}wrap.append(select);return [wrap,select];}
function inventoryDialog(title,build){const dialog=inventoryElement('dialog',undefined,{'data-inventory-dialog':''});dialog.append(inventoryElement('h2',title));const form=inventoryElement('form');form.onsubmit=e=>e.preventDefault();dialog.append(form);const close=inventoryButton('Cancel',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove(),{once:true});const status=inventoryElement('p','',{role:'status'});document.body.append(dialog);build(form,status,dialog);form.append(close,status);dialog.showModal();}
async function inventoryMutation(action,payload,status,dialog){
 if(inventoryBusy)return;inventoryBusy=true;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
 try{await inventoryRPC(action,payload);dialog.close();await loadInventory();}catch(e){status.textContent=e.message;}finally{inventoryBusy=false;dialog.querySelectorAll('button').forEach(b=>b.disabled=false);if(inventorySnapshot)renderInventory();}
}
// ISBN-10 is converted to canonical ISBN-13; reject non-ISBN retail barcodes.
function inventoryISBN(raw){
 const n=String(raw||'').trim().toUpperCase().replace(/^ISBN(?:-1[03])?\s*:?\s*/,'').replace(/[\s-]/g,'');
 if(/^\d{9}[\dX]$/.test(n)){
  if([...n].reduce((sum,c,i)=>sum+(c==='X'?10:Number(c))*(10-i),0)%11!==0)return null;
  const b='978'+n.slice(0,9);return b+((10-[...b].reduce((sum,c,i)=>sum+Number(c)*(i%2?3:1),0)%10)%10);
 }
 if(!/^97[89]\d{10}$/.test(n))return null;
 return [...n].reduce((sum,c,i)=>sum+Number(c)*(i%2?3:1),0)%10===0?n:null;
}
let inventoryISBNCache=new Map(),inventoryLastLookup=0;
async function inventoryBookLookup(isbn){
 const local=await inventoryRPC('catalog_lookup',{isbn});
 if(local?.title)return {...local,source:'Center catalog'};
 if(inventoryISBNCache.has(isbn))return inventoryISBNCache.get(isbn);
 const delay=Math.max(0,1100-(Date.now()-inventoryLastLookup));if(delay)await new Promise(r=>setTimeout(r,delay));inventoryLastLookup=Date.now();
 const url=new URL('https://openlibrary.org/search.json');url.searchParams.set('q','isbn:'+isbn);url.searchParams.set('fields','title,author_name,isbn,publisher,publish_year');url.searchParams.set('limit','5');
 const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),10000);
 try{
  // Only the public ISBN is sent; never student, staff, loan, or authentication data.
  const response=await fetch(url,{signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw Error('Book lookup unavailable; enter details manually.');
  const data=await response.json();const hit=(data.docs||[]).find(d=>Array.isArray(d.isbn)&&d.isbn.some(x=>inventoryISBN(x)===isbn));
  const result=hit?.title?{title:String(hit.title).slice(0,300),author:(hit.author_name||[]).join(', ').slice(0,500),source:'Open Library — verify title and edition'}:null;
  if(result)inventoryISBNCache.set(isbn,result);return result;
 }finally{clearTimeout(timeout);}
}
function inventoryAdd(initialKind='tablet'){
 inventoryDialog('Register physical inventory',(form,status,dialog)=>{
 const [k,kind]=inventorySelect('Type',[['tablet','Tablet'],['pencil','Electronic pencil'],['book','Book']]);kind.value=initialKind;
 const [q,qty]=inventoryInput('Number of copies','number','1');qty.min=1;qty.max=100;const [n,num]=inventoryInput('First label number (optional)','number');num.min=1;
 const [t,title]=inventoryInput('Book title'),[i,isbn]=inventoryInput('ISBN — scan or type, then Enter'),[a,author]=inventoryInput('Author'),[s,shelf]=inventoryInput('Shelf / location'),[z,serial]=inventoryInput('Serial (optional; single item)');
 let lookupEpoch=0,lookupBusy=false;
 const result=inventoryElement('p','Scan the publisher barcode or enter its ISBN. Review the title before registering.',{role:'status'});
 const register=inventoryButton('Register copies',()=>{if(lookupBusy)return;const normalized=isbn.value.trim()?inventoryISBN(isbn.value):null;if(kind.value==='book'&&isbn.value.trim()&&!normalized){result.textContent='Invalid ISBN. Correct it or clear the field for a book without ISBN.';return;}void inventoryMutation('add',{kind:kind.value,quantity:Number(qty.value),...(num.value?{number:Number(num.value)}:{}),title:title.value,isbn:normalized||'',author:author.value,shelf:shelf.value,serial:serial.value},status,dialog);});
 const lookup=async()=>{const code=inventoryISBN(isbn.value);if(!code){result.textContent='Invalid ISBN-10 or ISBN-13. Enter a valid publisher barcode.';return;}isbn.value=code;const gen=++lookupEpoch;lookupBusy=true;register.disabled=true;find.disabled=true;result.textContent='Looking up '+code+'…';
 try{const hit=await inventoryBookLookup(code);if(gen!==lookupEpoch||!dialog.open||!staffActive)return;if(hit){title.value=hit.title;author.value=hit.author||'';if(hit.shelf)shelf.value=hit.shelf;result.textContent=hit.source+'. Confirm the printed title, then enter the copy count.';qty.focus();}else{result.textContent='No matching ISBN found. Enter title and author manually.';title.focus();}}
 catch(e){if(gen===lookupEpoch)result.textContent='Lookup unavailable. Enter title and author manually.';}
 finally{if(gen===lookupEpoch){lookupBusy=false;register.disabled=false;find.disabled=false;}}
 };
 const find=inventoryButton('Find book by ISBN',lookup);
 isbn.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!lookupBusy)void lookup();}});
 isbn.addEventListener('input',()=>{lookupEpoch++;lookupBusy=false;register.disabled=false;find.disabled=false;title.value='';author.value='';shelf.value='';result.textContent='Scan or enter ISBN, then look up.';});
 const sync=()=>{lookupEpoch++;lookupBusy=false;register.disabled=false;find.disabled=false;for(const el of [t,i,a,s,find,result])el.hidden=kind.value!=='book';z.hidden=kind.value==='book';};kind.onchange=sync;sync();
 form.append(k,i,find,result,t,a,s,q,n,z,register);if(initialKind==='book')setTimeout(()=>isbn.focus(),0);
 });
}
function inventoryIssue(initial){
 const snap=inventorySnapshot;if(!snap)return;
 inventoryDialog('Issue items to student',(form,status,dialog)=>{
 const [s,student]=inventorySelect('Student',[['','Select student'],...snap.students.map(x=>[x.id,x.name])]);const dueDefault=new Date(Date.parse(snap.today+'T00:00:00Z')+14*86400000).toISOString().slice(0,10);
 const [d,due]=inventoryInput('Return due date','date',dueDefault);due.min=snap.today;const [n,note]=inventoryInput('Condition / note (optional)');const [f,filter]=inventoryInput('Find available item by label or title','search');
 const list=inventoryElement('div');list.style.maxHeight='250px';list.style.overflow='auto';const selected=new Set(initial?[initial]:[]);
 const draw=()=>{list.replaceChildren();const q=filter.value.toLowerCase();for(const a of snap.items.filter(a=>a.state==='available'&&!a.loan_id&&(inventoryLabel(a)+' '+(a.title||'')).toLowerCase().includes(q))){const row=inventoryElement('label');const c=inventoryElement('input',undefined,{type:'checkbox'});c.checked=selected.has(a.id);c.onchange=()=>c.checked?selected.add(a.id):selected.delete(a.id);row.append(c,document.createTextNode(' '+inventoryLabel(a)+' '+(a.title||a.kind)));list.append(row,inventoryElement('br'));}};filter.oninput=draw;draw();
 form.append(s,d,n,f,list,inventoryButton('Issue selected items',()=>inventoryMutation('issue',{student_id:student.value,due_date:due.value,asset_ids:[...selected],note:note.value},status,dialog)));
 });
}
function inventoryItemAction(a,action){
 inventoryDialog(action==='return'?'Return '+inventoryLabel(a):action==='extend'?'Extend '+inventoryLabel(a):action==='replace'?'Replace '+inventoryLabel(a):'Update condition '+inventoryLabel(a),(form,status,dialog)=>{
 const [n,note]=inventoryInput('Condition / reason');const payload={asset_id:a.id,loan_id:a.loan_id};let read=()=>{};
 if(action==='return'){const [w,x]=inventorySelect('Outcome',[['returned','Returned — usable'],['damaged','Returned — damaged'],['lost','Lost']]);form.append(w);read=()=>payload.reason=x.value;}
 if(action==='extend'){const [w,x]=inventoryInput('New due date','date',a.due_date);form.append(w);read=()=>payload.due_date=x.value;}
 if(action==='state'){const [w,x]=inventorySelect('Condition',[['available','Available'],['repair','Repair'],['lost','Lost'],['retired','Retired']]);x.value=a.state;form.append(w);read=()=>payload.state=x.value;}
 if(action==='replace'){const [w,x]=inventoryInput('New serial (optional)');form.append(w);read=()=>payload.serial=x.value;}
 form.append(n,inventoryButton('Save',()=>{read();payload.note=note.value;void inventoryMutation(action,payload,status,dialog);}));
 });
}
async function inventoryHistory(a){
 inventoryDialog('Loan history — '+inventoryLabel(a),(form,status,dialog)=>{status.textContent='Loading…';void inventoryRPC('history',{asset_id:a.id}).then(rows=>{if(!dialog.open||!staffActive)return;status.textContent=rows.length?'Latest '+rows.length+' loans':'No loans recorded';for(const r of rows)form.insertBefore(inventoryElement('p','Generation '+r.generation+' · '+r.student_name+' · '+r.issued_at.slice(0,10)+' → '+(r.closed_at?.slice(0,10)||'Open')+' · '+(r.close_reason||'On loan')),status);}).catch(e=>status.textContent=e.message);});
}
function renderInventory(){
 const root=$('inventoryMount'),snap=inventorySnapshot;if(!root||!snap||!staffActive)return;root.replaceChildren();
 const toolbar=inventoryElement('div',undefined,{class:'flex'});toolbar.append(inventoryButton('Refresh',loadInventory),inventoryButton('Issue items',()=>inventoryIssue()));if(snap.can_manage)toolbar.append(inventoryButton('Register inventory',()=>inventoryAdd()),inventoryButton('Scan ISBN / Add books',()=>inventoryAdd('book')),inventoryButton('Print labels',inventoryPrintLabels));root.append(toolbar);
 const summary=inventoryElement('p');summary.textContent=['tablet','pencil','book'].map(k=>{const items=snap.items.filter(a=>a.kind===k);return k+': '+items.filter(a=>a.state==='available'&&!a.loan_id).length+' available / '+items.length+' registered';}).join(' · ');root.append(summary);
 const [w,search]=inventoryInput('Find label, title or borrower','search');const [z,filter]=inventorySelect('Show',[['all','All items'],['loan','Outstanding loans'],['overdue','Overdue'],['available','Available'],['exception','Lost / repair / retired']]);root.append(w,z);
 const board=inventoryElement('div',undefined,{class:'board'});root.append(board);
 function draw(){board.replaceChildren();const tbl=inventoryElement('table'),head=inventoryElement('thead'),tr=inventoryElement('tr');for(const h of ['Label','Item','Borrower','Elapsed','Due','Status','Action'])tr.append(inventoryElement('th',h));head.append(tr);tbl.append(head);const body=inventoryElement('tbody');const q=search.value.toLowerCase();
 for(const a of snap.items){const status=inventoryStatus(a,snap.today);if(!(inventoryLabel(a)+' '+(a.title||'')+' '+(a.student_name||'')).toLowerCase().includes(q))continue;if(filter.value==='loan'&&!a.loan_id||filter.value==='overdue'&&status!=='Overdue'||filter.value==='available'&&status!=='Available'||filter.value==='exception'&&!['Lost','Damaged / repair','Retired'].includes(status))continue;
 const row=inventoryElement('tr');for(const v of [inventoryLabel(a),a.title||a.kind,a.student_name||'—',a.loan_id?a.elapsed_days+' days':'—',a.due_date||'—',status+(a.student_active===false?' · Inactive student':'')])row.append(inventoryElement('td',v));const actions=inventoryElement('td');if(a.loan_id)actions.append(inventoryButton('Return',()=>inventoryItemAction(a,'return')),inventoryButton('Extend',()=>inventoryItemAction(a,'extend')));else{if(a.state==='available')actions.append(inventoryButton('Issue',()=>inventoryIssue(a.id)));if(snap.can_manage){actions.append(inventoryButton('Condition',()=>inventoryItemAction(a,'state')));if(a.state!=='available')actions.append(inventoryButton('Replace',()=>inventoryItemAction(a,'replace')));}}actions.append(inventoryButton('History',()=>inventoryHistory(a)));row.append(actions);body.append(row);}
 tbl.append(body);board.append(tbl);if(!body.children.length)board.append(inventoryElement('p','No items match. Register actual physical stock to start.'));}
 search.oninput=draw;filter.onchange=draw;draw();
}
async function loadInventory(){
 const root=$('inventoryMount');if(!root||!staffActive)return;const gen=++inventoryEpoch;inventorySnapshot=null;root.textContent='Loading authorized inventory…';
 try{const result=await inventoryRPC('list');if(gen!==inventoryEpoch||!staffActive)return;inventorySnapshot=result;renderInventory();}catch(e){if(gen!==inventoryEpoch||!staffActive)return;root.textContent='Inventory unavailable — '+e.message;root.append(inventoryButton('Retry',loadInventory));}
}
$('inventoryOpen').onclick=()=>setView('inventory');
$('inventoryBack').onclick=()=>setView('students');
// Code 39: narrow/wide element patterns, sufficient for our A-Z / numeric labels.
const inventoryCode39={'0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn','B':'nnwnnwnnw','P':'nnwnnnwnw','T':'nnnnwwnnw','-':'nwnnnnwnw','*':'nwnnwnwnn'};
function inventoryBarcode(label){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');let x=12;
 for(const c of '*'+label+'*'){const p=inventoryCode39[c];if(!p)throw Error('Unsupported label');for(let i=0;i<9;i++){const w=p[i]==='w'?3:1;if(i%2===0){const r=document.createElementNS(svg.namespaceURI,'rect');for(const [key,val] of Object.entries({x,y:0,width:w,height:34,fill:'black'}))r.setAttribute(key,val);svg.append(r);}x+=w;}x++;}
 svg.setAttribute('viewBox','0 0 '+(x+12)+' 34');svg.setAttribute('width','100%');svg.setAttribute('height','34');return svg;
}
function inventoryPrintLabels(){
 if(!inventorySnapshot)return;inventoryDialog('Print inventory labels',(form,status,dialog)=>{
 const list=inventoryElement('div');list.style.maxHeight='240px';list.style.overflow='auto';const selected=new Set();
 for(const a of inventorySnapshot.items){const row=inventoryElement('label');const c=inventoryElement('input',undefined,{type:'checkbox'});c.onchange=()=>c.checked?selected.add(a.id):selected.delete(a.id);row.append(c,document.createTextNode(inventoryLabel(a)+' '+(a.title||a.kind)));list.append(row,inventoryElement('br'));}
 form.append(list,inventoryButton('Print selected labels',()=>{if(!selected.size){status.textContent='Select labels first';return;}const win=window.open('','_blank');if(!win){status.textContent='Allow print window';return;}const doc=win.document;doc.title='Inventory labels';const style=doc.createElement('style');style.textContent='body{display:grid;grid-template-columns:repeat(auto-fill,2in);gap:0.15in;font:14px Arial}article{border:1px solid #aaa;padding:6px;text-align:center;break-inside:avoid}strong{display:block;font-size:18px}';doc.head.append(style);for(const a of inventorySnapshot.items.filter(a=>selected.has(a.id))){const card=doc.createElement('article');const name=doc.createElement('div');name.textContent='Kumon Miami Shores';const strong=doc.createElement('strong');strong.textContent=inventoryLabel(a);card.append(name,strong,doc.importNode(inventoryBarcode(inventoryLabel(a)),true));doc.body.append(card);}win.print();}));
 });
}
