import {templates} from './template-catalog.mjs';
import {planDocumentRequest} from './document-request.mjs';
const n=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el};
export function mountDocumentRequest(root,roster,studentId){
 root.replaceChildren();root.append(n('h3','Prepare a document request — draft only'),n('p','Identify covered students and the intended signer. This is local review planning, not signature verification or form issuance.'));
 const form=n('form'),field=(label,input)=>{const l=n('label',label+' ');l.append(input);form.append(l);return input;};
 const kind=field('Template',n('select'));kind.append(new Option('Select a template',''));for(const t of templates)kind.append(new Option(t.title+(t.sensitive?' — restricted':'') ,t.id));
 const signer=field('Intended signer',n('input'));signer.required=true;signer.maxLength=200;
 const choices=n('fieldset');choices.append(n('legend','Specifically covered students'));form.append(choices);const rows=[];
 const draw=()=>{choices.replaceChildren(n('legend','Specifically covered students'));rows.length=0;const t=templates.find(x=>x.id===kind.value);const eligible=t?.scope==='family'?roster.filter(s=>!s.retired_duplicate_of):roster.filter(s=>s.id===studentId);for(const student of eligible){const line=n('div'),select=n('input'),review=n('input');select.type=review.type='checkbox';select.checked=student.id===studentId;const l=n('label',student.first_name+' '+student.last_name);l.prepend(select);const rl=n('label',' Intended signer authority reviewed for this student');rl.prepend(review);review.disabled=!select.checked;select.onchange=()=>{review.checked=false;review.disabled=!select.checked;status.textContent='Draft needs review';};review.onchange=()=>{status.textContent='Draft needs review';};line.append(l,rl);choices.append(line);rows.push({id:student.id,select,review});}family.checked=false;family.disabled=t?.scope!=='family';status.textContent='Draft needs review';};
 const family=field('Independently verified family relationship (required for multiple siblings)',n('input'));family.type='checkbox';
 const save=n('button','Review draft request');save.type='submit';form.append(save);root.append(form);const status=n('p');status.setAttribute('role','status');root.append(status);
 signer.oninput=family.onchange=()=>{status.textContent='Draft needs review';};kind.onchange=draw;draw();
 form.onsubmit=e=>{e.preventDefault();try{const p=planDocumentRequest({templateId:kind.value,studentIds:rows.filter(r=>r.select.checked).map(r=>r.id),signer:signer.value,reviewedStudentIds:rows.filter(r=>r.select.checked&&r.review.checked).map(r=>r.id),familyVerified:family.checked},roster);status.textContent=p.templateTitle+' · '+p.studentIds.length+' student(s) · Draft reviewed locally. No document issued, no authority verified, no record changed.';}catch(err){status.textContent=err.message;}};
}
