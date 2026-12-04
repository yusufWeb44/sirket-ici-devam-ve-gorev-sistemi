# Şirket İçi Devam Takibi ve Görev Yönetimi Sistemi

Ayrık (decoupled) tam yığın (full-stack) mimariye sahip (`backend/` + `frontend/`, Docker gerektirmez), **14 iş kuralının tamamını (`İK-01`–`İK-14`)** ve **10 kullanım senaryosunu (`UC-01`–`UC-10`)** uçtan uca uygulayan web tabanlı devam ve görev yönetim sistemidir.

> **Not:** Vize aşamasında geliştirilen orijinal Java OOP referans kodları `java-reference/` klasöründe, vize tasarım diyagramları ve raporları ise `docs/` klasöründe korunmuştur.

---

## 1. Kullanılan Teknolojiler ve Mimari

- **Backend (`backend/`, Port: `5000`):** Node.js (>= 20), Express 4.21, TypeScript 5.8, Prisma ORM 6.10, PostgreSQL (>= 14), `jsonwebtoken`, `bcryptjs`, `zod`
- **Frontend (`frontend/`, Port: `3000`):** Next.js 15.3 (App Router), React 19, TypeScript 5.8, Tailwind CSS 3.4, `lucide-react`, `gsap`

```text
sirket-ici-devam-ve-gorev-sistemi/
├── backend/                  # Node.js + Express + TypeScript + Prisma ORM (Port 5000)
│   ├── prisma/
│   │   ├── schema.prisma     # 9 Enum + 11 Tablo Modeli (PostgreSQL)
│   │   └── seed.ts           # Varsayılan demo verileri ve sistem ayarları (Europe/Istanbul)
│   ├── scripts/
│   │   └── verify-all.ts     # 87 adet otomatik uçtan uca entegrasyon testi
│   └── src/
│       ├── config/           # Prisma istemci yapılandırması
│       ├── domain/           # Alan sınıfları ve iş kuralı doğrulayıcıları (İK-01..İK-14)
│       ├── middlewares/      # JWT kimlik doğrulama, RBAC yetki kontrolleri ve İK hata yakalayıcı
│       ├── controllers/      # Kimlik doğrulama, Devam, İzin, Görev ve Yönetim/Finans denetleyicileri
│       ├── routes/           # /api altındaki REST API uç noktaları
│       └── server.ts         # Express sunucu giriş noktası
├── frontend/                 # Next.js App Router + TypeScript + Tailwind CSS (Port 3000)
│   └── src/
│       ├── app/              # /login, /dashboard, /attendance, /leaves, /tasks, /admin-finance
│       ├── components/       # AlertBanner, StatusBadge, Sidebar, Topbar
│       ├── context/          # AuthContext (JWT, bildirimler ve aktif oturum yönetimi)
│       ├── services/         # SWR önbellek destekli tipli API istemcisi (/api/*)
│       └── types/            # Alan arayüzleri ve enum tanımları
├── java-reference/           # Orijinal Java OOP referans uygulaması
└── docs/                     # Vize tasarım diyagramları ve proje dokümanları
```

---

## 2. Ekip Görev Dağılımı ve Kod Sorumluluğu

Projedeki tüm alan modellerinin, denetleyicilerin, ara yazılımların ve arayüz sayfalarının kaynak kodlarında ilgili geliştiricinin `Ad Soyad - Öğrenci No` bilgisi yorum satırı olarak belirtilmiştir:

| Öğrenci Adı Soyadı | Öğrenci No | Sorumlu Olduğu Modüller, Sınıflar ve Kurallar |
| :--- | :--- | :--- |
| **Youssef AYOUBI** | `230404906` | `enums`, `Kullanici`, `Departman`, `Gorev`, `GorevGecmisi`, `Bildirim`, `İK-02`, `İK-11`, `İK-12`, `UC-06`, `UC-07` |
| **Ahmad Alamin** | `230404933` | `KonumServisi`, `KonumBilgisi`, `DevamKaydi`, `SistemAyarlari`, `İK-01`, `İK-03`–`İK-06`, `İK-13`, `UC-01`, `UC-02`, `UC-03`, `UC-08` |
| **Adnan Dervis** | `230404935` | `IzinTalebi`, izin oluşturma / zorunlu açıklama / tarih çakışma / iptal / onay akışları, `İK-08`–`İK-10`, `UC-04`, `UC-05` |
| **Mohamad BIRAHJAKLI** | `230404939` | `DevamDuzeltmeTalebi`, `IslemGecmisiLog`, `AylikMaliOzet`, `IKVeHesapSorumlusu`, `İK-07`, `İK-13`, `İK-14`, `UC-09`, `UC-10` |

