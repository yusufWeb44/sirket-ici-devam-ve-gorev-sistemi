# Şirket İçi Devam Takibi ve Görev Yönetimi Sistemi

*(In-House Attendance Tracking and Task Management System)*

Decoupled full-stack monorepo (`backend/` + `frontend/`, no Docker) implementing all 14 business rules (**`IK-01`–`IK-14`**) and 10 use cases (**`UC-01`–`UC-10`**) with PostgreSQL + Prisma ORM, Express + TypeScript, and Next.js App Router + Tailwind CSS.

The original university Java OOP reference codebase and design documents are preserved under `java-reference/` and `docs/`.

---

## 1. Architecture Overview / Mimari Genel Bakış

```text
sirket-ici-devam-ve-gorev-sistemi/
├── backend/                  # Node.js + Express + TypeScript + Prisma ORM (Port 5000)
│   ├── prisma/
│   │   ├── schema.prisma     # 9 Enums + 11 Models (PostgreSQL)
│   │   └── seed.ts           # Idempotent demo dataset (TR/Istanbul defaults)
│   └── src/
│       ├── config/           # Prisma client instance
│       ├── domain/           # Domain entities & business rule validators (IK-01..IK-14)
│       ├── middlewares/      # JWT auth, RBAC guards, structured IK error handler
│       ├── controllers/      # Auth, Attendance, Leave, Task, Admin/Finance handlers
│       ├── routes/           # REST API routes under /api
│       └── server.ts         # Express app entry point
├── frontend/                 # Next.js App Router + TypeScript + Tailwind CSS (Port 3000)
│   └── src/
│       ├── app/              # /login, /dashboard, /attendance, /leaves, /tasks, /admin-finance
│       ├── components/       # AlertBanner, StatusBadge, Sidebar, Topbar
│       ├── context/          # AuthContext (JWT & active session state)
│       ├── services/         # Typed API client (/api/*)
│       └── types/            # Domain interfaces & enums
├── java-reference/           # Preserved original Java OOP implementation
└── docs/                     # Preserved Vize diagrams and project report
```

---

## 2. Team Attribution / Ekip Görev Dağılımı

Every domain model, controller, service, and frontend page includes the responsible team member header:

| Team Member | Student ID | Assigned Modules & Rules |
| :--- | :--- | :--- |
| **Youssef AYOUBI** | `230404906` | `enums`, `Kullanici`, `Departman`, `Gorev`, `GorevGecmisi`, `Bildirim`, `IK-02`, `IK-11`, `IK-12`, `UC-06`, `UC-07` |
| **Ahmad Alamin** | `230404933` | `KonumServisi`, `KonumBilgisi`, `DevamKaydi`, `SistemAyarlari`, `IK-01`, `IK-03`–`IK-06`, `IK-13`, `UC-01`, `UC-02`, `UC-03`, `UC-08` |
| **Adnan Dervis** | `230404935` | `IzinTalebi`, leave creation / overlap / cancellation / approval flows, `IK-08`–`IK-10`, `UC-04`, `UC-05` |
| **Mohamad BIRAHJAKLI** | `230404939` | `DevamDuzeltmeTalebi`, `IslemGecmisiLog`, `AylikMaliOzet`, `IKVeHesapSorumlusu`, `IK-07`, `IK-13`, `IK-14`, `UC-09`, `UC-10` |

---

## 3. Prerequisites / Gereksinimler

- **Node.js** `>= 20` (and `npm`)
- **PostgreSQL** `>= 14` running locally or remotely (no Docker required)

---

## 4. Environment & Database Setup / Kurulum (No Docker)

### A. Backend (`backend/`)

1. Navigate to `backend` and install dependencies:
   ```bash
   cd backend
   npm install
   ```
2. Create `backend/.env` from `backend/.env.example` and configure your PostgreSQL connection and JWT secret:
   ```env
   PORT=5000
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/sirket_devam_db?schema=public"
   JWT_SECRET="your-secure-random-jwt-secret"
   JWT_EXPIRES_IN="1d"
   CORS_ORIGIN="http://localhost:3000"
   ```
3. Generate the Prisma client, push the schema to PostgreSQL, and seed initial data:
   ```bash
   npm run prisma:generate
   npm run prisma:push
   npm run prisma:seed
   ```
