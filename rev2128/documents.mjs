export const permissions = Object.freeze({pickup:'Pickup',academic_information:'Academic information',financial_information:'Financial information',emergency:'Emergency contact',departure:'Independent departure',corporate_media:'Kumon North America media',center_photo:'Center photographs',center_video:'Center videos',center_achievement:'Center achievements',center_testimonial:'Center testimonials',center_first_name:'Center first name',center_full_name:'Center full name'});
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const validId=value=>(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)||(typeof value==='string'&&/^[1-9]\d{0,18}$/.test(value));
const validStates=new Set(['pending','granted','declined','suspended','revoked']);
export function currentPermission(events,permission,contactId=null,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'})){
  if(!Array.isArray(events)||!validDate(today)||events.some(e=>!e||typeof e!=='object'))return {state:'review_required'};
  const relevant=events.filter(e=>e.permission===permission&&(e.contact_id??null)===contactId);
  if(relevant.some(e=>!validDate(e.effective_on)||!validId(e.id)||!validStates.has(e.state)||(e.expires_on!=null&&(!validDate(e.expires_on)||e.expires_on<e.effective_on))))return {state:'review_required'};
  if(new Set(relevant.map(e=>String(e.id))).size!==relevant.length)return {state:'review_required'};
  const e=relevant.filter(e=>e.effective_on<=today).sort((a,b)=>b.effective_on.localeCompare(a.effective_on)||(BigInt(b.id)>BigInt(a.id)?1:BigInt(b.id)<BigInt(a.id)?-1:0))[0];
  if(!e)return {state:'not_on_file'};if(e.state==='granted'&&e.expires_on&&e.expires_on<today)return {...e,state:'expired'};return e;
}
export const statusText={not_on_file:'Not on file',review_required:'Evidence needs review',pending:'Pending review',granted:'Documented',declined:'Declined',suspended:'Suspended',revoked:'Revoked',expired:'Renewal required'};
export function permissionTone(state,classification='operational'){if(state==='declined'&&classification==='optional')return 'gray';return state==='granted'?'green':['pending','expired','review_required'].includes(state)?'amber':['revoked','declined','suspended'].includes(state)?'red':'gray'}
export function contactPermissions(events,contactId,today){return ['pickup','academic_information','financial_information','emergency'].map(key=>({key,...currentPermission(events,key,contactId,today)}))}