---

## 3. Ön Gereksinimler

- **Node.js** `>= 20` ve `npm`
- **PostgreSQL** `>= 14` (yerel sunucu veya uzak PostgreSQL / Neon PostgreSQL — Docker gerektirmez)

---

## 4. Kurulum ve Çalıştırma Adımları

### A. Veritabanı ve Backend Kurulumu (`backend/`)

1. Backend klasörüne geçin ve bağımlılıkları yükleyin:
   ```bash
   cd backend
   npm install
   ```
2. `backend/.env.example` dosyasını kopyalayarak `backend/.env` dosyasını oluşturun ve veritabanı bağlantı bilgilerinizi girin:
   ```env
   PORT=5000
   DATABASE_URL="postgresql://postgres:SIFRENIZ@localhost:5432/sirket_devam_gorev?schema=public"
   JWT_SECRET="sirket-devam-gorev-super-gizli-anahtar-2026"
   JWT_EXPIRES_IN="12h"
   CORS_ORIGIN="http://localhost:3000"
   ```
3. **Veritabanı Tablolarının Otomatik Oluşturulması ve Başlangıç Verileri (Seed):**
   Veritabanı tabloları Prisma şeması üzerinden otomatik olarak oluşturulur. Aşağıdaki komutları sırasıyla çalıştırın:
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```
4. Backend sunucusunu başlatın (`http://localhost:5000`):
   ```bash
   npm run dev
   ```
5. TypeScript kontrolü ve 87 maddelik otomatik entegrasyon testlerini çalıştırmak için:
   ```bash
   npx tsc --noEmit
   npx tsx scripts/verify-all.ts
   ```

### B. Frontend Kurulumu (`frontend/`)

1. Frontend klasörüne geçin ve bağımlılıkları yükleyin:
   ```bash
   cd frontend
   npm install
   ```
2. `frontend/.env.example` dosyasından `frontend/.env.local` dosyasını oluşturun:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:5000/api
   ```
3. Frontend uygulamasını başlatın (`http://localhost:3000`):
   ```bash
   npm run dev
   ```

---

## 5. Demo Hesapları ve Varsayılan Sistem Ayarları

- **Tüm Demo Hesaplarının Ortak Şifresi:** `123456`

| Kullanıcı Adı | E-Posta | Rol | Durum | Yetki ve Test Kapsamı |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `admin@sirket.com` | `SISTEM_YONETICISI` | Aktif | Tam RBAC yönetimi, kullanıcı/rol/departman yönetimi, yönetici şifre sıfırlama (`UC-01`/`UC-10`), devam düzeltme onayları (`İK-07`), erken giriş yeşil puan onayları (`İK-13`), gün sonu devamsızlık işleme (`İK-06`), `SistemAyarlari`, işlem logları |
| `yonetici` | `yonetici@sirket.com` | `DEPARTMAN_YONETICISI` | Aktif | Departman izin onay ve iptalleri (`UC-05`), görev oluşturma/atama/inceleme (`UC-06`, `UC-08`), departman devam raporları (`UC-09`) |
| `ik` | `ik@sirket.com` | `IK_HESAP_SORUMLUSU` | Aktif | Şirket geneli devam ve bordro raporları, aylık mali özet hesaplama ve dönem kilitleme (`UC-09` / `İK-14`), işlem logları |
| `calisan` | `calisan@sirket.com` | `CALISAN` | Aktif | GPS konum doğrulamalı giriş/çıkış (`UC-02`, `UC-03`), devam düzeltme talebi (`İK-07`), izin talebi ve iptali (`UC-04`, `UC-05`), görev durumu güncelleme (`UC-07`) |
| `ik_uzmani` | `zeynep@sirket.com` | `CALISAN` | Aktif | `"İnsan Kaynakları ve Finans"` departmanı çalışanı (`İK-11` departman dışı görev atama engelini test etmek için) |
| `pasif_calisan` | `pasif@sirket.com` | `CALISAN` | Pasif | `İK-01` pasif kullanıcı giriş engelini ve `İK-11` pasif çalışana görev atama engelini test etmek için |

