const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(__dirname+'/readonly-accounting.mjs','utf8'),a=fs.readFileSync(__dirname+'/integrated-audit-rev21.html','utf8');
const c={};vm.createContext(c);vm.runInContext(s.slice(s.indexOf('function validateB12('),s.indexOf('async function loadB12Audit(')),c);
const good={success:true,environment:'production',inventory_complete:true,record_count:2,invoice_count:1,excluded_count:1,counts:{M:1,DD:0,Y:0,SU:0,OTHER:0},findings:[{template_id:'1',customer_id:'2',category:'M',flags:['email_delivery_requires_verification']}]};
const valid=x=>vm.runInContext('validateB12('+JSON.stringify(x)+')',c);
const checks=[['valid complete response',()=>assert.equal(valid(good).invoice_count,1)],['incomplete inventory rejected',()=>assert.throws(()=>valid({...good,inventory_complete:false}))],['sandbox rejected',()=>assert.throws(()=>valid({...good,environment:'sandbox'}))],['missing finding rejected',()=>assert.throws(()=>valid({...good,findings:[]}))],['category mismatch rejected',()=>assert.throws(()=>valid({...good,counts:{...good.counts,M:0}}))],['duplicate template rejected',()=>assert.throws(()=>valid({...good,record_count:3,invoice_count:2,findings:[good.findings[0],good.findings[0]],counts:{...good.counts,M:2}}))],['bulk audit tasks excluded',()=>assert.ok(a.includes('const visibleTasks=[...taskRows,...operationalRows,...inventoryTasks]'))],['new hub accessible',()=>assert.ok(!a.includes('data-view="audits"')&&!a.includes('data-screen="audits"')&&a.includes('id="auditHubMount"')&&a.includes("desks.push('Audits')"))],['MFA protected B12 route',()=>assert.ok(s.includes("request('/functions/v1/quickbooks-recurring-audit-b12',{record_type:'recurring_transactions'})")&&s.includes("factor+'/verify'"))],['no QBO write action added',()=>assert.ok(!s.slice(s.indexOf('async function loadB12Audit(')).includes('quickbooks-write'))],['existing area retains reconciliation',()=>assert.ok(a.includes('Secure read-only accounting reconciliation'))],['no unverified prepaid claims',()=>assert.ok(s.includes('actual prepaid periods. Review linked student/family records'))]];
for(const [n,f] of checks){f();console.log('PASS',n)}

vm.runInContext(s.slice(s.indexOf('function depositLineRows('),s.indexOf('function correctionDraft(')),c);
assert.equal(vm.runInContext("depositLineRows([{description:'Tuition',group_lines:[{item_name:'Security Deposit Application'}]},{description:'Bank deposit'}]).length",c),1);
console.log('PASS nested deposit evidence classification');
assert.ok(s.includes("'All invoices','Deposit-related invoices'")&&s.includes("include_lines:true"));
console.log('PASS historical invoice evidence access');
assert.ok(a.includes('e.source!==frame.contentWindow')&&a.includes('e.origin!==location.origin')&&a.includes("source:'Correction request'")&&a.includes('verify_only:true'));
console.log('PASS guarded internal correction request');
