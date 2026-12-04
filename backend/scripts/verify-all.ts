// Youssef AYOUBI - 230404906 (IK-02, IK-11, IK-12 Entegrasyon Testleri)
// Ahmad Alamin - 230404933 (IK-01, IK-03..IK-06, IK-13 Entegrasyon Testleri)
// Adnan Dervis - 230404935 (IK-08..IK-10 Izin Entegrasyon Testleri)
// Mohamad BIRAHJAKLI - 230404939 (IK-07, IK-13, IK-14 Mali Ozet & Log Testleri)
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { app } from "../src/app";
import { prisma } from "../src/config/prisma";
import { DevamKaydiServisi } from "../src/domain/DevamKaydi";
import { DevamDurumu, DuzeltmeTuru, GorevDurumu, IzinDurumu, IzinTuru, Oncelik, Rol, TalepDurumu } from "../src/domain/enums";

interface ApiResponse<T = Record<string, unknown>> {
  status: number;
  data: T & { success: boolean; rule?: string; message?: string };
}

interface TestResult {
  module: string;
  rule: string;
  name: string;
  passed: boolean;
}

const results: TestResult[] = [];
let baseUrl = process.env.API_BASE_URL || "";

async function request<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json()) as T & { success: boolean; rule?: string; message?: string };
  return { status: response.status, data };
}

function recordPass(module: string, rule: string, name: string): void {
  results.push({ module, rule, name, passed: true });
  console.log(`  [PASS] [${rule}] ${name}`);
}

function assertSuccess<T>(
  res: ApiResponse<T>,
  module: string,
  rule: string,
  name: string,
  expectedStatus?: number
): void {
  if (expectedStatus !== undefined) {
    assert.equal(res.status, expectedStatus, `${name}: Expected HTTP ${expectedStatus}, got ${res.status} (${JSON.stringify(res.data)})`);
  }
  assert.equal(res.data.success, true, `${name}: Expected success=true, got ${JSON.stringify(res.data)}`);
  recordPass(module, rule, name);
}

function assertRuleError<T>(
  res: ApiResponse<T>,
  expectedRule: string,
  module: string,
  name: string,
  expectedStatus?: number
): void {
  if (expectedStatus !== undefined) {
    assert.equal(res.status, expectedStatus, `${name}: Expected HTTP ${expectedStatus}, got ${res.status} (${JSON.stringify(res.data)})`);
  }
  assert.equal(res.data.success, false, `${name}: Expected success=false, got ${JSON.stringify(res.data)}`);
  assert.equal(res.data.rule, expectedRule, `${name}: Expected rule='${expectedRule}', got '${res.data.rule}' (${res.data.message})`);
  assert.ok(res.data.message && res.data.message.trim().length > 0, `${name}: Expected non-empty message`);
  recordPass(module, expectedRule, name);
}

async function loginAs(kullaniciAdi: string, sifre = "123456") {
  return request<{ token: string; user: { kullaniciId: number; kullaniciAdi: string; rol: Rol; departmanId: number | null; aktifMi: boolean } }>(
    "/auth/login",
    {
      method: "POST",
      body: { kullaniciAdi, sifre },
    }
  );
}

function addDaysUtcStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function findDateByWorkingFlag(startDateStr: string, calismaGunleri: string[], wantWorking: boolean): string {
  const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  for (let i = 1; i <= 14; i++) {
    const candidate = addDaysUtcStr(startDateStr, i * -1);
    const [y, m, d] = candidate.split("-").map(Number);
    const dayName = days[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    const isWorking = calismaGunleri.includes(dayName);
    if (isWorking === wantWorking) return candidate;
  }
  throw new Error("Calisma/tatil gunu bulunamadi.");
}

async function runTests(): Promise<void> {
  let server: Server | null = null;
  const tempUserIds: number[] = [];
  const tempTaskIds: number[] = [];
  const tempLeaveIds: number[] = [];
  const tempLogIdsBefore = (await prisma.islemGecmisiLog.findMany({ select: { logId: true } })).map((l) => l.logId);
  const tempNotifIdsBefore = (await prisma.bildirim.findMany({ select: { bildirimId: true } })).map((n) => n.bildirimId);

  try {
    if (!baseUrl) {
      await new Promise<void>((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
          const addr = server!.address();
          assert.ok(addr && typeof addr === "object");
          baseUrl = `http://127.0.0.1:${addr.port}/api`;
          resolve();
        });
      });
    }

    console.log(`\nBaglanilan API adresi: ${baseUrl}`);

    // Baslangicta bugunun temizlenmesi (tekrarli calistirmalar icin idempotent)
    const ayarlar = await prisma.sistemAyarlari.findFirstOrThrow();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    // =========================================================================
    // MODULE A: Auth & RBAC (UC-01, IK-01, IK-02)
    // =========================================================================
    console.log("\n=== MODULE A: Auth & RBAC (UC-01, IK-01, IK-02) ===");

    const adminLogin = await loginAs("admin");
    assertSuccess(adminLogin, "Module A", "IK-01", "Login success for admin", 200);
    assert.ok(adminLogin.data.token && adminLogin.data.user.rol === Rol.SISTEM_YONETICISI);

    const yoneticiLogin = await loginAs("yonetici");
    assertSuccess(yoneticiLogin, "Module A", "IK-01", "Login success for yonetici", 200);
    assert.equal(yoneticiLogin.data.user.rol, Rol.DEPARTMAN_YONETICISI);

    const ikLogin = await loginAs("ik");
    assertSuccess(ikLogin, "Module A", "IK-01", "Login success for ik", 200);
    assert.equal(ikLogin.data.user.rol, Rol.IK_HESAP_SORUMLUSU);

    const calisanLogin = await loginAs("calisan");
    assertSuccess(calisanLogin, "Module A", "IK-01", "Login success for calisan", 200);
    assert.equal(calisanLogin.data.user.rol, Rol.CALISAN);

    const ikUzmaniLogin = await loginAs("ik_uzmani");
    assertSuccess(ikUzmaniLogin, "Module A", "IK-01", "Login success for ik_uzmani", 200);

    const adminToken = adminLogin.data.token;
    const yoneticiToken = yoneticiLogin.data.token;
    const ikToken = ikLogin.data.token;
    const calisanToken = calisanLogin.data.token;
    const ikUzmaniToken = ikUzmaniLogin.data.token;

    const adminId = adminLogin.data.user.kullaniciId;
    const yoneticiId = yoneticiLogin.data.user.kullaniciId;
    const ikId = ikLogin.data.user.kullaniciId;
    const calisanId = calisanLogin.data.user.kullaniciId;
    const ikUzmaniId = ikUzmaniLogin.data.user.kullaniciId;

    // A2: Passive user login rejection -> IK-01
    const passiveLogin = await loginAs("pasif_calisan");
    assertRuleError(passiveLogin, "IK-01", "Module A", "Passive account login denied (pasif_calisan)", 403);

    // Wrong password -> IK-01
    const wrongPwLogin = await loginAs("calisan", "yanlis_sifre");
    assertRuleError(wrongPwLogin, "IK-01", "Module A", "Wrong password login denied", 401);

    // A3: Mid-session deactivation invalidates existing JWT -> IK-01
    const midSessionDeactivate = await request(`/admin-finance/users/${ikUzmaniId}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { aktifMi: false },
    });
    assertSuccess(midSessionDeactivate, "Module A", "IK-01", "Admin deactivates user mid-session", 200);

    const staleJwtCheck = await request("/auth/me", { token: ikUzmaniToken });
    assertRuleError(staleJwtCheck, "IK-01", "Module A", "Existing JWT rejected after user deactivation", 403);

    // Reactivate ik_uzmani
    const reactivate = await request(`/admin-finance/users/${ikUzmaniId}/status`, {
      method: "PATCH",
      token: adminToken,
      body: { aktifMi: true },
    });
    assertSuccess(reactivate, "Module A", "IK-01", "Admin reactivates user", 200);

    // A4: RBAC Enforcement -> IK-02
    assertRuleError(
      await request("/admin-finance/users", { token: calisanToken }),
      "IK-02",
      "Module A",
      "Calisan blocked from GET /admin-finance/users",
      403
    );
    assertRuleError(
      await request("/admin-finance/corrections", { token: calisanToken }),
      "IK-02",
      "Module A",
      "Calisan blocked from GET /admin-finance/corrections",
      403
    );
    assertRuleError(
      await request("/admin-finance/financial-summaries/lock", {
        method: "POST",
        token: calisanToken,
        body: { calisanId, yil: 2026, ay: 11 },
      }),
      "IK-02",
      "Module A",
      "Calisan blocked from locking financial summary",
      403
    );
    assertRuleError(
      await request("/admin-finance/financial-summaries/lock", {
        method: "POST",
        token: adminToken,
        body: { calisanId, yil: 2026, ay: 11 },
      }),
      "IK-02",
      "Module A",
      "SistemYoneticisi blocked from locking financial summary (IK_HESAP_SORUMLUSU only)",
      403
    );
    assertRuleError(
      await request(`/admin-finance/financial-summaries?calisanId=${ikUzmaniId}&yil=2026&ay=11`, {
        token: yoneticiToken,
      }),
      "IK-02",
      "Module A",
      "DepartmanYoneticisi blocked from viewing other department financial summary",
      403
    );
    assertRuleError(
      await request("/leaves/pending", { token: calisanToken }),
      "IK-02",
      "Module A",
      "Calisan blocked from GET /leaves/pending",
      403
    );

    // =========================================================================
    // MODULE B: Location & Attendance (UC-02, UC-03, IK-03..IK-06, IK-10, IK-13)
    // =========================================================================
    console.log("\n=== MODULE B: Location & Attendance ===");

    // Clean today's records if script re-run on same day
    await prisma.devamKaydi.deleteMany({
      where: {
        calisanId: { in: [calisanId, ikUzmaniId] },
        tarih: sunucu.tarihUtcDate,
      },
    });

    // B1: Outside company radius -> IK-03
    const outOfRadius = await request("/attendance/check-in", {
      method: "POST",
      token: calisanToken,
      body: { enlem: 41.025, boylam: 28.999, dogrulukPayi: 15 },
    });
    assertRuleError(outOfRadius, "IK-03", "Module B", "GPS outside radius rejected", 400);

    // B2: Accuracy exceeding maksimumBelirsizlikMetre -> IK-03
    const highUncertainty = await request("/attendance/check-in", {
      method: "POST",
      token: calisanToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 150 },
    });
    assertRuleError(highUncertainty, "IK-03", "Module B", "GPS accuracy exceeding max limit rejected", 400);

    // B3: Valid check-in -> IK-04, IK-13
    const validCheckIn = await request<{ kayit: { kayitId: number; tarih: string; durum: DevamDurumu; adayYesilPuan: number; kesinlesenYesilPuan: number; kirmiziPuan: number; girisZamani: string } }>(
      "/attendance/check-in",
      {
        method: "POST",
        token: calisanToken,
        body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
      }
    );
    assertSuccess(validCheckIn, "Module B", "IK-04", "Valid check-in inside radius succeeds", 201);
    assert.equal(validCheckIn.data.kayit.tarih.slice(0, 10), sunucu.tarihStr, "Server Europe/Istanbul date expected");

    const checkInParts = DevamKaydiServisi.zamanDilimindeTarihVeDakika(
      new Date(validCheckIn.data.kayit.girisZamani),
      ayarlar.zamanDilimi
    );
    const expectedScore = DevamKaydiServisi.durumuVePuanlariHesapla(checkInParts.dakikaCinsindenSaat, ayarlar, false);
    assert.equal(validCheckIn.data.kayit.durum, expectedScore.durum, "IK-13 durum mismatch");
    assert.equal(validCheckIn.data.kayit.adayYesilPuan, expectedScore.adayYesilPuan, "IK-13 adayYesilPuan mismatch");
    assert.equal(validCheckIn.data.kayit.kirmiziPuan, expectedScore.kirmiziPuan, "IK-13 kirmiziPuan mismatch");
    recordPass("Module B", "IK-13", "Live check-in scoring aligns with server rule");

    // Verify all 4 IK-13 punctuality thresholds deterministically
    const sErken = DevamKaydiServisi.durumuVePuanlariHesapla(7 * 60 + 55, ayarlar, false); // 07:55 (65m early)
    assert.equal(sErken.durum, DevamDurumu.ERKEN);
    assert.equal(sErken.adayYesilPuan, 1);
    assert.equal(sErken.kesinlesenYesilPuan, 0);

    const sZamaninda = DevamKaydiServisi.durumuVePuanlariHesapla(8 * 60 + 55, ayarlar, false); // 08:55
    assert.equal(sZamaninda.durum, DevamDurumu.ZAMANINDA);
    assert.equal(sZamaninda.kirmiziPuan, 0);

    const sGecKirmizi = DevamKaydiServisi.durumuVePuanlariHesapla(10 * 60 + 15, ayarlar, false); // 10:15 (75m late)
    assert.equal(sGecKirmizi.durum, DevamDurumu.GEC);
    assert.equal(sGecKirmizi.kirmiziPuan, 1);

    const sAsiriGec = DevamKaydiServisi.durumuVePuanlariHesapla(11 * 60 + 15, ayarlar, false); // 11:15 (135m late)
    assert.equal(sAsiriGec.durum, DevamDurumu.ASIRI_GEC);
    assert.equal(sAsiriGec.kirmiziPuan, 0);
    recordPass("Module B", "IK-13", "All 4 punctuality tiers verified (ERKEN/ZAMANINDA/GEC/ASIRI_GEC)");

    // B4: Duplicate check-in on same day -> IK-05
    const dupCheckIn = await request("/attendance/check-in", {
      method: "POST",
      token: calisanToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
    });
    assertRuleError(dupCheckIn, "IK-05", "Module B", "Duplicate check-in rejected", 400);

    // B5: Check-out without check-in & duplicate check-out -> IK-05
    const noCheckInCheckOut = await request("/attendance/check-out", {
      method: "POST",
      token: ikUzmaniToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
    });
    assertRuleError(noCheckInCheckOut, "IK-05", "Module B", "Check-out without check-in rejected", 400);

    const validCheckOut = await request("/attendance/check-out", {
      method: "POST",
      token: calisanToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
    });
    assertSuccess(validCheckOut, "Module B", "IK-05", "Valid check-out succeeds", 200);

    const dupCheckOut = await request("/attendance/check-out", {
      method: "POST",
      token: calisanToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
    });
    assertRuleError(dupCheckOut, "IK-05", "Module B", "Duplicate check-out rejected", 400);

    // B6: Check-in on a date with ONAYLANDI leave -> IK-10
    const leaveTodayCreate = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: ikUzmaniToken,
      body: {
        baslangicTarihi: sunucu.tarihStr,
        bitisTarihi: sunucu.tarihStr,
        izinTuru: IzinTuru.MAZERET,
        aciklama: "IK-10 check-in engel testi",
      },
    });
    assertSuccess(leaveTodayCreate, "Module B", "IK-08", "Temp leave for today created", 201);
    tempLeaveIds.push(leaveTodayCreate.data.izin.izinId);

    const approveLeaveToday = await request(`/leaves/${leaveTodayCreate.data.izin.izinId}/evaluate`, {
      method: "PATCH",
      token: adminToken,
      body: { onaylandiMi: true },
    });
    assertSuccess(approveLeaveToday, "Module B", "IK-09", "Admin approves today leave for check-in block test", 200);

    const checkInOnLeave = await request("/attendance/check-in", {
      method: "POST",
      token: ikUzmaniToken,
      body: { enlem: ayarlar.sirketEnlem, boylam: ayarlar.sirketBoylam, dogrulukPayi: 10 },
    });
    assertRuleError(checkInOnLeave, "IK-10", "Module B", "Check-in on approved leave date rejected", 400);

    // Domain check: marking DEVAMSIZ on approved leave date -> IK-10
    assert.throws(
      () =>
        DevamKaydiServisi.devamsizlikUygunMu({
          tarihUtcDate: new Date("2026-11-16T00:00:00Z"),
          mevcutKayitVarMi: false,
          onayliIzinVarMi: true,
          ayarlar,
        }),
      (err: unknown) => err instanceof Error && "rule" in err && (err as { rule: string }).rule === "IK-10"
    );
    recordPass("Module B", "IK-10", "Marking DEVAMSIZ on approved leave rejected with IK-10");

    // B7: Marking DEVAMSIZ on a non-working day -> IK-06
    const nonWorkingDay = findDateByWorkingFlag(sunucu.tarihStr, ayarlar.calismaGunleri, false);
    const markAbsentHoliday = await request("/admin-finance/attendance/mark-absent", {
      method: "POST",
      token: adminToken,
      body: { tarih: nonWorkingDay },
    });
    assertRuleError(markAbsentHoliday, "IK-06", "Module B", `Mark absent on non-working day (${nonWorkingDay}) rejected`, 400);

    // Also verify working day mark-absent excludes employees with approved leave (calisan on 2026-11-16)
    const workingLeaveDay = "2026-11-16"; // Monday in seed.ts where calisan has ONAYLANDI leave
    const markAbsentWorking = await request("/admin-finance/attendance/mark-absent", {
      method: "POST",
      token: adminToken,
      body: { tarih: workingLeaveDay },
    });
    assertSuccess(markAbsentWorking, "Module B", "IK-06", `Mark absent on working day (${workingLeaveDay}) succeeds`, 200);
    const calisanAbsentOnLeave = await prisma.devamKaydi.findUnique({
      where: { calisanId_tarih: { calisanId, tarih: new Date("2026-11-16T00:00:00Z") } },
    });
    assert.equal(calisanAbsentOnLeave, null, "Employee with ONAYLANDI leave must not be marked DEVAMSIZ");
    recordPass("Module B", "IK-10", "Mark-absent skips employee with ONAYLANDI leave");
    await prisma.devamKaydi.deleteMany({
      where: { tarih: new Date("2026-11-16T00:00:00Z"), durum: DevamDurumu.DEVAMSIZ },
    });

    // =========================================================================
    // MODULE C: Leave Management (UC-04, UC-05, IK-08, IK-09, IK-10)
    // =========================================================================
    console.log("\n=== MODULE C: Leave Management ===");

    // C1: bitisTarihi < baslangicTarihi -> IK-08
    const invalidRange = await request("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2027-02-15",
        bitisTarihi: "2027-02-10",
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Ters tarih",
      },
    });
    assertRuleError(invalidRange, "IK-08", "Module C", "Leave with bitisTarihi < baslangicTarihi rejected", 400);

    // C2: Overlapping leave with BEKLIYOR (2026-12-21..2026-12-23 in seed) and ONAYLANDI (2026-11-16..2026-11-17)
    const overlapPending = await request("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2026-12-22",
        bitisTarihi: "2026-12-25",
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Bekleyen izinle cakisiyor",
      },
    });
    assertRuleError(overlapPending, "IK-08", "Module C", "Overlapping leave with BEKLIYOR rejected", 400);

    const overlapApproved = await request("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2026-11-17",
        bitisTarihi: "2026-11-18",
        izinTuru: IzinTuru.MAZERET,
        aciklama: "Onayli izinle cakisiyor",
      },
    });
    assertRuleError(overlapApproved, "IK-08", "Module C", "Overlapping leave with ONAYLANDI rejected", 400);

    // C3: Manager attempting to approve/reject their own leave -> IK-09
    const mgrLeaveCreate = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: yoneticiToken,
      body: {
        baslangicTarihi: "2027-03-01",
        bitisTarihi: "2027-03-03",
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Yonetici izni",
      },
    });
    assertSuccess(mgrLeaveCreate, "Module C", "IK-08", "Manager creates own leave request", 201);
    const mgrLeaveId = mgrLeaveCreate.data.izin.izinId;
    tempLeaveIds.push(mgrLeaveId);

    const selfApprove = await request(`/leaves/${mgrLeaveId}/evaluate`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: true },
    });
    assertRuleError(selfApprove, "IK-09", "Module C", "Manager self-approval rejected", 403);

    // C4: Department manager leave evaluated by non-SISTEM_YONETICISI (another dept manager) -> IK-09
    const ts = Date.now();
    const otherMgrRes = await request<{ user: { kullaniciId: number } }>("/admin-finance/users", {
      method: "POST",
      token: adminToken,
      body: {
        kullaniciAdi: `diger_yonetici_${ts}`,
        sifre: "123456",
        ad: "Test",
        soyad: "Yonetici",
        eposta: `diger_yon_${ts}@sirket.com`,
        rol: Rol.DEPARTMAN_YONETICISI,
        departmanId: ikUzmaniLogin.data.user.departmanId,
      },
    });
    assertSuccess(otherMgrRes, "Module C", "UC-10", "Created second dept manager for IK-09 test", 201);
    tempUserIds.push(otherMgrRes.data.user.kullaniciId);

    const otherMgrLogin = await loginAs(`diger_yonetici_${ts}`);
    assertSuccess(otherMgrLogin, "Module C", "IK-01", "Second dept manager logged in", 200);

    // Verify getPendingLeaves filtering (IK-09): own leaves excluded; manager leaves only visible to SISTEM_YONETICISI
    const yoneticiPendingRes = await request<{ izinler: { izinId: number; calisanId: number }[] }>("/leaves/pending", {
      token: yoneticiToken,
    });
    assertSuccess(yoneticiPendingRes, "Module C", "IK-09", "Manager fetches pending team leaves", 200);
    assert.equal(
      yoneticiPendingRes.data.izinler.some((l) => l.calisanId === yoneticiId),
      false,
      "Manager must NOT see own leave request in GET /leaves/pending"
    );

    const yoneticiMyRes = await request<{ izinler: { izinId: number; durum: IzinDurumu }[] }>("/leaves/my", {
      token: yoneticiToken,
    });
    assertSuccess(yoneticiMyRes, "Module C", "UC-04", "Manager sees own leave in GET /leaves/my", 200);
    assert.equal(
      yoneticiMyRes.data.izinler.some((l) => l.izinId === mgrLeaveId && l.durum === IzinDurumu.BEKLIYOR),
      true,
      "Manager MUST see own BEKLIYOR leave in GET /leaves/my"
    );

    const otherMgrPendingRes = await request<{ izinler: { izinId: number; calisanId: number }[] }>("/leaves/pending", {
      token: otherMgrLogin.data.token,
    });
    assertSuccess(otherMgrPendingRes, "Module C", "IK-09", "Second manager fetches pending leaves", 200);
    assert.equal(
      otherMgrPendingRes.data.izinler.some((l) => l.izinId === mgrLeaveId),
      false,
      "Non-admin manager must NOT see another DEPARTMAN_YONETICISI leave request"
    );

    const adminPendingRes = await request<{ izinler: { izinId: number; calisanId: number }[] }>("/leaves/pending", {
      token: adminToken,
    });
    assertSuccess(adminPendingRes, "Module C", "IK-09", "Admin fetches pending leaves", 200);
    assert.equal(
      adminPendingRes.data.izinler.some((l) => l.izinId === mgrLeaveId),
      true,
      "SISTEM_YONETICISI MUST see DEPARTMAN_YONETICISI leave request in GET /leaves/pending"
    );
    assert.equal(
      adminPendingRes.data.izinler.some((l) => l.calisanId === adminId),
      false,
      "SISTEM_YONETICISI must NOT see own leave request in GET /leaves/pending"
    );

    const nonAdminEvalMgrLeave = await request(`/leaves/${mgrLeaveId}/evaluate`, {
      method: "PATCH",
      token: otherMgrLogin.data.token,
      body: { onaylandiMi: true },
    });
    assertRuleError(nonAdminEvalMgrLeave, "IK-09", "Module C", "Department manager leave evaluated by non-admin rejected", 403);

    // Admin approves manager leave cleanly -> IK-09
    const adminEvalMgrLeave = await request(`/leaves/${mgrLeaveId}/evaluate`, {
      method: "PATCH",
      token: adminToken,
      body: { onaylandiMi: true },
    });
    assertSuccess(adminEvalMgrLeave, "Module C", "IK-09", "Admin approves department manager leave", 200);

    // Hierarchy check: DEPARTMAN_YONETICISI cannot see, evaluate, reject, or cancel SISTEM_YONETICISI leave -> IK-09
    const adminLeaveCreate = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: adminToken,
      body: {
        baslangicTarihi: "2027-06-01",
        bitisTarihi: "2027-06-02",
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Sistem yoneticisi izin testi",
      },
    });
    assertSuccess(adminLeaveCreate, "Module C", "IK-08", "Admin creates leave for IK-09 hierarchy test", 201);
    const adminLeaveId = adminLeaveCreate.data.izin.izinId;
    tempLeaveIds.push(adminLeaveId);

    const yoneticiPendingAfterAdminLeave = await request<{ izinler: { izinId: number }[] }>("/leaves/pending", {
      token: yoneticiToken,
    });
    assertSuccess(yoneticiPendingAfterAdminLeave, "Module C", "IK-09", "Manager pending leaves exclude admin leave", 200);
    assert.equal(
      yoneticiPendingAfterAdminLeave.data.izinler.some((l) => l.izinId === adminLeaveId),
      false,
      "DEPARTMAN_YONETICISI must NOT see SISTEM_YONETICISI leave request in GET /leaves/pending"
    );

    const mgrApproveAdminLeave = await request(`/leaves/${adminLeaveId}/evaluate`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: true },
    });
    assertRuleError(mgrApproveAdminLeave, "IK-09", "Module C", "Manager blocked from approving SISTEM_YONETICISI leave", 403);

    const mgrRejectAdminLeave = await request(`/leaves/${adminLeaveId}/evaluate`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: false, retGerekcesi: "Yetkisiz ret denemesi" },
    });
    assertRuleError(mgrRejectAdminLeave, "IK-09", "Module C", "Manager blocked from rejecting SISTEM_YONETICISI leave", 403);

    // Create second SISTEM_YONETICISI to approve adminLeaveId, then verify manager cannot cancel approved admin leave
    const otherAdminRes = await request<{ user: { kullaniciId: number } }>("/admin-finance/users", {
      method: "POST",
      token: adminToken,
      body: {
        kullaniciAdi: `diger_admin_${ts}`,
        sifre: "123456",
        ad: "Ikinci",
        soyad: "Admin",
        eposta: `diger_admin_${ts}@sirket.com`,
        rol: Rol.SISTEM_YONETICISI,
        departmanId: calisanLogin.data.user.departmanId,
      },
    });
    assertSuccess(otherAdminRes, "Module C", "UC-10", "Created second SISTEM_YONETICISI for IK-09 hierarchy test", 201);
    tempUserIds.push(otherAdminRes.data.user.kullaniciId);
    const otherAdminLogin = await loginAs(`diger_admin_${ts}`);
    assertSuccess(otherAdminLogin, "Module C", "IK-01", "Second SISTEM_YONETICISI logged in", 200);

    const secondAdminApprove = await request(`/leaves/${adminLeaveId}/evaluate`, {
      method: "PATCH",
      token: otherAdminLogin.data.token,
      body: { onaylandiMi: true },
    });
    assertSuccess(secondAdminApprove, "Module C", "IK-09", "Second SISTEM_YONETICISI approves admin leave", 200);

    const mgrCancelAdminLeave = await request(`/leaves/${adminLeaveId}/cancel`, {
      method: "PATCH",
      token: yoneticiToken,
    });
    assertRuleError(mgrCancelAdminLeave, "IK-09", "Module C", "Manager blocked from cancelling approved SISTEM_YONETICISI leave", 403);

    // C5 & C6: Employee leave rejection without/with retGerekcesi, approval & cancellation -> IK-09, IK-10
    const empLeave1 = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2027-04-01",
        bitisTarihi: "2027-04-02",
        izinTuru: IzinTuru.MAZERET,
        aciklama: "Red testi",
      },
    });
    assertSuccess(empLeave1, "Module C", "IK-08", "Employee creates leave for rejection test", 201);
    const empLeave1Id = empLeave1.data.izin.izinId;
    tempLeaveIds.push(empLeave1Id);

    const rejectNoReason = await request(`/leaves/${empLeave1Id}/evaluate`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: false, retGerekcesi: "   " },
    });
    assertRuleError(rejectNoReason, "IK-09", "Module C", "Rejecting leave without retGerekcesi rejected", 400);

    const rejectWithReason = await request<{ izin: { durum: IzinDurumu; retGerekcesi: string } }>(
      `/leaves/${empLeave1Id}/evaluate`,
      {
        method: "PATCH",
        token: yoneticiToken,
        body: { onaylandiMi: false, retGerekcesi: "Proje teslim haftasi yogunlugu." },
      }
    );
    assertSuccess(rejectWithReason, "Module C", "IK-09", "Rejecting leave with retGerekcesi succeeds", 200);
    assert.equal(rejectWithReason.data.izin.durum, IzinDurumu.REDDEDILDI);

    // Approval + cancellation rules (IK-10)
    const empLeave2 = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2027-04-10",
        bitisTarihi: "2027-04-11",
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Iptal testi",
      },
    });
    assertSuccess(empLeave2, "Module C", "IK-08", "Employee creates leave for approval/cancel test", 201);
    const empLeave2Id = empLeave2.data.izin.izinId;
    tempLeaveIds.push(empLeave2Id);

    const empLeave3 = await request<{ izin: { izinId: number } }>("/leaves", {
      method: "POST",
      token: calisanToken,
      body: {
        baslangicTarihi: "2027-05-10",
        bitisTarihi: "2027-05-11",
        izinTuru: IzinTuru.SAGLIK,
        aciklama: "Bekleyen dogrudan iptal testi",
      },
    });
    assertSuccess(empLeave3, "Module C", "IK-08", "Employee creates BEKLIYOR leave for direct cancel", 201);
    const empLeave3Id = empLeave3.data.izin.izinId;
    tempLeaveIds.push(empLeave3Id);

    // Direct cancel of BEKLIYOR succeeds
    const directCancelPending = await request<{ izin: { durum: IzinDurumu } }>(`/leaves/${empLeave3Id}/cancel`, {
      method: "PATCH",
      token: calisanToken,
    });
    assertSuccess(directCancelPending, "Module C", "IK-10", "Employee directly cancels own BEKLIYOR leave", 200);
    assert.equal(directCancelPending.data.izin.durum, IzinDurumu.IPTAL_EDILDI);

    // Approve empLeave2 then try employee direct cancel -> MUST fail with IK-10
    await request(`/leaves/${empLeave2Id}/evaluate`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: true },
    });
    const empCancelApproved = await request(`/leaves/${empLeave2Id}/cancel`, {
      method: "PATCH",
      token: calisanToken,
    });
    assertRuleError(empCancelApproved, "IK-10", "Module C", "Employee blocked from directly cancelling ONAYLANDI leave", 403);

    // Manager cancels ONAYLANDI leave -> succeeds
    const mgrCancelApproved = await request<{ izin: { durum: IzinDurumu } }>(`/leaves/${empLeave2Id}/cancel`, {
      method: "PATCH",
      token: yoneticiToken,
    });
    assertSuccess(mgrCancelApproved, "Module C", "IK-10", "Manager cancels ONAYLANDI leave", 200);
    assert.equal(mgrCancelApproved.data.izin.durum, IzinDurumu.IPTAL_EDILDI);

    // =========================================================================
    // MODULE D: Task Lifecycle & Department Constraints (UC-06..UC-08, IK-11, IK-12)
    // =========================================================================
    console.log("\n=== MODULE D: Task Lifecycle & Department Constraints ===");

    const yazilimDeptId = calisanLogin.data.user.departmanId!;
    const ikDeptId = ikUzmaniLogin.data.user.departmanId!;
    const pasifUser = await prisma.kullanici.findUniqueOrThrow({ where: { kullaniciAdi: "pasif_calisan" } });

    // D0: Non-manager roles (CALISAN & IK_HESAP_SORUMLUSU) blocked from POST /tasks -> 403
    const empCreateTask = await request("/tasks", {
      method: "POST",
      token: calisanToken,
      body: {
        baslik: "Yetkisiz Calisan Gorevi",
        aciklama: "CALISAN rolunun gorev olusturma denemesi",
        oncelik: Oncelik.ORTA,
        sonTeslimTarihi: "2026-12-28",
        hedefDepartmanId: yazilimDeptId,
      },
    });
    assertRuleError(empCreateTask, "IK-02", "Module D", "Calisan blocked from creating task (POST /tasks)", 403);

    const ikCreateTask = await request("/tasks", {
      method: "POST",
      token: ikToken,
      body: {
        baslik: "Yetkisiz IK Gorevi",
        aciklama: "IK_HESAP_SORUMLUSU rolunun gorev olusturma denemesi",
        oncelik: Oncelik.ORTA,
        sonTeslimTarihi: "2026-12-28",
        hedefDepartmanId: ikDeptId,
      },
    });
    assertRuleError(ikCreateTask, "IK-02", "Module D", "IK_HESAP_SORUMLUSU blocked from creating task (POST /tasks)", 403);

    // D0b: DEPARTMAN_YONETICISI blocked from creating task for another department -> IK-11 (403)
    const crossDeptCreateTask = await request("/tasks", {
      method: "POST",
      token: yoneticiToken,
      body: {
        baslik: "Farkli Departman Gorevi",
        aciklama: "Departman yoneticisi baska departmana gorev olusturamaz",
        oncelik: Oncelik.ORTA,
        sonTeslimTarihi: "2026-12-28",
        hedefDepartmanId: ikDeptId,
      },
    });
    assertRuleError(
      crossDeptCreateTask,
      "IK-11",
      "Module D",
      "DepartmanYoneticisi blocked from creating task for another department",
      403
    );

    const newTaskRes = await request<{ gorev: { gorevId: number } }>("/tasks", {
      method: "POST",
      token: yoneticiToken,
      body: {
        baslik: `Entegrasyon Test Gorevi ${ts}`,
        aciklama: "IK-11 ve IK-12 dogrulama gorevi",
        oncelik: Oncelik.YUKSEK,
        sonTeslimTarihi: "2026-12-28",
        hedefDepartmanId: yazilimDeptId,
      },
    });
    assertSuccess(newTaskRes, "Module D", "UC-06", "Created new task for lifecycle tests", 201);
    const taskId = newTaskRes.data.gorev.gorevId;
    tempTaskIds.push(taskId);

    // D1: Assign to pasif_calisan -> IK-11
    const assignPassive = await request(`/tasks/${taskId}/assign`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { atananCalisanId: pasifUser.kullaniciId },
    });
    assertRuleError(assignPassive, "IK-11", "Module D", "Assigning task to pasif_calisan rejected", 400);

    // D2: Assign to ik_uzmani (different dept) -> IK-11
    const assignOtherDept = await request(`/tasks/${taskId}/assign`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { atananCalisanId: ikUzmaniId },
    });
    assertRuleError(assignOtherDept, "IK-11", "Module D", "Assigning task to different department (ik_uzmani) rejected", 400);

    // D2b: Self-review prevention (assigning task to its own incelemeSorumlusuId) -> IK-11
    const assignSelfReviewerByMgr = await request(`/tasks/${taskId}/assign`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { atananCalisanId: yoneticiId },
    });
    assertRuleError(
      assignSelfReviewerByMgr,
      "IK-11",
      "Module D",
      "DepartmanYoneticisi blocked from assigning task to himself (self-review)",
      400
    );

    const assignReviewerByAdmin = await request(`/tasks/${taskId}/assign`, {
      method: "PATCH",
      token: adminToken,
      body: { atananCalisanId: yoneticiId },
    });
    assertRuleError(
      assignReviewerByAdmin,
      "IK-11",
      "Module D",
      "Admin blocked from assigning task to its incelemeSorumlusuId (self-review)",
      400
    );

    // D3: Valid assignment to calisan -> logs GorevGecmisi + creates Bildirim
    const assignValid = await request<{ gorev: { durum: GorevDurumu; atananCalisanId: number } }>(
      `/tasks/${taskId}/assign`,
      {
        method: "PATCH",
        token: yoneticiToken,
        body: { atananCalisanId: calisanId },
      }
    );
    assertSuccess(assignValid, "Module D", "IK-11", "Assigning task to active same-dept employee succeeds", 200);
    assert.equal(assignValid.data.gorev.durum, GorevDurumu.ATANDI);

    const assignNotif = await prisma.bildirim.findFirst({
      where: { aliciKullaniciId: calisanId, ilgiliKayitId: taskId, tur: "GOREV_ATAMA" },
    });
    assert.ok(assignNotif, "Task assignment must create Bildirim");

    // D4: Employee attempting direct TAMAMLANDI -> IK-12
    const empDirectComplete = await request(`/tasks/${taskId}/status`, {
      method: "PATCH",
      token: calisanToken,
      body: { yeniDurum: GorevDurumu.TAMAMLANDI },
    });
    assertRuleError(empDirectComplete, "IK-12", "Module D", "Employee blocked from directly setting TAMAMLANDI", 403);

    // D5: ATANDI -> DEVAM_EDIYOR -> INCELEME_BEKLIYOR
    const toInProgress = await request<{ gorev: { durum: GorevDurumu } }>(`/tasks/${taskId}/status`, {
      method: "PATCH",
      token: calisanToken,
      body: { yeniDurum: GorevDurumu.DEVAM_EDIYOR, yorum: "Gelistirmeye baslandi." },
    });
    assertSuccess(toInProgress, "Module D", "IK-12", "Employee moves task to DEVAM_EDIYOR", 200);
    assert.equal(toInProgress.data.gorev.durum, GorevDurumu.DEVAM_EDIYOR);

    const toReview = await request<{ gorev: { durum: GorevDurumu } }>(`/tasks/${taskId}/status`, {
      method: "PATCH",
      token: calisanToken,
      body: { yeniDurum: GorevDurumu.INCELEME_BEKLIYOR, yorum: "Kod tamamlandi, incelemeye hazir." },
    });
    assertSuccess(toReview, "Module D", "IK-12", "Employee sends task to INCELEME_BEKLIYOR", 200);
    assert.equal(toReview.data.gorev.durum, GorevDurumu.INCELEME_BEKLIYOR);

    // D6: Non-reviewer rejected, reviewer revision without reason rejected, with reason succeeds, final approval succeeds
    const nonReviewerReview = await request(`/tasks/${taskId}/review`, {
      method: "PATCH",
      token: adminToken,
      body: { onaylandiMi: true },
    });
    assertRuleError(nonReviewerReview, "IK-12", "Module D", "Non-reviewer blocked from reviewing task", 403);

    const revisionNoReason = await request(`/tasks/${taskId}/review`, {
      method: "PATCH",
      token: yoneticiToken,
      body: { onaylandiMi: false, retGerekcesi: "" },
    });
    assertRuleError(revisionNoReason, "IK-12", "Module D", "Revision request without retGerekcesi rejected", 400);

    const revisionWithReason = await request<{ gorev: { durum: GorevDurumu; retGerekcesi: string } }>(
      `/tasks/${taskId}/review`,
      {
        method: "PATCH",
        token: yoneticiToken,
        body: { onaylandiMi: false, retGerekcesi: "Birim test loglarini ekleyin." },
      }
    );
    assertSuccess(revisionWithReason, "Module D", "IK-12", "Reviewer sends task to DUZELTME_ISTENDI with reason", 200);
    assert.equal(revisionWithReason.data.gorev.durum, GorevDurumu.DUZELTME_ISTENDI);

    // Employee resubmits -> reviewer approves -> TAMAMLANDI
    await request(`/tasks/${taskId}/status`, {
      method: "PATCH",
      token: calisanToken,
      body: { yeniDurum: GorevDurumu.INCELEME_BEKLIYOR, yorum: "Test loglari eklendi." },
    });
    const finalApprove = await request<{ gorev: { durum: GorevDurumu; tamamlanmaTarihi: string | null } }>(
      `/tasks/${taskId}/review`,
      {
        method: "PATCH",
        token: yoneticiToken,
        body: { onaylandiMi: true, aciklama: "Tum kontroller tamam." },
      }
    );
    assertSuccess(finalApprove, "Module D", "IK-12", "Reviewer approves task to TAMAMLANDI", 200);
    assert.equal(finalApprove.data.gorev.durum, GorevDurumu.TAMAMLANDI);
    assert.ok(finalApprove.data.gorev.tamamlanmaTarihi);

    const historyRes = await request<{ gecmis: unknown[] }>(`/tasks/${taskId}/history`, { token: calisanToken });
    assertSuccess(historyRes, "Module D", "UC-08", "Task history recorded complete lifecycle transitions", 200);
    assert.ok(historyRes.data.gecmis.length >= 6);

    // D7: Role-based task visibility -> IK-02
    const ikTasksRes = await request<{
      gorevler: { gorevId: number; atananCalisanId: number | null; incelemeSorumlusuId: number }[];
    }>("/tasks", { token: ikToken });
    assertSuccess(ikTasksRes, "Module D", "IK-02", "IK_HESAP_SORUMLUSU lists tasks within IK-02 scope", 200);
    assert.equal(
      ikTasksRes.data.gorevler.some((g) => g.gorevId === taskId),
      false,
      "IK_HESAP_SORUMLUSU must NOT see Yazilim Gelistirme tasks not assigned to or reviewed by them"
    );
    assert.equal(
      ikTasksRes.data.gorevler.every(
        (g) => g.atananCalisanId === ikId || g.incelemeSorumlusuId === ikId
      ),
      true,
      "IK_HESAP_SORUMLUSU must only see tasks where they are atananCalisanId or incelemeSorumlusuId"
    );

    const ikUnauthorizedHistory = await request(`/tasks/${taskId}/history`, { token: ikToken });
    assertRuleError(
      ikUnauthorizedHistory,
      "IK-02",
      "Module D",
      "IK_HESAP_SORUMLUSU blocked from unrelated task history",
      403
    );

    const calisanTasksRes = await request<{
      gorevler: { gorevId: number; atananCalisanId: number | null; incelemeSorumlusuId: number }[];
    }>("/tasks", { token: calisanToken });
    assertSuccess(calisanTasksRes, "Module D", "IK-02", "CALISAN lists tasks within IK-02 scope", 200);
    assert.equal(
      calisanTasksRes.data.gorevler.every(
        (g) => g.atananCalisanId === calisanId || g.incelemeSorumlusuId === calisanId
      ),
      true,
      "CALISAN must only see tasks where they are atananCalisanId or incelemeSorumlusuId"
    );

    // D8: Admin creating task for IK dept sets incelemeSorumlusuId = adminId (creator), allowing assignment to ik (IK_HESAP_SORUMLUSU)
    const adminIkTaskRes = await request<{
      gorev: { gorevId: number; incelemeSorumlusuId: number; hedefDepartmanId: number };
    }>("/tasks", {
      method: "POST",
      token: adminToken,
      body: {
        baslik: `IK Finans Raporu ${ts}`,
        aciklama: "Admin tarafindan olusturulan IK departmani gorevi",
        oncelik: Oncelik.ORTA,
        sonTeslimTarihi: "2026-12-28",
        hedefDepartmanId: ikDeptId,
      },
    });
    assertSuccess(adminIkTaskRes, "Module D", "UC-06", "Admin creates task for IK department", 201);
    const adminIkTaskId = adminIkTaskRes.data.gorev.gorevId;
    tempTaskIds.push(adminIkTaskId);
    assert.equal(
      adminIkTaskRes.data.gorev.incelemeSorumlusuId,
      adminId,
      "incelemeSorumlusuId must default to creator (adminId), NOT hedefDept.yoneticiId (ikId)"
    );
    recordPass("Module D", "IK-11", "Admin-created IK task sets creator (admin) as incelemeSorumlusuId");

    const assignToIkRes = await request<{ gorev: { atananCalisanId: number; incelemeSorumlusuId: number; durum: GorevDurumu } }>(
      `/tasks/${adminIkTaskId}/assign`,
      {
        method: "PATCH",
        token: adminToken,
        body: { atananCalisanId: ikId },
      }
    );
    assertSuccess(assignToIkRes, "Module D", "IK-11", "Admin assigns IK task to IK_HESAP_SORUMLUSU without self-review block", 200);
    assert.equal(assignToIkRes.data.gorev.atananCalisanId, ikId);
    assert.equal(assignToIkRes.data.gorev.incelemeSorumlusuId, adminId);

    // =========================================================================
    // MODULE E: Corrections, Audit Log & Monthly Financial Summary
    // (UC-09, UC-10, IK-07, IK-13, IK-14)
    // =========================================================================
    console.log("\n=== MODULE E: Corrections, Audit Log & Monthly Financial Summary ===");

    // E1: Future date & duplicate BEKLIYOR correction request -> IK-07
    const futureDate = addDaysUtcStr(sunucu.tarihStr, 2);
    const futureCorr = await request("/attendance/corrections", {
      method: "POST",
      token: calisanToken,
      body: {
        tarih: futureDate,
        duzeltmeTuru: DuzeltmeTuru.EKSIK_GIRIS,
        gerekce: "Gelecek tarih testi",
      },
    });
    assertRuleError(futureCorr, "IK-07", "Module E", "Correction request for future date rejected", 400);

    const dupCorr = await request("/attendance/corrections", {
      method: "POST",
      token: calisanToken,
      body: {
        tarih: "2026-11-04",
        duzeltmeTuru: DuzeltmeTuru.EKSIK_CIKIS,
        gerekce: "Tekrarlanan bekleyen talep testi",
      },
    });
    assertRuleError(dupCorr, "IK-07", "Module E", "Duplicate BEKLIYOR correction request rejected", 400);

    // E2: Approving seeded 2026-11-04 EKSIK_CIKIS correction -> updates DevamKaydi & logs IslemGecmisiLog
    const allCorrsRes = await request<{ talepler: { talepId: number; calisanId: number; tarih: string; durum: TalepDurumu }[] }>(
      "/admin-finance/corrections",
      { token: adminToken }
    );
    assertSuccess(allCorrsRes, "Module E", "UC-10", "Admin lists correction requests", 200);
    const pendingSeedCorr = allCorrsRes.data.talepler.find(
      (t) => t.calisanId === calisanId && t.tarih.slice(0, 10) === "2026-11-04" && t.durum === TalepDurumu.BEKLIYOR
    );
    assert.ok(pendingSeedCorr, "Expected seeded 2026-11-04 pending correction request");

    const corrNoReason = await request(`/admin-finance/corrections/${pendingSeedCorr.talepId}/evaluate`, {
      method: "PATCH",
      token: adminToken,
      body: { onay: true, kararGerekcesi: "", duzeltilmisCikis: "17:15" },
    });
    assertRuleError(corrNoReason, "IK-07", "Module E", "Evaluating correction without kararGerekcesi rejected", 400);

    const approveSeedCorr = await request<{ talep: { durum: TalepDurumu } }>(
      `/admin-finance/corrections/${pendingSeedCorr.talepId}/evaluate`,
      {
        method: "PATCH",
        token: adminToken,
        body: {
          onay: true,
          kararGerekcesi: "Turnike logundan cikis saati teyit edildi.",
          duzeltilmisCikis: "17:15",
        },
      }
    );
    assertSuccess(approveSeedCorr, "Module E", "IK-07", "Admin approves correction request & updates DevamKaydi", 200);
    assert.equal(approveSeedCorr.data.talep.durum, TalepDurumu.ONAYLANDI);

    const updatedAttendance = await prisma.devamKaydi.findUniqueOrThrow({
      where: { calisanId_tarih: { calisanId, tarih: new Date("2026-11-04T00:00:00Z") } },
    });
    assert.ok(updatedAttendance.cikisZamani, "Approved EKSIK_CIKIS must set cikisZamani");

    const corrAuditLog = await prisma.islemGecmisiLog.findFirst({
      where: { islemTuru: "DEVAM_DUZELTME_ONAYLANDI", hedefKayitId: updatedAttendance.kayitId },
    });
    assert.ok(corrAuditLog, "Approved correction must write audit log in IslemGecmisiLog");

    // E3: Approving seeded 2026-11-03 ERKEN check-in converts adayYesilPuan into kesinlesenYesilPuan -> IK-13
    const earlyListRes = await request<{ kayitlar: { kayitId: number; calisanId: number; tarih: string; erkenGirisOnaylandiMi: boolean }[] }>(
      "/admin-finance/early-checkins",
      { token: adminToken }
    );
    assertSuccess(earlyListRes, "Module E", "UC-10", "Admin lists early check-ins", 200);
    const seedEarlyRecord = earlyListRes.data.kayitlar.find(
      (k) => k.calisanId === calisanId && k.tarih.slice(0, 10) === "2026-11-03"
    );
    assert.ok(seedEarlyRecord, "Expected seeded 2026-11-03 ERKEN record");

    const approveEarly = await request<{ kayit: { kesinlesenYesilPuan: number; erkenGirisOnaylandiMi: boolean; onayDurumu?: string } }>(
      `/admin-finance/early-checkins/${seedEarlyRecord.kayitId}`,
      {
        method: "PATCH",
        token: adminToken,
        body: { onay: true, gerekce: "Sabah erken dagitim onaylandi." },
      }
    );
    assertSuccess(approveEarly, "Module E", "IK-13", "Admin approves ERKEN record to kesinlesenYesilPuan", 200);
    assert.equal(approveEarly.data.kayit.erkenGirisOnaylandiMi, true);
    assert.equal(approveEarly.data.kayit.kesinlesenYesilPuan, 1);
    assert.equal(approveEarly.data.kayit.onayDurumu, "ONAYLANDI");

    const earlyAfterListRes = await request<{ kayitlar: { kayitId: number; onayDurumu?: string }[] }>(
      "/admin-finance/early-checkins",
      { token: adminToken }
    );
    assertSuccess(earlyAfterListRes, "Module E", "IK-13", "Admin re-fetches early check-ins after approval", 200);
    const updatedEarlyItem = earlyAfterListRes.data.kayitlar.find((k) => k.kayitId === seedEarlyRecord.kayitId);
    assert.equal(updatedEarlyItem?.onayDurumu, "ONAYLANDI");

    // E4: Financial summary calculation & locking (5-green bonus, no carryover, deductions, leave exemption) -> IK-14 & IK-10
    const finUserRes = await request<{ user: { kullaniciId: number } }>("/admin-finance/users", {
      method: "POST",
      token: adminToken,
      body: {
        kullaniciAdi: `mali_test_${ts}`,
        sifre: "123456",
        ad: "Mali",
        soyad: "Test",
        eposta: `mali_${ts}@sirket.com`,
        rol: Rol.CALISAN,
        departmanId: yazilimDeptId,
        temelUcret: 50000,
      },
    });
    assertSuccess(finUserRes, "Module E", "UC-10", "Created test employee for financial calculation", 201);
    const finUserId = finUserRes.data.user.kullaniciId;
    tempUserIds.push(finUserId);

    // 7 confirmed green points -> 1 bonus (500 TL), remainder 2 does NOT carry over
    // 2 red points -> 2 deductions (200 TL)
    // Approved leave 2026-09-21..2026-09-22 (2 days), PLUS a DEVAMSIZ+kirmiziPuan=1 row inside 2026-09-21 -> MUST be exempted by IK-10!
    for (let day = 1; day <= 7; day++) {
      await prisma.devamKaydi.create({
        data: {
          calisanId: finUserId,
          tarih: new Date(Date.UTC(2026, 8, day)), // Sept 2026
          girisZamani: new Date(Date.UTC(2026, 8, day, 4, 50)),
          durum: DevamDurumu.ERKEN,
          adayYesilPuan: 1,
          kesinlesenYesilPuan: 1,
          kirmiziPuan: 0,
          erkenGirisOnaylandiMi: true,
        },
      });
    }
    for (let day = 14; day <= 15; day++) {
      await prisma.devamKaydi.create({
        data: {
          calisanId: finUserId,
          tarih: new Date(Date.UTC(2026, 8, day)),
          girisZamani: new Date(Date.UTC(2026, 8, day, 7, 15)),
          durum: DevamDurumu.GEC,
          adayYesilPuan: 0,
          kesinlesenYesilPuan: 0,
          kirmiziPuan: 1,
          erkenGirisOnaylandiMi: false,
        },
      });
    }
    // Edge case: attendance DEVAMSIZ + kirmiziPuan inside approved leave window -> must NOT count toward deductions/absenteeism
    await prisma.devamKaydi.create({
      data: {
        calisanId: finUserId,
        tarih: new Date(Date.UTC(2026, 8, 21)),
        durum: DevamDurumu.DEVAMSIZ,
        adayYesilPuan: 0,
        kesinlesenYesilPuan: 0,
        kirmiziPuan: 1,
        erkenGirisOnaylandiMi: false,
      },
    });
    await prisma.izinTalebi.create({
      data: {
        calisanId: finUserId,
        baslangicTarihi: new Date(Date.UTC(2026, 8, 21)),
        bitisTarihi: new Date(Date.UTC(2026, 8, 22)),
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Mali muafiyet testi",
        durum: IzinDurumu.ONAYLANDI,
        onaylayanYoneticiId: yoneticiId,
      },
    });

    // Lock September 2026
    const lockSept = await request<{
      ozet: {
        toplamYesilPuan: number;
        toplamKirmiziPuan: number;
        toplamIzinliGun: number;
        toplamDevamsizGun: number;
        ornekPrimTutari: number;
        ornekKesintiTutari: number;
        netMaliFark: number;
        kilitliMi: boolean;
      };
    }>("/admin-finance/financial-summaries/lock", {
      method: "POST",
      token: ikToken,
      body: { calisanId: finUserId, yil: 2026, ay: 9 },
    });
    assertSuccess(lockSept, "Module E", "IK-14", "IK locks September 2026 financial summary", 201);
    assert.equal(lockSept.data.ozet.toplamYesilPuan, 7);
    assert.equal(lockSept.data.ozet.toplamKirmiziPuan, 2, "Approved leave day must exempt red point");
    assert.equal(lockSept.data.ozet.toplamIzinliGun, 2);
    assert.equal(lockSept.data.ozet.toplamDevamsizGun, 0, "Approved leave day must exempt DEVAMSIZ");
    assert.equal(lockSept.data.ozet.ornekPrimTutari, ayarlar.yesilPuanPrimTutari * 1, "7 green pts -> 1 bonus, remainder 2 not paid");
    assert.equal(lockSept.data.ozet.ornekKesintiTutari, ayarlar.kirmiziPuanKesintiTutari * 2);
    assert.equal(
      lockSept.data.ozet.netMaliFark,
      ayarlar.yesilPuanPrimTutari * 1 - ayarlar.kirmiziPuanKesintiTutari * 2
    );
    assert.equal(lockSept.data.ozet.kilitliMi, true);

    // October 2026 with 4 green points -> must yield 0 bonus (the 2 leftover green points from September do NOT carry over)
    for (let day = 1; day <= 4; day++) {
      await prisma.devamKaydi.create({
        data: {
          calisanId: finUserId,
          tarih: new Date(Date.UTC(2026, 9, day)), // Oct 2026
          girisZamani: new Date(Date.UTC(2026, 9, day, 4, 50)),
          durum: DevamDurumu.ERKEN,
          adayYesilPuan: 1,
          kesinlesenYesilPuan: 1,
          kirmiziPuan: 0,
          erkenGirisOnaylandiMi: true,
        },
      });
    }
    const octPreviewRes = await request<{ onizleme: { toplamYesilPuan: number; ornekPrimTutari: number } }>(
      `/admin-finance/financial-summaries?calisanId=${finUserId}&yil=2026&ay=10`,
      { token: ikToken }
    );
    assertSuccess(octPreviewRes, "Module E", "IK-14", "October preview excludes leftover points from September", 200);
    assert.equal(octPreviewRes.data.onizleme.toplamYesilPuan, 4);
    assert.equal(octPreviewRes.data.onizleme.ornekPrimTutari, 0);

    // E5: Attempting to re-lock or modify a locked month -> IK-14
    const relockSept = await request("/admin-finance/financial-summaries/lock", {
      method: "POST",
      token: ikToken,
      body: { calisanId: finUserId, yil: 2026, ay: 9 },
    });
    assertRuleError(relockSept, "IK-14", "Module E", "Re-locking already locked month rejected", 400);

    const septEarlyRecord = await prisma.devamKaydi.findFirstOrThrow({
      where: { calisanId: finUserId, tarih: new Date(Date.UTC(2026, 8, 1)) },
    });
    const modifyLockedEarly = await request(`/admin-finance/early-checkins/${septEarlyRecord.kayitId}`, {
      method: "PATCH",
      token: adminToken,
      body: { onay: false, gerekce: "Kilitli ay degisim denemesi" },
    });
    assertRuleError(modifyLockedEarly, "IK-14", "Module E", "Modifying attendance early-score in locked month rejected", 400);

    const finUserLogin = await loginAs(`mali_test_${ts}`);
    const lockedMonthCorrAttempt = await request("/attendance/corrections", {
      method: "POST",
      token: finUserLogin.data.token,
      body: {
        tarih: "2026-09-14",
        duzeltmeTuru: DuzeltmeTuru.KONUM_HATASI,
        gerekce: "Kilitli ay duzeltme denemesi",
      },
    });
    assertRuleError(lockedMonthCorrAttempt, "IK-14", "Module E", "Opening correction request in locked month rejected", 400);
  } finally {
    // Test kayitlarini temizle (ardindan prisma:seed tam demo durumunu yeniler)
    if (tempTaskIds.length > 0) {
      await prisma.gorev.deleteMany({ where: { gorevId: { in: tempTaskIds } } });
    }
    if (tempLeaveIds.length > 0) {
      await prisma.izinTalebi.deleteMany({ where: { izinId: { in: tempLeaveIds } } });
    }
    if (tempUserIds.length > 0) {
      await prisma.aylikMaliOzet.deleteMany({ where: { calisanId: { in: tempUserIds } } });
      await prisma.devamDuzeltmeTalebi.deleteMany({ where: { calisanId: { in: tempUserIds } } });
      await prisma.devamKaydi.deleteMany({ where: { calisanId: { in: tempUserIds } } });
      await prisma.izinTalebi.deleteMany({ where: { calisanId: { in: tempUserIds } } });
      await prisma.gorevGecmisi.deleteMany({ where: { islemYapanId: { in: tempUserIds } } });
      await prisma.islemGecmisiLog.deleteMany({ where: { islemYapanKullaniciId: { in: tempUserIds } } });
      await prisma.bildirim.deleteMany({ where: { aliciKullaniciId: { in: tempUserIds } } });
      await prisma.kullanici.deleteMany({ where: { kullaniciId: { in: tempUserIds } } });
    }

    // Seeded kullanicilar uzerinde olusan test log/bildirim ve degisen demo satirlari temizle
    const seededCalisan = await prisma.kullanici.findUnique({ where: { kullaniciAdi: "calisan" } });
    if (seededCalisan) {
      const cfg = await prisma.sistemAyarlari.findFirst();
      if (cfg) {
        const srv = DevamKaydiServisi.sunucuZamaniGetir(cfg.zamanDilimi);
        await prisma.devamKaydi.deleteMany({
          where: { calisanId: seededCalisan.kullaniciId, tarih: srv.tarihUtcDate },
        });
      }
      await prisma.devamKaydi.updateMany({
        where: { calisanId: seededCalisan.kullaniciId, tarih: new Date("2026-11-03T00:00:00Z") },
        data: { erkenGirisOnaylandiMi: false, kesinlesenYesilPuan: 0 },
      });
      await prisma.devamKaydi.updateMany({
        where: { calisanId: seededCalisan.kullaniciId, tarih: new Date("2026-11-04T00:00:00Z") },
        data: { cikisZamani: null },
      });
      await prisma.devamDuzeltmeTalebi.updateMany({
        where: { calisanId: seededCalisan.kullaniciId, tarih: new Date("2026-11-04T00:00:00Z") },
        data: { durum: TalepDurumu.BEKLIYOR, kararVerenAdminId: null, kararGerekcesi: null, kararZamani: null },
      });
    }

    await prisma.islemGecmisiLog.deleteMany({
      where: { logId: { notIn: tempLogIdsBefore.length > 0 ? tempLogIdsBefore : [-1] } },
    });
    await prisma.bildirim.deleteMany({
      where: { bildirimId: { notIn: tempNotifIdsBefore.length > 0 ? tempNotifIdsBefore : [-1] } },
    });

    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }
    await prisma.$disconnect();
  }
}

runTests()
  .then(() => {
    console.log(`\n=== OZET: ${results.length} / ${results.length} ENTEGRASYON TESTI BASARIYLA GECTI ===`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("\n[FAIL] Test kosumunda hata olustu:", err);
    process.exit(1);
  });
