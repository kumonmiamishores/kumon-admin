# Windows 11 workstation — Miami Shores controlled setup
Confirmed by owner December 7, 2026. Candidate only; no confidential PDFs until operational approval.
## Preparation
1. Use the designated Windows 11 account; verify encrypted local volume, restricted user access, no cloud synchronization or shared network access. Run prepare-windows11.ps1 locally in review mode (no -Create): it fails closed if BitLocker cannot be verified. If Windows edition/permissions prevent verification, owner IT must verify encryption independently; do not bypass. Review script and run with -Create only on the actual designated workstation. No administrator elevation requested; local Administrators and SYSTEM retain OS access. Existing folders are never modified.
2. Use Brother's installed scanner software to scan directly to the local Brother folder, PDF 300 DPI, whole document in one file. Plustek ePhoto saves completed PDF in Plustek folder; disable photo-enhancement effects on signed forms. Kumon portal downloads go into Kumon. Do not save banking documents in shared folders. Tera remains a barcode device.
3. Verify approved current Python and ClamAV installation, signature update/freshness and exact-byte scan behavior. Use the existing station CLI; no automatic downloads, antivirus exclusions or disabling endpoint protection. Create encrypted key under StationKeys, public JWK only for owner provisioning. Keep challenges and results in separate folders. Device registration and server endpoint acceptance are independent prerequisites.
## Physical acceptance tests (synthetic only)
- Brother: single page, 2-page PDF, scan cancellation, implicit partial file, correct destination, PDF preview and correct page count.
- Plustek: individual signed-form mock-up, multipage grouping, no visual enhancement, correct destination.
- Kumon: synthetic PDF representing a portal download; never extract real enrollment data for testing.
- Source mismatch, malformed/oversize, active-content and linked-path rejection; actual malware engine safe test signature (use EICAR official test procedure), stale signature database, unavailable engine; no upload on any failure.
- Exact bytes scan, signed challenge, wrong station and replay rejected; authorized owner/instructor upload and retrieve synthetic documents; assistant denied; banking owner-only, correct assignment, immutable original, audit history, cleanup verified.
- No live student records, bank information or genuine signatures. Do not activate production upload until all tests are accepted. No B21 dependency.