4. Start the backend development server (http://localhost:5000):
   ```bash
   npm run dev
   ```

### B. Frontend (`frontend/`)

1. Navigate to `frontend` and install dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Create `frontend/.env.local` from `frontend/.env.example`:
   ```env
   NEXT_PUBLIC_API_URL="http://localhost:5000/api"
   ```
3. Start the frontend development server (http://localhost:3000):
   ```bash
   npm run dev
   ```

---

## 5. Seeded Demo Data & Test Coordinates / Demo Hesapları ve GPS Verisi

- **Default Password (All Seeded Accounts):** `123456`

| Username (`kullaniciAdi`) | Role (`Rol`) | Active | Notes |
| :--- | :--- | :--- | :--- |
| `admin` | `SISTEM_YONETICISI` | Yes | Full RBAC, system settings (`SistemAyarlari`), early-badge & penalty point approval |
| `yonetici` | `DEPARTMAN_YONETICISI` | Yes | Department leave approvals (`UC-05`), task assignment & review (`UC-06`, `UC-07`) |
| `ik` | `IK_HESAP_SORUMLUSU` | Yes | Attendance correction approvals (`UC-09`), payroll monthly summary & lock (`UC-10`) |
| `ik_uzmani` | `CALISAN` | Yes | Employee in "Insan Kaynaklari ve Finans" department (used to test cross-department task assignment rejection under **`IK-11`**) |
| `calisan` | `CALISAN` | Yes | Employee check-in/out (`UC-02`), leaves (`UC-04`), tasks (`UC-07`), corrections (`UC-08`) |
| `pasif_calisan` | `CALISAN` | No | Inactive account for testing **`IK-01`** login denial & **`IK-11`** task blocking |

- **Default Office Settings (`SistemAyarlari`):**
  - Timezone: `Europe/Istanbul` (`IK-04`)
  - Shift Hours: `09:00` – `17:00`
  - Office Coordinates: Latitude `41.0082`, Longitude `28.9784`
  - Allowed Geofence Radius: `150` meters (`IK-05`)
  - Max GPS Uncertainty (`belirsizlikMetre`): `100` meters (`IK-06`)

---

## 6. Implemented Business Rules (`IK-01` – `IK-14`)

All rule rejections return structured JSON responses `{ success: false, rule: "IK-XX", message: "..." }` rendered cleanly via `AlertBanner` on the frontend:

- **`IK-01`**: Active account verification & password validation on login.
- **`IK-02`**: Role-Based Access Control (RBAC) across admin, manager, HR/finance, and employee endpoints.
- **`IK-03`**: Single check-in per day enforcement; check-out requires an active daily check-in.
- **`IK-04`**: Server-authoritative `Europe/Istanbul` timestamping (client timestamps ignored).
- **`IK-05`**: Haversine geofence verification against configured office coordinates & radius.
- **`IK-06`**: GPS signal accuracy check (`belirsizlikMetre <= izinVerilenMaxBelirsizlik`).
- **`IK-07`**: Approved attendance correction (`DevamDuzeltmeTalebi`) updates attendance & recalculates points; locked payroll months reject edits.
- **`IK-08`**: Leave start date cannot precede end date; positive day count and remaining annual balance check (`YILLIK`).
- **`IK-09`**: Overlapping pending/approved leave date range conflict detection.
- **`IK-10`**: Only pending (`BEKLIYOR`) leaves can be cancelled; manager approval deducts annual balance; rejection requires justification.
- **`IK-11`**: Tasks can only be assigned to active employees in the manager's department (`DEPARTMAN_YONETICISI`).
- **`IK-12`**: Employees cannot set task status directly to `TAMAMLANDI` (must move to `INCELEME_BEKLIYOR`); manager rejection requires non-empty `retGerekcesi` and returns task to `DEVAM_EDIYOR`.
- **`IK-13`**: Server-side punctuality classification (`<= -60m`: `ERKEN` with candidate green badge; `60–119m` late: `GEC` with `kirmiziPuan: 1`; `>= 120m` late: `ASIRI_GEC`).
- **`IK-14`**: HR & Accounting specialist (`IK_HESAP_SORUMLUSU`) generates and locks `AylikMaliOzet` (`kilitliMi = true`), blocking further modifications to that period.
