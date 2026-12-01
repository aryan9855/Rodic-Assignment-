# Contractor Grievance Redressal System (NH-66 Road Project)

Production-quality full-stack application for tracking road project contractor grievances with **IST working-day SLA calculation**, **pause-clock ledger**, **automatic multi-level escalation**, **strict contractor privacy isolation**, and **tamper-evident SHA-256 audit logging**.

**All 4 Variants Implemented:**
- **Variant A**: Grievances with `amount_inr > 25,00,000` (₹25 Lakh) skip Level 1 and route directly to Level 2. Exactly ₹25,00,000 stays at Level 1.
- **Variant B**: Working-hours SLA engine (`09:30–18:00 IST`, `8.5 hours/day`), pause tracking in working hours, and live `"Xh Ym of working time left"` countdown.
- **Variant C**: Standard reopen allowed once (`reopen_count = 1`); a second dispute auto-escalates directly to Level 3 (Chief Engineer) with a 3-working-day deadline; a third reopen is rejected.
- **Variant D**: Officer leave table with automatic acting-officer assignment (supports multi-hop fallback chains) and dual-name history (`Assigned to X (on leave) -> Y acting`).

---

## 1. Prerequisites & Pinned Versions (No Docker)

- **Node.js**: `>= 20.0.0` (tested on `v22.14.0`)
- **PostgreSQL**: `>= 15.0` (tested on PostgreSQL `15.6`, requires `pg_trgm` and `uuid-ossp` contrib extensions, included in standard installers)
- **Make** (optional, for `make setup` / `make run`)

### Installing Node.js & PostgreSQL

- **Windows**:
  - Node.js: Download LTS from <https://nodejs.org> or `winget install OpenJS.NodeJS.LTS`
  - PostgreSQL 15: `winget install PostgreSQL.PostgreSQL.15` (or EnterpriseDB installer). Ensure service `postgresql-x64-15` is running and `postgres` user password matches `.env`.
- **macOS (Homebrew)**:
  - `brew install node@20 postgresql@15`
  - `brew services start postgresql@15`
  - `createuser -s postgres` (if needed)
- **Linux (Ubuntu/Debian)**:
  - Install Node 20 via NodeSource (`curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs`)
  - `sudo apt-get install -y postgresql postgresql-contrib`
  - `sudo systemctl start postgresql`
  - `sudo -u postgres psql -c "ALTER USER postgres WITH PASSWORD 'postgres';"`

---

## 2. Quick Start (One Command)

```bash
# 1. Copy env if customizing connection string (setup also auto-creates .env from .env.example)
cp .env.example .env

# 2. Install deps, create DBs, run migrations & idempotent seeds
npm run setup        # or: make setup

# 3. Verify environment (also runs automatically before npm start)
npm run check-env

# 4. Launch Backend (:3000), Standalone Scheduler Process, and Frontend (:5173)
npm start            # or: make run
```

### Other Commands
- `npm run scheduler` — Run the scheduler as an independent OS process (start two terminals to test concurrency).
- `npm run reset` — Drop, recreate, migrate, and re-seed the development database.
- `npm test` — Automatically ensures the separate `rodic_grievance_test` database exists, migrates, seeds, and runs all Jest unit & integration test suites (`--runInBand`).

---

## 3. Demo Credentials

| Role | Email | Password | Scope |
|------|-------|----------|-------|
| **Admin** | `admin@rodic.in` | `Admin@123` | Full configuration, test clock, simulator, proof panel, audit |
| **Contractor (RoadCo)** | `contractor1@roadco.in` | `Road@123` | Company `ROADCO` grievances only |
| **Contractor (BuildFast)** | `contractor2@buildfast.in` | `Build@123` | Company `BUILDFAST` grievances only |
| **Contractor (InfraPlus)** | `contractor3@infraplus.in` | `Infra@123` | Company `INFRAPLUS` grievances only |
| **Officer L1 (PKG1)** | `l1a@rodic.in` | `Officer@123` | Package Engineer (PKG1) |
| **Officer L1 (PKG2)** | `l1b@rodic.in` | `Officer@123` | Package Engineer (PKG2) |
| **Acting Officer L1** | `l1_alt@rodic.in` | `Officer@123` | Acting alternate when `l1a` is on leave |
| **Officer L2 (PD)** | `l2@rodic.in` | `Officer@123` | Project Director |
| **Officer L3 (CE)** | `l3@rodic.in` | `Officer@123` | Chief Engineer |

