# Slide Deck Outline (12 Slides)

1. **Title & Problem Statement**
   - Road construction contractors face delayed IPC bills, uninspected RFIs, pending GAD drawings, and ROW land hindrances.
   - Manual tracking lacks working-day precision, pauses, and guaranteed escalation when officers do not log in.

2. **System Architecture (No Docker, Multi-Process)**
   - React 18 + Vite UI <-> NestJS REST API (`:3000`) <-> PostgreSQL 15.
   - Independent Scheduler OS Process (`npm run scheduler`) sharing PostgreSQL state.
   - Injectable `ClockService` enforced across all modules via automated AST/grep test.

3. **Data Model & Snapshot Isolation**
   - ER highlights: `grievances` snapshots `l1/l2/l3_officer_id` at creation so routing table edits only affect new grievances.
   - Separate `internal_notes` and `internal_attachments` tables isolate confidential officer records.

4. **Working-Day Calculator (IST Pure Functions)**
   - UTC storage, explicit `Asia/Kolkata` (`UTC+05:30`) conversion.
   - Skips Sundays, 2nd & 4th Saturdays, and DB holidays; retains 1st/3rd/5th Saturdays.
   - After-18:00 IST cutoff shifts effective start to next working day 09:30 IST.
   - Documented Day-0 -> end-of-Day-N convention, verified by 99 pure unit tests.

5. **Pause-Clock Ledger**
   - `AwaitingContractor` writes `(paused_at, resumed_at=NULL)` and excludes the grievance from escalation.
   - Contractor reply computes `workingDaysBetween`, shifts `current_deadline`, and preserves immutable `original_deadline`.

6. **Exactly-Once Escalation Safety**
   - Two-layer defense: transaction-level `SELECT ... FOR UPDATE SKIP LOCKED` + DB `UNIQUE(grievance_id, to_level)`.
   - Survives server/scheduler restarts by scanning PostgreSQL state immediately on boot.
   - Proven live via concurrent scheduler tests and the S3 Proof Panel.

7. **Privacy, Leak-Proof Serialization & Canary Testing**
   - Contractor queries cannot join `internal_notes` or `internal_attachments`.
   - Role-aware whitelist serializer + `404` on cross-company or internal-ID guessing.
   - Automated `CANARY-INTERNAL-xyz` test scans every route, export, notification, and audit view.

8. **All 4 Variants Implemented (A, B, C, D)**
   - **A**: `> ₹25,00,000` fast-tracks directly to L2 (boundary tested at ₹25,00,000).
   - **B**: `09:30–18:00 IST` working-hours calculator + live countdown.
   - **C**: 1 standard reopen; 2nd dispute routes to L3 with 3-day SLA; 3rd rejected.
   - **D**: Leave calendar with fallback chain & acting-officer chip.

9. **Standout Engineering Features (S1–S10)**
   - **S1** Day-by-day Deadline Explainer, **S2** Dry-run Escalation Simulator, **S3** Live "Prove It" Panel.
   - **S5** SHA-256 Tamper-Evident Audit Chain + DB append-only trigger, **S6** Time-Machine Replay Slider.
   - **S7** Holiday Impact Preview, **S8** SLA Risk Radar, **S9** Working Calendar, **S10** Dispute-Ready Evidence Pack PDF.

10. **Automated Test Suite (`npm test`)**
    - 9 Jest suites, 130 passing tests running against dedicated `rodic_grievance_test` DB.
    - Covers exact acceptance scenario, concurrency, canary leak scan, hash-chain tamper detection, clock discipline, and all variants.

11. **Live Demo Walkthrough**
    - Acceptance scenario via Test Clock -> Pause/Resume -> Multi-tier Escalation & Breach -> Proof Panel -> Evidence Pack PDF.

12. **Engineering Trade-offs & Future Work**
    - PostgreSQL row locking + unique constraints vs distributed Redis locks (simpler, transactional, zero extra infra).
    - Separate internal tables vs row-level security flags (prevents accidental `SELECT *` leaks).
    - Future: Email/SMS SMTP gateway adapter for `notifications_outbox`, Excel register export, Hindi localization.
