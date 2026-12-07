import test from 'node:test';import assert from 'node:assert/strict';import {currentPermission,contactPermissions,permissionTone} from './documents.mjs';
const today='2026-12-06';const e=(id,state,extra={})=>({id,permission:'pickup',contact_id:'c1',effective_on:'2026-12-01',state,...extra});
test('missing is not granted',()=>assert.equal(currentPermission([],'pickup','c1',today).state,'not_on_file'));
test('latest revocation wins',()=>assert.equal(currentPermission([e(1,'granted'),e(2,'revoked')],'pickup','c1',today).state,'revoked'));
test('expired does not fall back to older grant',()=>assert.equal(currentPermission([e(1,'granted'),e(2,'granted',{expires_on:'2026-12-05'})],'pickup','c1',today).state,'expired'));
test('future grant is not active',()=>assert.equal(currentPermission([e(1,'suspended'),e(2,'granted',{effective_on:'2026-12-07'})],'pickup','c1',today).state,'suspended'));
test('different contacts are isolated',()=>assert.equal(currentPermission([e(1,'granted')],'pickup','c2',today).state,'not_on_file'));
test('corporate and center media distinct',()=>assert.equal(currentPermission([e(1,'granted',{permission:'corporate_media',contact_id:null})],'center_photo',null,today).state,'not_on_file'));
test('pickup does not grant other rights',()=>assert.deepEqual(contactPermissions([e(1,'granted')],'c1',today).map(x=>x.state),['granted','not_on_file','not_on_file','not_on_file']));
test('suspension red',()=>assert.equal(permissionTone('suspended'),'red'));

test('optional decline resolved visually; operational decline distinct',()=>{assert.equal(permissionTone('declined','optional'),'gray');assert.equal(permissionTone('declined','operational'),'red');});
test('malformed or ambiguous authorization evidence never falls back to a grant',()=>{for(const bad of [e(2,'revoked',{effective_on:'2026-02-30'}),e(2,'unknown'),e(2,'granted',{expires_on:'2025-01-01'}),e(1,'revoked'),e(Number.MAX_SAFE_INTEGER+1,'revoked')])assert.equal(currentPermission([e(1,'granted'),bad],'pickup','c1',today).state,'review_required');assert.equal(currentPermission(null,'pickup','c1',today).state,'review_required');assert.equal(permissionTone('review_required'),'amber')});
test('large exact string event identifiers are ordered without numeric rounding',()=>{assert.equal(currentPermission([e('9007199254740992','granted'),e('9007199254740993','revoked')],'pickup','c1',today).state,'revoked')});