---

## 4. Architecture

```mermaid
flowchart LR
    UI["React + Vite Frontend (:5173)"] -->|"/api/* (JWT)"| API["NestJS Backend API (:3000)"]
    API -->|"Knex + UTC Pool"| PG[("PostgreSQL 15")]
    SCH["Standalone Scheduler Process\n(npm run scheduler)"] -->|"SELECT ... FOR UPDATE SKIP LOCKED"| PG
    SCH2["Optional 2nd Scheduler Process"] -->|"Rejected on Conflict (UNIQUE)"| PG
    API -->|"ClockService.now()"| CLK["test_clock table (DEV_MODE)"]
    SCH -->|"ClockService.now()"| CLK
```

### Why This Stack
- **PostgreSQL 15**: Required for `SELECT ... FOR UPDATE SKIP LOCKED`, `UNIQUE(grievance_id, to_level)` constraints, `BEFORE UPDATE OR DELETE` PL/pgSQL triggers on `audit_logs`, and `pg_trgm` trigram similarity indexing.
- **NestJS (TypeScript)**: Clean modular DI container making `ClockService` injection uniform across controllers, services, and the standalone `NestFactory.createApplicationContext` scheduler process.
- **React 18 + Vite + Tailwind CSS**: Fast, type-safe UI with role-aware routes and zero external UI bloat.

---

## 5. Data Model (ER Diagram)

```mermaid
erDiagram
    companies ||--o{ users : employs
    companies ||--o{ grievances : raises
    packages ||--o{ routing_rules : configures
    categories ||--o{ routing_rules : configures
    packages ||--o{ grievances : belongs_to
    categories ||--o{ grievances : categorizes
    users ||--o{ leave_records : takes
    grievances ||--o{ pause_ledger : pauses
    grievances ||--o{ escalations : escalates
    grievances ||--o{ internal_notes : has_private
    grievances ||--o{ internal_attachments : has_private
    grievances ||--o{ grievance_comments : has_public
    grievances ||--o{ attachments : has_public
    grievances ||--o{ notifications_outbox : triggers
```

---

## 6. Working-Day Rules & Counting Convention

1. **Timezone Discipline**: PostgreSQL sessions are set to `UTC`. All timestamps are stored as `TIMESTAMPTZ` in UTC. Every working-day, after-hours, and calendar computation converts to **IST (`Asia/Kolkata`, UTC+05:30)** explicitly in `backend/src/working-day/calculator.ts` — never relying on OS timezone or locale.
2. **Working Days**:
   - **Mon–Fri**: Working unless listed in `holidays`.
   - **1st, 3rd, 5th Saturday**: Working unless listed in `holidays`.
   - **2nd & 4th Saturday**: Always non-working.
   - **Sunday**: Always non-working.
3. **After-18:00 IST Cutoff (`effectiveStart`)**:
   - Submissions at or before `18:00 IST` start counting on the submission day (`Day 0`).
   - Submissions strictly after `18:00 IST` (`18:01+`) shift `effective_start` to `09:30 IST` on the next working day (`Day 0`).
4. **Counting Convention (`addWorkingDays`)**:
   - **Start day = Day 0** (not counted toward SLA).
   - **Deadline = End of Day N (`23:59:59.999 IST`)**.
   - Example: Effective start Friday `17:00 IST` with next Monday a holiday and Saturday being 1st Saturday (`working`):
     - Day 0: Friday
     - Day 1: Saturday (1st Sat)
     - Skipped: Sunday
     - Skipped: Monday (Holiday)
     - Day 2: Tuesday (`23:59:59.999 IST` = L1 Ack Deadline)
     - Day 7: Next Monday (`23:59:59.999 IST` = L1 Resolve Deadline)