- **Varsayılan Ofis ve Konum Ayarları (`SistemAyarlari` — `SISTEM_YONETICISI` tarafından güncellenebilir):**
  - **Saat Dilimi:** `Europe/Istanbul` (`İK-04`)
  - **Mesai Saatleri:** `09:00` – `17:00` (Pazartesi – Cuma)
  - **Ofis Koordinatları:** Enlem `41.0082`, Boylam `28.9784`
  - **İzin Verilen Alan Yarıçapı (`kabulYaricapiMetre`):** `150` m (`İK-03`)
  - **Maksimum GPS Belirsizliği (`maksimumBelirsizlikMetre`):** `100` m (`İK-03`)
  - **Mali Kurallar:** `yesilPuanEsikDakika = 60`, `kirmiziPuanAltDakika = 60`, `asiriGecEsikDakika = 120`, `yesilPuanPrimTutari = 500 TL`, `kirmiziPuanKesintiTutari = 100 TL`

---

## 6. Kullanım Senaryoları (UC-01 – UC-10)

- **UC-01: Sisteme Giriş ve Oturum Yönetimi** (Aktör: Tüm Kullanıcılar | İlgili Kurallar: İK-01, İK-02 | Sorumlu: Ahmad Alamin - 230404933)
- **UC-02: Konum Doğrulamalı Mesai Giriş / Çıkış İşlemi** (Aktör: Çalışan, Departman Yöneticisi | İlgili Kurallar: İK-03, İK-04, İK-05, İK-13 | Sorumlu: Ahmad Alamin - 230404933)
- **UC-03: Günlük ve Aylık Devam Kayıtlarını Görüntüleme** (Aktör: Tüm Roller | İlgili Kurallar: İK-02, İK-06, İK-07 | Sorumlu: Ahmad Alamin - 230404933)
- **UC-04: İzin Talebi Oluşturma ve Bekleyen Talebi İptal Etme** (Aktör: Tüm Roller | İlgili Kurallar: İK-08, İK-10 | Sorumlu: Adnan Dervis - 230404935)
- **UC-05: İzin Taleplerini Değerlendirme (Onay / Ret) ve Onaylı İzin İptali** (Aktör: Departman Yöneticisi, Sistem Yöneticisi | İlgili Kurallar: İK-09, İK-10 | Sorumlu: Adnan Dervis - 230404935)
- **UC-06: Görev Oluşturmak ve Departman Çalışanına Atamak** (Aktör: Departman Yöneticisi, Sistem Yöneticisi | İlgili Kurallar: İK-02, İK-11 | Sorumlu: Youssef AYOUBI - 230404906)
- **UC-07: Görev Durumunu Güncellemek ve İncelemeye Göndermek** (Aktör: Atanan Çalışan | İlgili Kurallar: İK-02, İK-12 | Sorumlu: Youssef AYOUBI - 230404906)
- **UC-08: Görevi İncelemek, Onaylamak ve Düzeltme İstemek** (Aktör: İnceleme Sorumlusu | İlgili Kurallar: İK-12 | Sorumlu: Ahmad Alamin - 230404933)
- **UC-09: Aylık Mali Özet Hesaplama ve Dönem Kilitleme** (Aktör: İK ve Hesap Sorumlusu, Sistem Yöneticisi | İlgili Kurallar: İK-02, İK-13, İK-14 | Sorumlu: Mohamad BIRAHJAKLI - 230404939)
- **UC-10: Şirket Ayarları, Kullanıcı/Rol Yönetimi ve İşlem Geçmişi Logları** (Aktör: Sistem Yöneticisi | İlgili Kurallar: İK-01, İK-07, İK-13 | Sorumlu: Mohamad BIRAHJAKLI - 230404939)

---

## 7. Uygulanan İş Kuralları (`İK-01` – `İK-14`)

Herhangi bir iş kuralı ihlal edildiğinde işlem durdurulur; backend `{ success: false, rule: "IK-XX", message: "..." }` formatında `4xx` HTTP durum kodu döndürür ve arayüzde `<AlertBanner>` bileşeni ile kullanıcıya Türkçe reddedilme mesajı gösterilir:

