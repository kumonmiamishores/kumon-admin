import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('./documents.sql',import.meta.url),'utf8');
test('document RPC rejects all actions except list before parsing student identifier',()=>{
 const guard=sql.indexOf("if p_action is distinct from 'list' then raise exception");
 assert.ok(guard>0&&guard<sql.indexOf("v_student:="));
 assert.doesNotMatch(sql,/elsif p_action='(?:register|event)'/);
 assert.doesNotMatch(sql,/insert into ekms_documents\.(?:documents|student_documents|authorization_events)/i);
});
test('private bucket has read policy only and no client upload grant',()=>{
 assert.match(sql,/values\('ekms-student-documents','ekms-student-documents',false/);
 assert.doesNotMatch(sql,/create policy[^;]*for (?:insert|update|delete|all)/i);
 assert.match(sql,/revoke all on all tables in schema ekms_documents from public,anon,authenticated/);
});
