export const permissions = Object.freeze({pickup:'Pickup',academic_information:'Academic information',financial_information:'Financial information',emergency:'Emergency contact',departure:'Independent departure',corporate_media:'Kumon North America media',center_photo:'Center photographs',center_video:'Center videos',center_achievement:'Center achievements',center_testimonial:'Center testimonials',center_first_name:'Center first name',center_full_name:'Center full name'});
export function currentPermission(events,permission,contactId=null,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'})){
  const relevant=events.filter(e=>e.permission===permission&&(e.contact_id??null)===contactId&&e.effective_on<=today).sort((a,b)=>b.effective_on.localeCompare(a.effective_on)||(BigInt(b.id)>BigInt(a.id)?1:BigInt(b.id)<BigInt(a.id)?-1:0));
  const e=relevant[0];if(!e)return {state:'not_on_file'};if(e.state==='granted'&&e.expires_on&&e.expires_on<today)return {...e,state:'expired'};return e;
}
export const statusText={not_on_file:'Not on file',pending:'Pending review',granted:'Documented',declined:'Declined',suspended:'Suspended',revoked:'Revoked',expired:'Renewal required'};
export function permissionTone(state){return state==='granted'?'green':['pending','expired'].includes(state)?'amber':['revoked','declined','suspended'].includes(state)?'red':'gray'}
export function contactPermissions(events,contactId,today){return ['pickup','academic_information','financial_information','emergency'].map(key=>({key,...currentPermission(events,key,contactId,today)}))}
