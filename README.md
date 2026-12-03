# Şirket İçi Devam Takibi ve Görev Yönetimi Sistemi

*(In-House Attendance Tracking and Task Management System)*

Decoupled full-stack monorepo (`backend/` + `frontend/`, no Docker) implementing all 14 business rules (**`İK-01`–`İK-14`**) and 10 use cases (**`UC-01`–`UC-10`**) with PostgreSQL + Prisma ORM, Express + TypeScript, and Next.js App Router + Tailwind CSS.

The original university Java OOP reference codebase and Vize design documents are preserved under `java-reference/` and `docs/`.

---

## 1. Tech Stack & Architecture / Teknolojiler ve Mimari

- **Backend (`backend/`, Port `5000`):** Node.js (`>= 20`), Express `4.21`, TypeScript `5.8`, Prisma ORM `6.10`, PostgreSQL (`>= 14`), `jsonwebtoken`, `bcryptjs`, `zod`
- **Frontend (`frontend/`, Port `3000`):** Next.js `15.3` (App Router), React `19`, TypeScript `5.8`, Tailwind CSS `3.4`, `lucide-react`, `gsap`

```text
sirket-ici-devam-ve-gorev-sistemi/
├── backend/                  # Node.js + Express + TypeScript + Prisma ORM (Port 5000)
│   ├── prisma/
│   │   ├── schema.prisma     # 9 Enums + 11 Models (PostgreSQL)
│   │   └── seed.ts           # Idempotent demo dataset (Europe/Istanbul defaults)
│   ├── scripts/
│   │   └── verify-all.ts     # 87 automated end-to-end integration tests
│   └── src/
│       ├── config/           # Prisma client instance
│       ├── domain/           # Domain entities & business rule validators (İK-01..İK-14)
│       ├── middlewares/      # JWT auth, RBAC guards, structured İK error handler
│       ├── controllers/      # Auth, Attendance, Leave, Task, Admin/Finance handlers
│       ├── routes/           # REST API routes under /api
│       └── server.ts         # Express app entry point
├── frontend/                 # Next.js App Router + TypeScript + Tailwind CSS (Port 3000)
│   └── src/
│       ├── app/              # /login, /dashboard, /attendance, /leaves, /tasks, /admin-finance
│       ├── components/       # AlertBanner, StatusBadge, Sidebar, Topbar
│       ├── context/          # AuthContext (JWT, notifications & active session state)
│       ├── services/         # Typed API client with SWR GET caching & invalidation (/api/*)
│       └── types/            # Domain interfaces & enums
├── java-reference/           # Preserved original Java OOP implementation
└── docs/                     # Preserved Vize diagrams and project report
```

---

## 2. Team Attribution / Ekip Görev Dağılımı

Every domain model, controller, route, middleware, service, and frontend page/component includes the responsible team member header (`Ad Soyad - Öğrenci No`):

| Team Member | Student ID | Assigned Modules & Rules |
| :--- | :--- | :--- |
| **Youssef AYOUBI** | `230404906` | `enums`, `Kullanici`, `Departman`, `Gorev`, `GorevGecmisi`, `Bildirim`, `İK-02`, `İK-11`, `İK-12`, `UC-06`, `UC-07` |
| **Ahmad Alamin** | `230404933` | `KonumServisi`, `KonumBilgisi`, `DevamKaydi`, `SistemAyarlari`, `İK-01`, `İK-03`–`İK-06`, `İK-13`, `UC-01`, `UC-02`, `UC-03`, `UC-08` |
| **Adnan Dervis** | `230404935` | `IzinTalebi`, leave creation / mandatory reason / overlap / cancellation / approval flows, `İK-08`–`İK-10`, `UC-04`, `UC-05` |
| **Mohamad BIRAHJAKLI** | `230404939` | `DevamDuzeltmeTalebi`, `IslemGecmisiLog`, `AylikMaliOzet`, `IKVeHesapSorumlusu`, `İK-07`, `İK-13`, `İK-14`, `UC-09`, `UC-10` |

---

## 3. Prerequisites / Gereksinimler

- **Node.js** `>= 20` (and `npm`)
- **PostgreSQL** `>= 14` running locally or remotely (e.g., local PostgreSQL or Neon PostgreSQL — no Docker required)