5. **SLA Targets**:
   - L1 Ack: `2` working days; L1 Resolve: `7` working days (`current_deadline` tracks L1 Resolve).
   - L2 Resolve: `5` working days from escalation time.
   - L3 Resolve: `5` working days from escalation time.
   - Auto-close: `10` working days after `Resolved` with no contractor reply.
   - Reopen window: `10` working days after `Resolved`.

---

## 7. State Machine

| From | To | Allowed Roles | Side Effects |
|------|----|---------------|--------------|
| `Submitted` | `Acknowledged` | `OFFICER_L1..L3`, `ADMIN` | Records `acknowledged_at` |
| `Acknowledged` | `UnderReview` | `OFFICER_L1..L3`, `ADMIN` | Begins investigation |
| `UnderReview` | `AwaitingContractor` | `OFFICER_L1..L3`, `ADMIN` | Inserts open `pause_ledger` row; excludes from escalation |
| `UnderReview` | `Resolved` | `OFFICER_L1..L3`, `ADMIN` | Requires `resolution_reply`; starts 10-working-day auto-close clock |
| `AwaitingContractor` | `UnderReview` | `CONTRACTOR`, `ADMIN` | Closes `pause_ledger`, computes `working_days_paused`, shifts `current_deadline` forward |
| `Resolved` | `Closed` | `CONTRACTOR`, `ADMIN` | Records `closed_at` |
| `Resolved` | `Reopened` | `CONTRACTOR`, `ADMIN` | Within 10 working days. 1st -> `UnderReview` (`reopen_count=1`); 2nd -> Level 3, 3 working days (`reopen_count=2`); 3rd -> rejected |
| `Reopened` | `Acknowledged` / `UnderReview` | `OFFICER_L1..L3`, `ADMIN` | Resumes review |

---

## 8. Pause Logic & Escalation Idempotency

- **Pause Ledger**: Moving to `AwaitingContractor` inserts `(grievance_id, paused_at, resumed_at=NULL)`. While in `AwaitingContractor`, the scheduler explicitly excludes the grievance (`WHERE status NOT IN ('Closed', 'Breached', 'Resolved', 'AwaitingContractor')`). When the contractor replies, `workingDaysBetween(paused_at, now, holidays)` is added to `current_deadline` via `addWorkingDays`, while `original_deadline` remains immutable.
- **Exactly-Once Escalation**:
  1. **Row-level lock**: Scheduler acquires overdue candidates inside a DB transaction using `SELECT ... FOR UPDATE SKIP LOCKED`. A second concurrent scheduler skips any row currently locked by the first.
  2. **DB Unique Constraint**: `escalations` has `UNIQUE(grievance_id, to_level)`. Even if two processes attempt an insert, PostgreSQL rejects duplicates (`ON CONFLICT (grievance_id, to_level) DO NOTHING` / `23505`).
  3. **Restart Survival**: All deadlines and escalation states reside in PostgreSQL. On boot, `scheduler.main.ts` immediately runs an escalation scan to catch any deadlines that passed while offline.

---

## 9. Privacy, Test Clock & Audit Hash Chain