- **`İK-01`:** Aktif hesap doğrulaması, minimum 6 karakter şifre zorunluluğu, `SISTEM_YONETICISI` hesabının kendini pasife alma engeli, şifremi unuttum bildirim akışı (`POST /api/auth/forgot-password-request`) ve yönetici geçici şifre sıfırlama (`PUT /api/admin-finance/users/:id/password`).
- **`İK-02`:** `CALISAN`, `DEPARTMAN_YONETICISI`, `IK_HESAP_SORUMLUSU` ve `SISTEM_YONETICISI` rolleri için rol tabanlı erişim kontrolü (RBAC) ve veri kapsamı izolasyonu (çalışanlar yalnızca kendi kayıtlarını, departman yöneticileri yalnızca kendi departmanlarını görür).
- **`İK-03`:** Haversine formülü ile ofis alanı mesafe doğrulaması ve GPS sinyal belirsizliği kontrolü (`dogrulukPayi <= maksimumBelirsizlikMetre` ve `mesafe + dogrulukPayi <= kabulYaricapiMetre`); sınır dışı veya yüksek belirsizlikli konumlar reddedilir.
- **`İK-04`:** Sunucu taraflı `Europe/Istanbul` zaman damgası zorunluluğu (istemci saatleri dikkate alınmaz; çıkış zamanı giriş zamanından önce olamaz).
- **`İK-05`:** Günlük tek giriş ve tek çıkış kuralı; aktif bir giriş kaydı olmadan çıkış işlemi yapılamaz.
- **`İK-06`:** Gün sonu `DEVAMSIZ` işaretleme işlemi (`POST /api/admin-finance/attendance/mark-absent`) yalnızca çalışma günlerinde çalıştırılabilir; hafta sonları reddedilir ve giriş yapmamış veya onaylı izni olmayan aktif çalışanlar `DEVAMSIZ` olarak işaretlenir.
- **`İK-07`:** Çalışanlar devam kayıtlarını doğrudan düzenleyemez; gerekçeli `DevamDuzeltmeTalebi` (`EKSIK_GIRIS`, `EKSIK_CIKIS`, `KONUM_HATASI`, ileri tarih engeli, mükerrer `BEKLIYOR` talebi engeli) oluşturur. `SISTEM_YONETICISI` zorunlu `kararGerekcesi` ile değerlendirir, onayda puanları yeniden hesaplar ve `IslemGecmisiLog` kaydı oluşturur.
- **`İK-08`:** Tam gün izin doğrulaması — bitiş tarihi başlangıç tarihinden önce olamaz, mevcut `BEKLIYOR`/`ONAYLANDI` izinlerle tarih çakışması engellenir ve `SAGLIK` (Sağlık/Rapor) ile `MAZERET` izinlerinde en az 3 karakterlik `aciklama` zorunlu tutulur (`YILLIK` ve `UCRETSIZ` izinlerde isteğe bağlıdır).
- **`İK-09`:** Kendi izin talebini onaylama/reddetme (öz-onay) yasağı; yönetici izinleri yalnızca başka bir `SISTEM_YONETICISI` tarafından değerlendirilebilir veya iptal edilebilir ve ret işleminde `retGerekcesi` zorunludur.
- **`İK-10`:** Bekleyen (`BEKLIYOR`) izinler çalışan tarafından doğrudan iptal edilebilir; onaylanmış (`ONAYLANDI`) izinlerin iptali yetkili yönetici onayı gerektirir. Onaylı izin günlerinde işe giriş engellenir ve çalışan `DEVAMSIZ` / kırmızı puan cezasından muaf tutulur.
- **`İK-11`:** Görevler yalnızca ilgili hedef departmandaki aktif çalışanlara atanabilir (`DEPARTMAN_YONETICISI` yalnızca kendi departmanına atama yapabilir; pasif veya departman dışı atamalar reddedilir).
- **`İK-12`:** Çalışanlar görev durumunu doğrudan `TAMAMLANDI` yapamaz (ATANDI / DEVAM_EDIYOR → INCELEME_BEKLIYOR akışı zorunludur). Yalnızca atanan `incelemeSorumlusu` görevi onaylayabilir (`TAMAMLANDI`) veya zorunlu `retGerekcesi` ile revizyon isteyebilir (`DUZELTME_ISTENDI`); tüm adımlar `GorevGecmisi` tablosunda kayıt altına alınır.
- **`İK-13`:** Sunucu taraflı dakiklik puanlaması (`<= -60` dk erken girişte aday yeşil puan oluşturulur ve yalnızca `SISTEM_YONETICISI` tarafından kesinleştirilir; `60–119` dk gecikmede `GEC` + `kirmiziPuan: 1`; `>= 120` dk gecikmede `ASIRI_GEC`).
- **`İK-14`:** `IK_HESAP_SORUMLUSU` aylık `AylikMaliOzet` tablosunu hesaplar ve dönemi kilitler (her 5 kesinleşmiş yeşil puan = 1 prim hakkı, sonraki aya devretmez; kırmızı puan kesintileri uygulanır; `kilitliMi = true`). Kilitlenen dönemlerde geriye dönük düzeltme, puan onayı veya `DEVAMSIZ` ekleme işlemleri engellenir.
