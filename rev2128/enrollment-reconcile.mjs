export const normalizeName=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
export const normalizePhone=v=>String(v??'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
export function isoBirth(v){const s=String(v??'').trim();const m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);return m?m[3]+'-'+m[1]+'-'+m[2]:/^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';}
export function matchStudents(form,students){
 const s=form.student||{},id=String(s.kumon_id||'').trim().replace(/_USA$/i,''),name=x=>normalizeName(x);
 return students.filter(x=>!x.retired_duplicate_of&&(id?String(x.kumon_id||'').trim().replace(/_USA$/i,'')===id:name(x.first_name)===name(s.first)&&name(x.last_name)===name(s.last)&&!!name(s.first)&&!!name(s.last))).map(x=>{
  const conflicts=[];for(const [label,a,b] of [['first name',name(s.first),name(x.first_name)],['last name',name(s.last),name(x.last_name)],['date of birth',isoBirth(s.dob),isoBirth(x.date_of_birth)]])if(a&&b&&a!==b)conflicts.push(label);
  return {id:x.id,strong:conflicts.length===0&&(!!id||!!isoBirth(s.dob)&&isoBirth(s.dob)===isoBirth(x.date_of_birth)),active:x.active===true,conflicts};
 });
}
export function compareEnrollment(form,student,contacts=[]){
 const found=[],add=(label,old,value,normal=normalizeName,guard=false)=>{const a=String(old??''),b=String(value??'');found.push({label,existing:a,document:b,status:guard?'Preserve / review separately':!b?'Not stated':!a?'Missing in eKMS':normal(a)===normal(b)?'Match':'Discrepancy'});};
 const s=form.student||{};
 add('Student first name',student.first_name,s.first);add('Student last name',student.last_name,s.last);add('Date of birth',student.date_of_birth,s.dob,isoBirth);
 add('Subjects',Array.isArray(student.subjects)?student.subjects.join(', '):student.subjects,(s.subjects||[]).join(', '),normalizeName,true);
 for(const p of form.parents||[]){const matching=contacts.filter(c=>normalizeName(p.name)&&normalizeName(c.full_name)===normalizeName(p.name)&&c.active!==false);if(matching.length>1){found.push({label:'Parent / guardian name',existing:matching.length+' active contacts with this name',document:p.name,status:'Ambiguous contact — review separately'});continue;}const c=matching.length===1?matching[0]:{};
 add('Parent / guardian name',c.full_name,p.name);
 add('Relationship — '+p.name,c.relationship,p.relationship);
 add('Phone — '+p.name,c.phone,p.phone,normalizePhone);add('Email — '+p.name,c.email,p.email);
 const adr=p.address||{};add('Address — '+p.name,'',[adr.line1,adr.line2,adr.city,adr.state,adr.zip].filter(Boolean).join(', '),normalizeName,true);
 }
 add('Pickup authorization','Existing verified permissions retained','Historical form only',normalizeName,true);
 add('Billing relationship','Existing confirmed link retained','Historical form only',normalizeName,true);
 return found;
}