- **Private Notes & Attachments Isolation**: `internal_notes` and `internal_attachments` live in dedicated tables never joined by contractor list, detail, search, notification, or PDF export queries. All contractor responses pass through a whitelist serializer (`GrievancesService.serialize`). Direct ID requests (`/api/grievances/:id/internal-notes`, `/api/internal-notes/:noteId`, `/api/internal-attachments/:attId`) and cross-company grievance IDs return `404 Not Found`.
- **Central Injectable Clock (`ClockService`)**: All time reads go through `ClockService.now()`. An automated test (`clock-discipline.spec.ts`) scans `backend/src/` to enforce zero direct `Date.now()` or `new Date()` calls outside `clock.service.ts`. In `DEV_MODE=true`, `test_clock` persists overridden timestamps in PostgreSQL across restarts; when `DEV_MODE` is off, `/api/dev/clock/*` mutations and `/api/admin/prove-it` return `403/400`.
- **Audit Hash Chain (S5)**: Every `audit_logs` insert acquires a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock`), reads the previous `row_hash`, and computes `SHA-256(prev_hash|entity_type|entity_id|action|canonical_old|canonical_new|performed_by|performed_at_iso)`. A PostgreSQL `BEFORE UPDATE OR DELETE` trigger (`audit_logs_no_modify`) rejects mutations at the DB level.

---

## 10. Standout Features (S1–S11)

| ID | Feature | Endpoint | Reuses |
|----|---------|----------|--------|
| **S1** | Deadline Explainer ("Why this date?") | `GET /api/grievances/:id/deadline-explain` | `explainDeadline()` in calculator + `pause_ledger` + `holidays` |
| **S2** | Escalation Simulator (Dry Run) | `POST /api/admin/simulate` | `EscalationService` rules + `addWorkingDays()` (0 DB writes) |
| **S3** | Live Proof Panel ("Prove it") | `POST /api/admin/prove-it` | `EscalationService`, `ClockService`, canary scan |
| **S4** | Leak-Proof Guard + Canary Scan | `canary-leak.spec.ts` + `security_self_check` | Role whitelist serializer + isolated internal tables |
| **S5** | Tamper-Evident Audit Chain | `GET /api/admin/audit/verify` | Canonical SHA-256 chain + DB append-only trigger |
| **S6** | Time-Machine Replay | `GET /api/grievances/:id/as-on?time=...` | Replays `audit_logs` up to target timestamp |
| **S7** | Holiday Impact Preview | `GET /api/admin/holidays/preview` | `isWorkingDay()` + `addWorkingDays()` before DB write |
| **S8** | SLA Risk Radar | `GET /api/grievances`, `GET /api/dashboard` | `workingDaysBetween(clock.now(), current_deadline)` |
| **S9** | Working Calendar View | `GET /api/calendar?year=&month=` | `isWorkingDay()`, `nthSaturday()`, `holidays` |
| **S10** | Evidence Pack & Ack Letter PDFs | `GET /api/grievances/:id/export/pdf` & `/acknowledgement-letter` | Public timeline, S1 breakdown, S5 audit verification code |
| **S11** | Variant-Specific Extras | UI + Grievance Serializer | Fast-tracked badge (A), Working-hours countdown (B), Reopen limit dialog (C), Acting-officer chip & leave table (D) |

---

## 11. API Reference

- `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/grievances`, `POST /api/grievances`, `GET /api/grievances/check-duplicates`
- `GET /api/grievances/:id`, `PATCH /api/grievances/:id/status`
- `POST /api/grievances/:id/attachments`, `GET /api/grievances/:id/attachments/:attId`
- `GET/POST /api/grievances/:id/internal-notes`, `GET/POST /api/grievances/:id/internal-attachments`
- `GET /api/grievances/:id/deadline-explain`, `GET /api/grievances/:id/as-on`, `GET /api/grievances/:id/audit`
- `GET /api/grievances/:id/export/pdf`, `GET /api/grievances/:id/acknowledgement-letter`
- `GET /api/dashboard`, `GET /api/calendar`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `GET /api/lookups/packages`, `GET /api/lookups/categories`, `GET /api/lookups/holidays`
- `GET /api/dev/clock`, `POST /api/dev/clock/set`, `POST /api/dev/clock/advance`, `POST /api/dev/clock/reset`
- `POST /api/admin/simulate`, `POST /api/admin/prove-it`
- `GET /api/admin/holidays/preview`, `GET/POST /api/admin/holidays`, `DELETE /api/admin/holidays/:id`
- `GET /api/admin/audit`, `GET /api/admin/audit/verify`
- `GET/POST /api/admin/routing`, `GET/POST /api/admin/leave`, `GET/POST /api/admin/users`, `GET/POST /api/admin/packages`

---

## 12. Assumptions & Design Choices

1. **Both Day-based & Hour-based SLA (Variant B)**: Core deadline targets (`2` ack / `7` resolve / `5` L2 / `5` L3) use the documented `Day 0 -> end of Day N (23:59:59 IST)` rule so the exact acceptance scenario holds deterministically, while `calculator.ts` provides `addWorkingHours`/`workingHoursBetween` (`09:30–18:00 IST`, `8.5h/day`), `pause_ledger` tracks both `working_days_paused` and `working_hours_paused`, and the UI displays the live Variant B working-hours countdown.
2. **Escalation Anchor**: L1 escalation is evaluated against `l1_resolve_deadline` (7 working days). `l1_ack_deadline` (2 working days) is computed, stored, and shown in the UI and evidence pack.
3. **Holiday Impact Shifts**: Adding a working-day holiday shifts all open grievances whose `current_deadline` is on or after that holiday by 1 working day (previewed in S7).
4. **Duplicate Detection**: Uses PostgreSQL `pg_trgm` `similarity(subject, query) >= 0.4` scoped to the same `company_id`, `package_id`, and `category_id` within the last 30 days.
5. **Local File Storage**: Uploaded attachments are stored under `uploads/` (gitignored) with sanitized filenames.

---

## 13. Troubleshooting

- **PostgreSQL not running**: Run `npm run check-env`. On Windows start the `postgresql-x64-15` service; on Linux `sudo systemctl start postgresql`; on Mac `brew services start postgresql@15`.
- **Wrong password / connection refused**: Verify `DATABASE_URL` and `DATABASE_URL_TEST` in `.env` match your local Postgres username, password, and port (`5432` default).
- **Port 3000 or 5173 in use**: Change `PORT` in `.env` or terminate the process holding the port (`netstat -ano | findstr :3000` on Windows, `lsof -i :3000` on Mac/Linux).
- **Tests fail after schema edit**: Run `npm run reset` and `npm test` (the test runner automatically migrates and re-seeds `rodic_grievance_test`).

---

## 14. Production Deployment Guide

### Step 1: Provision PostgreSQL 15+
Create the production database (with `pg_trgm` and `uuid-ossp` permissions) and enable TLS if on a remote host.

### Step 2: Configure Production `.env`
Copy `.env.example` to `.env` on the server and set:
```env
DATABASE_URL=postgresql://<user>:<strong-password>@<db-host>:5432/rodic_grievance
DATABASE_SSL=true
JWT_SECRET=<64-char-random-hex-from-crypto.randomBytes(48)>
NODE_ENV=production
DEV_MODE=false
PORT=3000
FRONTEND_URL=https://grievance.your-domain.in
UPLOAD_DIR=/var/data/rodic-uploads
```

### Step 3: Install, Build & Migrate
```bash
npm ci
npm run build        # compiles backend -> backend/dist and frontend -> frontend/dist
npm run check-env    # verifies Node >= 20, Postgres, DB, migrations, JWT_SECRET, DEV_MODE=false
npm run migrate      # runs compiled JS migrations (no ts-node needed)
# Optional (only for initial demo data; change all passwords immediately after):
# npm run seed
```

### Step 4: Run Backend & Scheduler Processes
The compiled backend (`backend/dist/src/main.js`) serves both `/api/*` and the compiled React SPA (`frontend/dist/`), and the standalone scheduler (`backend/dist/src/scheduler/scheduler.main.js`) runs as a separate OS process:
```bash
npm run start:prod
```
Or run them as two separate managed services (`systemd` / `pm2`):
- **API service**: `npm run start:prod:backend`
- **Scheduler service**: `npm run start:prod:scheduler`

### Step 5: Reverse Proxy (TLS) & Health Check
Terminate HTTPS in Nginx/Caddy and proxy to `http://127.0.0.1:3000`, pointing health checks to `GET /api/health` (`200 OK` with `{ "status": "ok", "db": "connected" }`).

#   R o d i c - A s s i g n m e n t -  
 