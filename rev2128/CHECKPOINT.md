# Rev21.28 consolidated development checkpoint — 2026-12-06
Controlling reference: Master Development & Continuity Rev23 §9. Not released, not operationally accepted.

Base: main daef2afc2dbbe8a2977b09947c624666d0c3fcc1; HTML blob cf7c02a1a530c77f7c77192e0f83e60eea7775a2. Candidate source recovered from rev21.28-documents-authorizations-candidate (head 6bcf049d55e9647cc4dc3484437b8711a9a0e256). Main is three commits ahead of its fork; candidate eight commits ahead. Keep main and historical pages intact. Original candidate kept intact. Main tree contains all existing PDF, OCR, billing and enrollment dependencies.

Reconstruct the working HTML in repository root, without modifying acceptance source:
```sh
test "$(git hash-object integrated-audit-rev2127-acceptance.html)" = cf7c02a1a530c77f7c77192e0f83e60eea7775a2
patch -o integrated-audit-rev2128-development.html integrated-audit-rev2127-acceptance.html < rev2128/integration.patch
test "$(git hash-object integrated-audit-rev2128-development.html)" = 472d55be09ec94478bf213399e6d96f32e1707bd
node --test rev2128/*.test.mjs
node rev2128/smoke.cjs
```

Completed first implementation pass: shared route shell using recovered navigation taxonomy, audit hub worksheet context, K-SIS/inventory audit return, direct financial-review return, enrollment sibling tabs, document record tab with draft catalog/read-only evidence and local scanner staging. Per-row selection intent retained in session memory; stale tokens require refresh and changed fingerprint requires review. Exact-row invoice response cache only; not shared cross-student token cache. Optional decline neutral. Existing document SQL retained and not deployed; new intake staging is local only and cannot upload. No operational permissions become granted.

Evidence: exact baseline and seven candidate hashes verified; 12 targeted Node tests passed; inline script parses; no duplicate HTML IDs. Chromium launch failed because wrapper points to absent /usr/lib/chromium/chromium. Browser smoke tests retained but not passed. Full route origin/back, draft persistence and responsive visual verification remain mandatory. No production backend connection or authenticated testing performed; deployed functions and migration register not verified. No records changed. 

Outstanding: finish and validate all UI shell routes and role boundaries; complete family-shared bounded evidence retrieval/discovery and token refresh cases; recurring/deposit source counts and enrollment comparisons; secure document permission workflow (verified signer authority, multi-student family requests, backend-owned registration and orphan retry, restricted finance bucket, assistant staging, immutable history, approved form prefill). No issuance or financial-sensitive storage until approved. Preserve existing operational pickup, enrollment draft and billing controls; no live payment, QBO write, or production migration. Do not publish this branch without explicit design and release authorization.
