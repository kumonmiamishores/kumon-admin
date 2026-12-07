import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createAttestedVaultService} from './vault-attested-service.mjs';
import {canonicalScan,sha256} from './workstation-attestation.mjs';
globalThis.crypto??=webcrypto;
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bytes=Buffer.from('JVBERi0xLjMKJZOMi54gUmVwb3J0TGFiIEdlbmVyYXRlZCBQREYgZG9jdW1lbnQgKG9wZW5zb3VyY2UpCjEgMCBvYmoKPDwKL0YxIDIgMCBSCj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9CYXNlRm9udCAvSGVsdmV0aWNhIC9FbmNvZGluZyAvV2luQW5zaUVuY29kaW5nIC9OYW1lIC9GMSAvU3VidHlwZSAvVHlwZTEgL1R5cGUgL0ZvbnQKPj4KZW5kb2JqCjMgMCBvYmoKPDwKL0NvbnRlbnRzIDcgMCBSIC9NZWRpYUJveCBbIDAgMCA1OTUuMjc1NiA4NDEuODg5OCBdIC9QYXJlbnQgNiAwIFIgL1Jlc291cmNlcyA8PAovRm9udCAxIDAgUiAvUHJvY1NldCBbIC9QREYgL1RleHQgL0ltYWdlQiAvSW1hZ2VDIC9JbWFnZUkgXQo+PiAvUm90YXRlIDAgL1RyYW5zIDw8Cgo+PiAKICAvVHlwZSAvUGFnZQo+PgplbmRvYmoKNCAwIG9iago8PAovUGFnZU1vZGUgL1VzZU5vbmUgL1BhZ2VzIDYgMCBSIC9UeXBlIC9DYXRhbG9nCj4+CmVuZG9iago1IDAgb2JqCjw8Ci9BdXRob3IgKGFub255bW91cykgL0NyZWF0aW9uRGF0ZSAoRDoyMDI2MTIwNzAwMjA1MS0wNScwMCcpIC9DcmVhdG9yIChhbm9ueW1vdXMpIC9LZXl3b3JkcyAoKSAvTW9kRGF0ZSAoRDoyMDI2MTIwNzAwMjA1MS0wNScwMCcpIC9Qcm9kdWNlciAoUmVwb3J0TGFiIFBERiBMaWJyYXJ5IC0gXChvcGVuc291cmNlXCkpIAogIC9TdWJqZWN0ICh1bnNwZWNpZmllZCkgL1RpdGxlICh1bnRpdGxlZCkgL1RyYXBwZWQgL0ZhbHNlCj4+CmVuZG9iago2IDAgb2JqCjw8Ci9Db3VudCAxIC9LaWRzIFsgMyAwIFIgXSAvVHlwZSAvUGFnZXMKPj4KZW5kb2JqCjcgMCBvYmoKPDwKL0ZpbHRlciBbIC9BU0NJSTg1RGVjb2RlIC9GbGF0ZURlY29kZSBdIC9MZW5ndGggMTg0Cj4+CnN0cmVhbQpHYXI/KDRVXStsKGtfU15NTiRobl1xXFxPQ1w8UyhxT1s/LVUjOGhFTUlLJFBxIztEaDczaiREODAzSzM5NzpqPCFAXWJGJ1UvZTQ6c2g2KCRRJylePThhdSxoQkNOW2kraDVuME9LQE0mUVhjLTQwPCJLS2slTUlpbF9zSywmPzgmZmxFOTFba1wqNGk5NmRwU2I6ZDhdM1NUJjo8Li9BSSwzUVFRYlBEU3Fmc0UyIi00SFRIaX4+ZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwNjEgMDAwMDAgbiAKMDAwMDAwMDA5MiAwMDAwMCBuIAowMDAwMDAwMTk5IDAwMDAwIG4gCjAwMDAwMDA0MDIgMDAwMDAgbiAKMDAwMDAwMDQ3MCAwMDAwMCBuIAowMDAwMDAwNzMxIDAwMDAwIG4gCjAwMDAwMDA3OTAgMDAwMDAgbiAKdHJhaWxlcgo8PAovSUQgCls8ZTBlNzkxZjhkNmZlNThjMGM4ZTNmNzMwMmM4OTdiZmQ+PGUwZTc5MWY4ZDZmZTU4YzBjOGUzZjczMDJjODk3YmZkPl0KJSBSZXBvcnRMYWIgZ2VuZXJhdGVkIFBERiBkb2N1bWVudCAtLSBkaWdlc3QgKG9wZW5zb3VyY2UpCgovSW5mbyA1IDAgUgovUm9vdCA0IDAgUgovU2l6ZSA4Cj4+CnN0YXJ0eHJlZgoxMDY0CiUlRU9GCg==','base64');
const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const public_key=await crypto.subtle.exportKey('jwk',key.publicKey);
const now=Date.now();
async function fixture(kind='policies_procedures',role='owner'){
 let writes=0;const used=new Set();let saved;
 const svc=createAttestedVaultService({authenticate:async()=>({id:id(1),active:true,role}),getDevice:async()=>({active:true,kinds:[kind],public_key}),consumeNonce:async({nonce})=>{if(used.has(nonce))return false;used.add(nonce);return true},now:()=>now,
 registry:async(action)=>action==='reserve'?{path:id(4)+'.pdf',bucket:kind==='direct_debit'?'ekms-direct-debit-restricted':'ekms-student-documents'}:{document_id:id(4),permission_granted:false},storage:{put:async(b,p,x)=>{writes++;saved=x;return 'stored'},get:async()=>saved},audit:async()=>{}});
 async function input(nonce=id(5),changes={}){
 const a={device_id:id(3),actor_id:id(1),request_id:id(2),nonce,kind,source:kind==='enrollment'?'kumon_download':'center_scanner',sha256:await sha256(bytes),size:bytes.length,scanned_at:now,signature_date:now-1000,engine:'synthetic-mock',pdf_valid:true,malware_clean:true,...changes};
 return {kind,request_id:id(2),student_ids:[id(6)],assignment_reviewed:true,scan_attestation:a,scan_signature:Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(canonicalScan(a)))).toString('base64url')};
 }
 return {svc,input,writes:()=>writes};
}
for(const kind of ['policies_procedures','direct_debit','enrollment'])test('signed exact PDF intake '+kind,async()=>{const f=await fixture(kind);assert.equal((await f.svc.intake('session',await f.input(),bytes)).status,'pending_review');assert.equal(f.writes(),1)});
test('replay cannot write again',async()=>{const f=await fixture();const i=await f.input();await f.svc.intake('session',i,bytes);await assert.rejects(f.svc.intake('session',i,bytes));assert.equal(f.writes(),1)});
test('bad verdict, wrong bytes and missing signature cannot write',async()=>{const f=await fixture();const i=await f.input();await assert.rejects(f.svc.intake('session',await f.input(id(5),{malware_clean:false}),bytes));await assert.rejects(f.svc.intake('session',i,Buffer.concat([bytes,Buffer.from('x')])));delete i.scan_signature;await assert.rejects(f.svc.intake('session',i,bytes));assert.equal(f.writes(),0)});
test('instructor cannot submit banking documents',async()=>{const f=await fixture('direct_debit','instructor');await assert.rejects(f.svc.intake('session',await f.input(),bytes));assert.equal(f.writes(),0)});
