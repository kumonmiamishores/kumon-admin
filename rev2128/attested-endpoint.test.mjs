import test from 'node:test';import assert from 'node:assert/strict';
import {createEndpoint} from './attested-endpoint.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const origin='https://private.example',body={action:'scan_challenge',device_id:id(1),request_id:id(2),kind:'enrollment',actor_id:id(99)};
function fixture(role='owner',enabled=true,issue=true){const calls=[];const handler=createEndpoint({origin,enabled,service:{},authenticate:async()=>({id:id(3),role,active:true}),issueChallenge:async x=>{calls.push(x);return issue?id(4):null}});return {calls,request:async (patch={},headers={})=>handler(new Request(origin,{method:'POST',headers:{origin,authorization:'Bearer fixture','content-type':'application/json',...headers},body:JSON.stringify({...body,...patch})}))}}
test('challenge bound to server identity, correct source',async()=>{const f=fixture();const r=await f.request();assert.equal(r.status,200);assert.equal((await r.json()).source,'kumon_download');assert.equal(f.calls[0].actor_id,id(3))});
test('assistant and instructor banking rejected before issuing',async()=>{for(const role of ['assistant','instructor']){const f=fixture(role);assert.equal((await f.request({kind:'direct_debit'})).status,403);assert.equal(f.calls.length,0)}});
test('disabled endpoint and origin fail closed',async()=>{const f=fixture('owner',false);assert.equal((await f.request()).status,503);assert.equal((await f.request({}, {origin:'https://wrong.example'})).status,403);assert.equal(f.calls.length,0)});
test('unregistered device cannot obtain nonce',async()=>assert.equal((await fixture('owner',true,false).request()).status,403));
test('invalid request and inherited property rejected',async()=>{const f=fixture();assert.equal((await f.request({kind:'toString'})).status,403);assert.equal((await f.request({request_id:'bad'})).status,403);assert.equal(f.calls.length,0)});