---

## 4. Environment, Setup & Run Commands / Kurulum ve Çalıştırma

### A. Backend (`backend/`)

1. Navigate to `backend` and install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Create `backend/.env` from `backend/.env.example` and configure PostgreSQL and JWT settings:
   ```env
   PORT=5000
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/sirket_devam_gorev?schema=public"
   JWT_SECRET="sirket-devam-gorev-super-gizli-anahtar-2026"
   JWT_EXPIRES_IN="12h"
   CORS_ORIGIN="http://localhost:3000"
   ```
3. Generate the Prisma client, push the schema to PostgreSQL, and seed initial demo data:
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
   *(Equivalent npm scripts: `npm run prisma:generate`, `npm run prisma:push`, `npm run prisma:seed`)*
4. Start the backend server (`http://localhost:5000`):
   ```bash
   # Development
   npm run dev

   # Production build & start
   npm run build
   npm start
   ```
5. Verify TypeScript and run the automated 87-case integration test suite:
   ```bash
   npx tsc --noEmit
   npx tsx scripts/verify-all.ts
   ```

### B. Frontend (`frontend/`)

1. Navigate to `frontend` and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Create `frontend/.env.local` from `frontend/.env.example`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000/api
   ```
3. Start or build the frontend (`http://localhost:3000`):
   ```bash
   # Development
   npm run dev

   # TypeScript check & production build
   npx tsc --noEmit
   npm run build
   npm start
   ```

---

## 5. Seeded Demo Accounts & Office Defaults / Demo Hesapları ve GPS Ayarları

- **Default Password (All Seeded Accounts):** `123456`

