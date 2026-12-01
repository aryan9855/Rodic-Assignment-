# 4-Minute Live Demo Script

## Minute 0:00 – 0:45 | Environment & Multi-Process Architecture
1. Show terminal running `npm start` (Backend `:3000`, separate OS Scheduler process, Vite Frontend `:5173`).
2. Open `http://localhost:5173`, sign in as **System Admin** (`admin@rodic.in` / `Admin@123`).
3. Point out the header bar showing **Server IST** (switches to **TEST CLOCK** when an override is active) and the dashboard's enabled Variants (A, B, C, D). For a deployed demo, set `ENABLE_TEST_CLOCK=true`; keep `DEV_MODE=false` and use disposable demo data.

## Minute 0:45 – 2:15 | Exact Acceptance Scenario (Live with Test Clock)
1. Go to **Test Clock & Prove It** (`/admin/clock`). Under **Set Exact Timestamp (UTC ISO)**, keep `2026-01-02T11:30:00Z` and click **Set Time** to set **Friday 2026-01-02 17:00 IST**.
2. Switch to **Contractor (RoadCo)** (`contractor1@roadco.in`). Open **Raise Grievance**.
   - Type a subject similar to an existing IPC bill to trigger the **Duplicate Warning Dialog**, then click *Create Anyway* (or enter a new subject).
   - Note Variant A: typing `2600000` shows the live "Fast-tracked to L2" banner; reset to `500000` so it starts at L1 and submit.
3. Open the new grievance detail page and click **"Why This Date? (S1)"**:
   - Show Day 0 = Friday Jan 2, Day 1 = Sat Jan 3 (1st Sat, counted), Sunday Jan 4 skipped, Monday Jan 5 skipped (*Holiday*), Day 2 = Tuesday Jan 6 (Ack deadline), Day 7 = Tuesday Jan 13 (Resolve deadline).
4. Switch to **Officer L1** (`l1a@rodic.in`):
   - Note the **Internal Notes (Officers Only)** tab. Add an internal note (`CANARY-INTERNAL-xyz`).
   - Click **Acknowledge** -> **Move to Under Review** -> **Put on Awaiting Contractor**.
5. Jump Test Clock forward **2 working days** (`2026-01-07T11:30:00Z`).
6. As **Contractor (RoadCo)**, submit reply & resume SLA clock -> show **Original Deadline** preserved alongside shifted **Current Deadline** (+2 working days).
7. Jump Test Clock past L1 deadline -> wait 5s for the separate scheduler process to auto-escalate `L1 -> L2`. Jump past L2 -> `L2 -> L3`. Jump past L3 -> `Breached`.

## Minute 2:15 – 3:15 | Standout Features Showcase
1. **S6 Time-Machine Replay**: On the breached grievance, drag the **Time-Machine Slider** back step-by-step to show `"Showing state as on DD-MMM-YYYY HH:mm IST"` before escalation and during pause.
2. **S10 Evidence Pack PDF**: Click **Evidence Pack PDF** and show the generated PDF containing public timeline, S1 breakdown, escalation history, and SHA-256 footer verification code — with zero internal notes.
3. **S2 Simulator & S7 Holiday Impact**:
   - As Admin, open **Working Calendar (S9)**, click a future working Wednesday, enter a holiday name, click **Preview Impact** -> show `"This will move the deadline of N open grievances"` with zero DB writes until Confirm.
   - On `/admin/clock`, run **Preview Dry-Run (S2)** for a future date before applying.

## Minute 3:15 – 4:00 | Hard Guarantees ("Prove It" & Integrity)
1. On **Test Clock & Prove It** (`/admin/clock`), click all three **Prove It (S3)** buttons:
   - **Run 2 Schedulers At Once**: `PASS` — 1 escalation row, duplicate attempts rejected by `SELECT ... FOR UPDATE SKIP LOCKED` + `UNIQUE(grievance_id, to_level)`.
   - **Simulate Restart**: `PASS` — 0 duplicate escalations on boot re-scan.
   - **Security Self-Check**: `PASS` — 0 canary leaks in contractor views, notifications, or public audit trail.
2. Open **Audit & Integrity (`/admin/audit`)** and click **Verify Audit Integrity (S5)** -> `INTEGRITY VERIFIED OK`.
