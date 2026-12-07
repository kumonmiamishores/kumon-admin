import {stageOriginals,reviewReady} from './intake.mjs';
const n=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el};
export function mountScannerIntake(root,roster,anchor,{isCurrent=()=>root.isConnected}={}){
 root.replaceChildren();
 const intro=n('p','Ordinary signed PDFs only. Review each original, assign a student and document type, and record local assignment review. Do not select Payliance, bank or other restricted documents. No upload or permission change is enabled.');
 const input=n('input');input.type='file';input.multiple=true;input.accept='.pdf,application/pdf';
 const status=n('p');status.setAttribute('role','status');const list=n('div');root.append(intro,input,status,list);
 let generation=0;
 const eligible=roster.filter(s=>!s.retired_duplicate_of);
 input.onchange=async()=>{const g=++generation;list.replaceChildren();status.textContent='Checking originals…';try{
  const rows=await stageOriginals(input.files);if(g!==generation||!isCurrent())return;
  const refresh=()=>{status.textContent=rows.filter(reviewReady).length+' of '+rows.length+' originals reviewed locally. Upload disabled; no record changed.';};
  for(const row of rows){
   const line=n('section');line.append(n('p',row.file.name+' — '+(row.error||(row.duplicate?'Duplicate in batch':'Review original'))));
   if(!row.error&&!row.duplicate){
    const student=n('select');student.append(new Option('Select student',''));for(const st of eligible)student.append(new Option([st.last_name,st.first_name].filter(Boolean).join(', ')+(st.id===anchor?' (current record)':''),st.id));
    const type=n('select');type.append(new Option('Select document type',''));for(const [id,label] of [['enrollment','Original enrollment'],['amendment','Contact / policy amendment'],['pickup','Pickup authorization'],['information','Information authorization'],['emergency','Emergency contact'],['departure','Independent departure'],['corporate_media','Corporate media release'],['center_media','Center media consent'],['revocation','Revocation'],['other','Other ordinary document']])type.append(new Option(label,id));
    const version=n('input');version.placeholder='Form version / year';version.maxLength=120;
    const review=n('input');review.type='checkbox';const label=n('label',' I reviewed the original, student assignment and ordinary classification');label.prepend(review);
    const preview=n('button','View local original');preview.type='button';const result=n('p');
    const draw=()=>{row.studentId=student.value;row.kind=type.value;row.formVersion=version.value.trim();row.reviewed=review.checked&&!!row.kind&&!!row.formVersion;row.classification=row.reviewed?'ordinary':null;result.textContent=reviewReady(row)?'Reviewed locally — storage disabled':'Review required';refresh();};
    for(const control of [student,type,version])control.onchange=()=>{review.checked=false;draw();};version.oninput=()=>{review.checked=false;draw();};review.onchange=draw;
    preview.onclick=()=>{if(!isCurrent()||g!==generation)return;const dialog=n('dialog'),frame=n('iframe'),close=n('button','Close');close.type='button';const url=URL.createObjectURL(row.file);frame.src=url;frame.title='Local original PDF';frame.style.cssText='width:min(80vw,900px);height:70vh;border:0';close.onclick=()=>dialog.close();dialog.append(close,frame);document.body.append(dialog);dialog.addEventListener('close',()=>{URL.revokeObjectURL(url);dialog.remove()},{once:true});try{dialog.showModal()}catch{URL.revokeObjectURL(url);dialog.remove();result.textContent='Preview unavailable; review the original separately.';}};
    line.append(preview,student,type,version,label,result);
   }list.append(line);
  }refresh();
 }catch(e){if(g===generation&&isCurrent())status.textContent=e.message;}};
}
