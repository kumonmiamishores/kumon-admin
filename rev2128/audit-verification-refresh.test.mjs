import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {auditUniqueRows} from './audit-progress.mjs';
const html=fs.readFileSync(new URL('../integrated-audit-rev2128-development.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('async function loadAuditProgress(){'),html.indexOf('function openAuditStudent('));
function harness(rpc){
 let actor='Owner';
 const ctx=vm.createContext({staffActive:true,client:{rpc},$:()=>({textContent:actor}),auditReadGeneration:0,auditReadActor:null,auditIdentityRows:new Map(),auditRecurringRows:new Map(),boundedAuditRead:p=>p,auditUniqueRows});
 vm.runInContext(source,ctx);
 return {ctx,read:()=>ctx.loadAuditProgress(),switchActor:v=>actor=v};
}
test('successful association evidence survives recurring timeout',async()=>{
 const {ctx,read}=harness(name=>name==='h49_association_queue'?Promise.resolve({data:[{student_id:'s',identity_verified:true}]}):Promise.reject(Error('timeout')));
 await read();assert.equal(ctx.auditIdentityRows.get('s').identity_verified,true);assert.equal(ctx.auditReadActor,'Owner');assert.equal(ctx.auditRecurringRows.size,0);
});
test('failed fresh association read clears previously verified identity',async()=>{
 let fail=false;
 const {ctx,read}=harness(()=>fail?Promise.reject(Error('timeout')):Promise.resolve({data:[{student_id:'s',identity_verified:true}]}));
 await read();fail=true;await read();assert.equal(ctx.auditIdentityRows.size,0);assert.equal(ctx.auditReadActor,null);
});
test('actor change discards late responses',async()=>{
 let resolve;const pending=new Promise(r=>{resolve=r});const {ctx,read,switchActor}=harness(()=>pending);const result=read();switchActor('Instructor');resolve({data:[{student_id:'s',identity_verified:true}]});await result;assert.equal(ctx.auditIdentityRows.size,0);assert.equal(ctx.auditReadActor,null);
});
test('verification tab refresh handles initial and subsequent tab selections',()=>{
 assert.match(html,/if\(key==='verification'\)refreshVerification\?\.\(\)/);
 assert.match(html,/if\(selectedRecordTab==='verification'\)refreshVerification\(\)/);
 assert.match(html,/if\(current\(\)&&selectedRecordTab==='verification'\)drawVerification\(\)/);
});