| Username (`kullaniciAdi`) | Email (`eposta`) | Role (`Rol`) | Active | Primary Scope |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin@sirket.com` | `SISTEM_YONETICISI` | Yes | Full RBAC, users/roles/departments, admin password resets (`UC-01`/`UC-10`), attendance correction decisions (`İK-07`), early check-in green point approvals (`İK-13`), end-of-day absent marking (`İK-06`), `SistemAyarlari`, audit logs |
| `yonetici` | `yonetici@sirket.com` | `DEPARTMAN_YONETICISI` | Yes | Department leave approvals & cancellations (`UC-05`), task creation/assignment/review (`UC-06`, `UC-08`), department attendance reports (`UC-09`) |
| `ik` | `ik@sirket.com` | `IK_HESAP_SORUMLUSU` | Yes | Company-wide attendance & payroll reporting, monthly financial summary generation & period locking (`UC-09` / `İK-14`), audit log review |
| `calisan` | `calisan@sirket.com` | `CALISAN` | Yes | GPS check-in/out (`UC-02`, `UC-03`), attendance correction requests (`İK-07`), leave creation/cancellation (`UC-04`, `UC-05`), task progress updates (`UC-07`) |
| `ik_uzmani` | `zeynep@sirket.com` | `CALISAN` | Yes | Employee in `"Insan Kaynaklari ve Finans"` department (tests cross-department task assignment block under **`İK-11`**) |
| `pasif_calisan` | `pasif@sirket.com` | `CALISAN` | No | Inactive account for testing **`İK-01`** login denial and **`İK-11`** inactive-employee task blocking |

- **Default Seeded Office Settings (`SistemAyarlari` — configurable by `SISTEM_YONETICISI`):**
  - Timezone: `Europe/Istanbul` (`İK-04`)
  - Shift Hours: `09:00` – `17:00` (`MONDAY`–`FRIDAY`)
  - Office Coordinates: Latitude `41.0082`, Longitude `28.9784`
  - Allowed Geofence Radius (`kabulYaricapiMetre`): `150` m (`İK-03`, editable in Settings)
  - Max GPS Uncertainty (`maksimumBelirsizlikMetre`): `100` m (`İK-03`)
  - Financial Rules: `yesilPuanEsikDakika = 60`, `kirmiziPuanAltDakika = 60`, `asiriGecEsikDakika = 120`, `yesilPuanPrimTutari = 500 TL`, `kirmiziPuanKesintiTutari = 100 TL`

---

## 6. Implemented Business Rules (`İK-01` – `İK-14`)

All rule violations return structured JSON `{ success: false, rule: "IK-XX", message: "..." }` with HTTP `4xx` status codes and render immediately in Turkish via `<AlertBanner>` on every page and modal:

- **`İK-01`**: Active account verification, password validation (`>= 6` chars), self-deactivation ban for `SISTEM_YONETICISI`, forgot-password notification flow (`POST /api/auth/forgot-password-request`), and admin temporary password reset (`PUT /api/admin-finance/users/:id/password`) with security notification until the user updates their password.
- **`İK-02`**: Role-Based Access Control (RBAC) across `CALISAN`, `DEPARTMAN_YONETICISI`, `IK_HESAP_SORUMLUSU`, and `SISTEM_YONETICISI` endpoints and data scoping (employees view only their own records; department managers view only their own department).
- **`İK-03`**: Haversine geofence verification and GPS signal uncertainty enforcement (`dogrulukPayi <= maksimumBelirsizlikMetre` and `mesafe + dogrulukPayi <= kabulYaricapiMetre`); out-of-range or uncertain GPS checks are rejected.
- **`İK-04`**: Server-authoritative `Europe/Istanbul` timestamping (client timestamps are ignored; check-out cannot precede check-in).
- **`İK-05`**: Single check-in and single check-out per day; check-out requires an existing daily check-in.
- **`İK-06`**: Working-day validation for end-of-day `DEVAMSIZ` marking (`POST /api/admin-finance/attendance/mark-absent`); non-working days/weekends are rejected, and active employees without check-in or approved leave are marked `DEVAMSIZ`.
- **`İK-07`**: Employees cannot directly modify attendance logs; they submit justified `DevamDuzeltmeTalebi` requests (`EKSIK_GIRIS`, `EKSIK_CIKIS`, `KONUM_HATASI`, no future date, no duplicate `BEKLIYOR`). `SISTEM_YONETICISI` evaluates with mandatory `kararGerekcesi`, recalculates points on approval, notifies the employee, and records `IslemGecmisiLog`.
- **`İK-08`**: Full-day leave validation — end date cannot precede start date, no date overlap with existing `BEKLIYOR`/`ONAYLANDI` leaves, and mandatory `aciklama` (`>= 3` characters) for `SAGLIK` (Sağlık/Rapor) and `MAZERET` leaves (`YILLIK` and `UCRETSIZ` keep `aciklama` optional).
- **`İK-09`**: Self-approval/self-evaluation ban; manager/admin leaves can only be evaluated or cancelled by another `SISTEM_YONETICISI`; rejecting a leave requires a non-empty `retGerekcesi`.
- **`İK-10`**: Pending (`BEKLIYOR`) leaves can be cancelled directly by the employee; approved (`ONAYLANDI`) leaves require authorized manager/admin approval to cancel. Approved leave days block check-in and exempt the employee from `DEVAMSIZ` / red-point penalties.
- **`İK-11`**: Tasks can only be assigned to active employees belonging to the task's target department (`DEPARTMAN_YONETICISI` is restricted to their own department; inactive or cross-department assignments are rejected).
- **`İK-12`**: Employees cannot set task status directly to `TAMAMLANDI` (must move through `DEVAM_EDIYOR` → `INCELEME_BEKLIYOR`). Only the assigned `incelemeSorumlusu` may approve (`TAMAMLANDI`) or request revision (`DUZELTME_ISTENDI` with mandatory `retGerekcesi`), with full `GorevGecmisi` audit history.
- **`İK-13`**: Server-side punctuality scoring (`<= -60` min early: `ERKEN` with candidate green point confirmed solely by `SISTEM_YONETICISI`; `60–119` min late: `GEC` + `kirmiziPuan: 1`; `>= 120` min late: `ASIRI_GEC`).
- **`İK-14`**: `IK_HESAP_SORUMLUSU` calculates and locks monthly `AylikMaliOzet` (`5` confirmed green points = 1 bonus without monthly carryover; red-point deductions; `kilitliMi = true`), preventing any retroactive modification, correction approval, early-check-in approval, or `DEVAMSIZ` insertion for locked periods.
