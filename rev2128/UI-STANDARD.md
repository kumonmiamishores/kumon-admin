# eKMS UI contract — Rev21.28 (development standard, not released)

## Invariant navigation
Every authenticated standard screen uses the same shell: existing global header and four main modules plus quick Check In; acceptance notice; centered module title; persistent secondary navigation; centered worksheet title only for nested destinations (avoid duplicate titles); contextual actions; source timestamp/stats; filters; table or form; feedback. Standard panels share typography, spacing, tab states and buttons. Full-screen monitor is an intentional exception. Authentication/MFA is an intentional security boundary.
Main module selection is the current workflow context. A cross-link to a shared worksheet retains its launching context and correct return target; no forced switch to unrelated module. Keep selections/scroll on return when safe. Do not duplicate worksheet data or business logic.
Tabs navigate sibling pages; status/role filters are visually separate compact controls with counts. One active tab, white active / lavender inactive, consistent keyboard focus and accessible current state. No secondary nav replaced by a single Back button. Breadcrumb/Back sits separately, not in tab row. Toolbar actions right aligned; filters left aligned, search first, labels adjacent; date drives statistics below it. Tables use common header, row density, loading/empty/error states, sticky header where useful. No unnecessary enclosing cards or duplicate title bars. Existing approval safeguards and read-only restrictions unchanged.
Responsive: horizontal scroll for dense tables and tab bars, preserve labels and action access, no viewport overflow; mobile-specific layouts deferred. No invented counts, stale evidence clearly identified.

## Live walkthrough (Rev21.27 authenticated owner session)
- Attendance: Check In, Instructor Monitor, Attendance Board: title position differs; subnav visible.
- Student Administration: Directory, K-SIS, New Enrollment, Enrollments in Progress, Inventory: nav shrinks for enrollment, inventory and K-SIS. K-SIS reopened via main module instead of directory when returning. Duplicate headings on enrollments in progress.
- Tuition: all ten menu destinations opened; no persistent sibling navigation except local batch transaction/exception tabs. Enrollment & Tuition Changes shows Back to K-SIS from Tuition. Accounting reconciliation security reader requires administrator access.
- To-Do: Audits hub and all seven destinations opened. Student & Family / historical share worksheet, K-SIS and inventory use different reduced nav, recurring / deposit / enrollment documents lack consistent parent navigation; deposit reader has administrator access boundary. Do not bypass it.
- No records updated, no payment initiated. Inner authenticated reader behind MFA not inspected.

## Proposed stable route taxonomy
Attendance: Check In | Instructor Monitor | Attendance Board.
Student Administration: Student Directory | K-SIS Reconciliation | New Enrollment | Enrollments in Progress | Center Inventory & Loans. Student detail nested under Directory; Documents & Authorizations within detail, enrollment workflow and To-Do cross-links.
Tuition: Overview | Student Accounts | Billing & Payments | Accounting. Billing workspace: Make a Payment | Batch Payments | Receipt Register | Recurring Billing — Family Review | Billing Calendar & Invoice Review. Accounting: Enrollment & Tuition Changes | Accounting Reconciliation | Reports | Administrator QuickBooks Review. Grouped tertiary tabs only where needed, same component style.
To-Do List: Tasks | Audits. Tasks role filters All / Instructor / Assistant / Accounting with counts. Audit overview remains compact; seven audit worksheets keep To-Do/Audits context and visible return to overview; no duplication of K-SIS or inventory underlying data. 
These are proposed structural corrections, not live changes.

## Release gate
For every named route: test entry from its module, correct active parent and sibling tabs, correct return path (including shared links), consistent title/control ordering, loading/empty/error states, keyboard navigation, desktop and narrow viewport. Test roles Owner/Instructor/Assistant/Accounting and unauthorized states. Test no regression to check-in/finish/departure, K-SIS saved comparison, billing audit confirmed records/evidence and draft-only enrollment/payment. Do not publish until authenticated regression and design approval. No production migration or QBO/Clover write involved.
