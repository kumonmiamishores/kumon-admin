// Uses an existing authenticated eKMS Supabase client. No credentials, token storage, writes or arbitrary RPC names.
const all=['owner','instructor','main_assistant','front_desk'], audit=['owner','instructor','main_assistant'], finance=['owner','instructor'];
const sources=Object.freeze({
 associations:{rpc:'h49_association_queue',roles:audit,args:{}},
 recurring:{rpc:'h49_audit_recurring_progress',roles:audit,args:{}},
 roster:{rpc:'h49_roster_accounting_summary',roles:finance,args:{}},
 ksis:{rpc:'ksis_report_workspace_v2',roles:finance,args:{p_action:'list'}},
 tasks:{rpc:'h49_operational_tasks',roles:all,args:{p_action:'list'}}
});
export function createAuditReader(client,role){
 if(!all.includes(role)||typeof client?.rpc!=='function')throw Error('Active staff session required');
 let generation=0;
 return {available:()=>Object.keys(sources).filter(k=>sources[k].roles.includes(role)),invalidate:()=>{generation++},read:async key=>{
  const source=Object.hasOwn(sources,key)&&sources[key];if(!source||!source.roles.includes(role))throw Error('Audit access denied');
  const current=generation;const result=await client.rpc(source.rpc,{...source.args});
  if(current!==generation)throw Error('Session changed');
  if(result.error)throw Error('Evidence unavailable');return result.data;
 }};
}
