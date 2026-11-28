// Ahmad Alamin - 230404933 (Varsayilan sirket ayarlari ve devam verisi)
// Youssef AYOUBI - 230404906 (Departmanlar, roller ve ornek gorevler)
// Adnan Dervis - 230404935 (Ornek izin talepleri)
// Mohamad BIRAHJAKLI - 230404939 (Duzeltme talebi ve erken giris verisi)
import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  BildirimTuru,
  DevamDurumu,
  DuzeltmeTuru,
  GorevDurumu,
  IzinDurumu,
  IzinTuru,
  Oncelik,
  PrismaClient,
  Rol,
  TalepDurumu,
} from "@prisma/client";

const prisma = new PrismaClient();

function utcDate(yil: number, ay: number, gun: number): Date {
  return new Date(Date.UTC(yil, ay - 1, gun));
}

async function main() {
  console.log("Veritabani baslangic verileri (seed) yukleniyor...");

  // 1. Sistem Ayarlari (Istanbul merkezli tek sirket, 09:00-17:00)
  const ayarSayisi = await prisma.sistemAyarlari.count();
  if (ayarSayisi === 0) {
    await prisma.sistemAyarlari.create({
      data: {
        ayarId: 1,
        sirketEnlem: 41.0082,
        sirketBoylam: 28.9784,
        kabulYaricapiMetre: 150,
        maksimumBelirsizlikMetre: 100,
        mesaiBaslangic: "09:00",
        mesaiBitis: "17:00",
        calismaGunleri: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
        yesilPuanEsikDakika: 60,
        kirmiziPuanAltDakika: 60,
        asiriGecEsikDakika: 120,
        yesilPuanPrimTutari: 500,
        kirmiziPuanKesintiTutari: 100,
        zamanDilimi: "Europe/Istanbul",
      },
    });
  }

  // 2. Departmanlar (2 departman)
  const yazilimDept = await prisma.departman.upsert({
    where: { departmanAdi: "Yazilim Gelistirme" },
    update: {},
    create: {
      departmanAdi: "Yazilim Gelistirme",
      aktifMi: true,
      olusturmaTarihi: utcDate(2026, 1, 5),
    },
  });

  const ikDept = await prisma.departman.upsert({
    where: { departmanAdi: "Insan Kaynaklari ve Finans" },
    update: {},
    create: {
      departmanAdi: "Insan Kaynaklari ve Finans",
      aktifMi: true,
      olusturmaTarihi: utcDate(2026, 1, 5),
    },
  });

  const ortakSifreHash = await bcrypt.hash("123456", 10);

  // 3. Kullanicilar (4 farkli rol + IK-11/IK-01 testi icin pasif/diger departman hesaplari)
  const admin = await prisma.kullanici.upsert({
    where: { kullaniciAdi: "admin" },
    update: {},
    create: {
      kullaniciAdi: "admin",
      sifreHash: ortakSifreHash,
      ad: "Yusuf",
      soyad: "Ayoubi",
      eposta: "admin@sirket.com",
      telefon: "+90 555 100 0001",
      rol: Rol.SISTEM_YONETICISI,
      aktifMi: true,
      unvan: "Sistem Yoneticisi",
      temelUcret: 65000,
      yetkiSeviyesi: "TAM_YETKI",
      departmanId: yazilimDept.departmanId,
    },
  });

  const yonetici = await prisma.kullanici.upsert({
    where: { kullaniciAdi: "yonetici" },
    update: {},
    create: {
      kullaniciAdi: "yonetici",
      sifreHash: ortakSifreHash,
      ad: "Ahmad",
      soyad: "Alamin",
      eposta: "yonetici@sirket.com",
      telefon: "+90 555 100 0002",
      rol: Rol.DEPARTMAN_YONETICISI,
      aktifMi: true,
      unvan: "Yazilim Departman Yoneticisi",
      temelUcret: 58000,
      departmanId: yazilimDept.departmanId,
      yonetilenDepartmanId: yazilimDept.departmanId,
    },
  });

  await prisma.departman.update({
    where: { departmanId: yazilimDept.departmanId },
    data: { yoneticiId: yonetici.kullaniciId },
  });

  const ikSorumlusu = await prisma.kullanici.upsert({
    where: { kullaniciAdi: "ik" },
    update: {},
    create: {
      kullaniciAdi: "ik",
      sifreHash: ortakSifreHash,
      ad: "Mohamad",
      soyad: "Birahjakli",
      eposta: "ik@sirket.com",
      telefon: "+90 555 100 0003",
      rol: Rol.IK_HESAP_SORUMLUSU,
      aktifMi: true,
      unvan: "IK ve Hesap Sorumlusu",
      temelUcret: 52000,
      sorumlulukAlani: "Sirket Geneli Mali Ozet ve Raporlama",
      departmanId: ikDept.departmanId,
    },
  });

  await prisma.departman.update({
    where: { departmanId: ikDept.departmanId },
    data: { yoneticiId: ikSorumlusu.kullaniciId },
  });

  const calisan = await prisma.kullanici.upsert({
    where: { kullaniciAdi: "calisan" },
    update: {},
    create: {
      kullaniciAdi: "calisan",
      sifreHash: ortakSifreHash,
      ad: "Adnan",
      soyad: "Dervis",
      eposta: "calisan@sirket.com",
      telefon: "+90 555 100 0004",
      rol: Rol.CALISAN,
      aktifMi: true,
      unvan: "Yazilim Muhendisi",
      temelUcret: 42000,
      departmanId: yazilimDept.departmanId,
    },
  });

  // IK-11 ve IK-01 negatif senaryo testleri icin pasif calisan ve diger departman calisani
  await prisma.kullanici.upsert({
    where: { kullaniciAdi: "pasif_calisan" },
    update: {},
    create: {
      kullaniciAdi: "pasif_calisan",
      sifreHash: ortakSifreHash,
      ad: "Mehmet",
      soyad: "Pasif",
      eposta: "pasif@sirket.com",
      telefon: "+90 555 100 0005",
      rol: Rol.CALISAN,
      aktifMi: false,
      unvan: "Eski Uzman",
      temelUcret: 35000,
      departmanId: yazilimDept.departmanId,
    },
  });

  await prisma.kullanici.upsert({
    where: { kullaniciAdi: "ik_uzmani" },
    update: {},
    create: {
      kullaniciAdi: "ik_uzmani",
      sifreHash: ortakSifreHash,
      ad: "Zeynep",
      soyad: "Kaya",
      eposta: "zeynep@sirket.com",
      telefon: "+90 555 100 0006",
      rol: Rol.CALISAN,
      aktifMi: true,
      unvan: "IK Uzmani",
      temelUcret: 38000,
      departmanId: ikDept.departmanId,
    },
  });

  // 4. Ornek Devam Kayitlari (Gecmis ay/gunler - bugun bos birakilir ki UC-02 canli test edilebilsin)
  const mevcutKayit = await prisma.devamKaydi.findFirst({
    where: { calisanId: calisan.kullaniciId },
  });

  if (!mevcutKayit) {
    const k1 = await prisma.devamKaydi.create({
      data: {
        calisanId: calisan.kullaniciId,
        tarih: utcDate(2026, 11, 2),
        girisZamani: new Date("2026-11-02T07:50:00+03:00"),
        cikisZamani: new Date("2026-11-02T17:10:00+03:00"),
        girisEnlem: 41.0083,
        girisBoylam: 28.9785,
        girisDogrulukPayi: 12,
        girisOlcumZamani: new Date("2026-11-02T07:50:00+03:00"),
        cikisEnlem: 41.0083,
        cikisBoylam: 28.9785,
        cikisDogrulukPayi: 15,
        cikisOlcumZamani: new Date("2026-11-02T17:10:00+03:00"),
        durum: DevamDurumu.ERKEN,
        adayYesilPuan: 1,
        kesinlesenYesilPuan: 1,
        kirmiziPuan: 0,
        erkenGirisOnaylandiMi: true,
      },
    });

    await prisma.devamKaydi.create({
      data: {
        calisanId: calisan.kullaniciId,
        tarih: utcDate(2026, 11, 3),
        girisZamani: new Date("2026-11-03T07:45:00+03:00"),
        cikisZamani: new Date("2026-11-03T17:05:00+03:00"),
        girisEnlem: 41.0084,
        girisBoylam: 28.9786,
        girisDogrulukPayi: 10,
        girisOlcumZamani: new Date("2026-11-03T07:45:00+03:00"),
        durum: DevamDurumu.ERKEN,
        adayYesilPuan: 1,
        kesinlesenYesilPuan: 0,
        kirmiziPuan: 0,
        erkenGirisOnaylandiMi: false,
      },
    });

    const eksikCikisKayit = await prisma.devamKaydi.create({
      data: {
        calisanId: calisan.kullaniciId,
        tarih: utcDate(2026, 11, 4),
        girisZamani: new Date("2026-11-04T08:58:00+03:00"),
        cikisZamani: null,
        girisEnlem: 41.0082,
        girisBoylam: 28.9784,
        girisDogrulukPayi: 10,
        girisOlcumZamani: new Date("2026-11-04T08:58:00+03:00"),
        durum: DevamDurumu.ZAMANINDA,
        adayYesilPuan: 0,
        kesinlesenYesilPuan: 0,
        kirmiziPuan: 0,
        erkenGirisOnaylandiMi: false,
      },
    });

    await prisma.devamKaydi.create({
      data: {
        calisanId: calisan.kullaniciId,
        tarih: utcDate(2026, 11, 5),
        girisZamani: new Date("2026-11-05T10:15:00+03:00"),
        cikisZamani: new Date("2026-11-05T17:30:00+03:00"),
        girisEnlem: 41.0082,
        girisBoylam: 28.9784,
        girisDogrulukPayi: 14,
        girisOlcumZamani: new Date("2026-11-05T10:15:00+03:00"),
        durum: DevamDurumu.GEC,
        adayYesilPuan: 0,
        kesinlesenYesilPuan: 0,
        kirmiziPuan: 1,
        erkenGirisOnaylandiMi: false,
      },
    });

    // Bekleyen ornek devam duzeltme talebi (IK-07)
    await prisma.devamDuzeltmeTalebi.create({
      data: {
        calisanId: calisan.kullaniciId,
        devamKaydiId: eksikCikisKayit.kayitId,
        tarih: utcDate(2026, 11, 4),
        duzeltmeTuru: DuzeltmeTuru.EKSIK_CIKIS,
        gerekce: "Aksam elektrik kesintisi nedeniyle cikis islemi yapilamadi.",
        durum: TalepDurumu.BEKLIYOR,
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: admin.kullaniciId,
        islemTuru: "ERKEN_GIRIS_KARARI",
        hedefKayitId: k1.kayitId,
        eskiDeger: "Kesinlesen yesil=0",
        yeniDeger: "Kesinlesen yesil=1",
        gerekce: "Planli erken bakim calismasi onaylandi.",
      },
    });
  }

  // 5. Ornek Izin Talepleri (IK-08, IK-09, IK-10)
  const mevcutIzin = await prisma.izinTalebi.findFirst({
    where: { calisanId: calisan.kullaniciId },
  });

  if (!mevcutIzin) {
    await prisma.izinTalebi.create({
      data: {
        calisanId: calisan.kullaniciId,
        baslangicTarihi: utcDate(2026, 12, 21),
        bitisTarihi: utcDate(2026, 12, 23),
        izinTuru: IzinTuru.YILLIK,
        aciklama: "Aile ziyareti icin yillik izin talebi",
        durum: IzinDurumu.BEKLIYOR,
      },
    });

    await prisma.izinTalebi.create({
      data: {
        calisanId: calisan.kullaniciId,
        baslangicTarihi: utcDate(2026, 11, 16),
        bitisTarihi: utcDate(2026, 11, 17),
        izinTuru: IzinTuru.MAZERET,
        aciklama: "Onaylanmis mazeret izni",
        durum: IzinDurumu.ONAYLANDI,
        onaylayanYoneticiId: yonetici.kullaniciId,
        kararZamani: new Date(),
      },
    });
  }

  // 6. Ornek Gorevler (IK-11, IK-12)
  const mevcutGorev = await prisma.gorev.findFirst();
  if (!mevcutGorev) {
    const gorev1 = await prisma.gorev.create({
      data: {
        baslik: "REST API Guvenlik Testleri",
        aciklama: "JWT ve rol bazli erisim kontrollerinin dogrulanmasi",
        oncelik: Oncelik.YUKSEK,
        sonTeslimTarihi: utcDate(2026, 12, 15),
        hedefDepartmanId: yazilimDept.departmanId,
        atananCalisanId: calisan.kullaniciId,
        incelemeSorumlusuId: yonetici.kullaniciId,
        durum: GorevDurumu.DEVAM_EDIYOR,
      },
    });

    await prisma.gorevGecmisi.createMany({
      data: [
        {
          gorevId: gorev1.gorevId,
          oncekiDurum: GorevDurumu.YENI,
          yeniDurum: GorevDurumu.ATANDI,
          islemYapanId: yonetici.kullaniciId,
          yorum: "Gorev yazilim muhendisine atandi.",
        },
        {
          gorevId: gorev1.gorevId,
          oncekiDurum: GorevDurumu.ATANDI,
          yeniDurum: GorevDurumu.DEVAM_EDIYOR,
          islemYapanId: calisan.kullaniciId,
          yorum: "Calismaya baslandi.",
        },
      ],
    });

    const gorev2 = await prisma.gorev.create({
      data: {
        baslik: "Konum Dogrulama Raporu",
        aciklama: "Haversine sapma degerlerinin incelenmesi",
        oncelik: Oncelik.ORTA,
        sonTeslimTarihi: utcDate(2026, 12, 10),
        hedefDepartmanId: yazilimDept.departmanId,
        atananCalisanId: calisan.kullaniciId,
        incelemeSorumlusuId: yonetici.kullaniciId,
        durum: GorevDurumu.INCELEME_BEKLIYOR,
      },
    });

    await prisma.gorevGecmisi.create({
      data: {
        gorevId: gorev2.gorevId,
        oncekiDurum: GorevDurumu.DEVAM_EDIYOR,
        yeniDurum: GorevDurumu.INCELEME_BEKLIYOR,
        islemYapanId: calisan.kullaniciId,
        yorum: "Rapor tamamlandi, yonetici incelemesi bekleniyor.",
      },
    });

    await prisma.gorev.create({
      data: {
        baslik: "Veritabani Yedekleme Plani",
        aciklama: "Henuz atanmamis yeni departman gorevi",
        oncelik: Oncelik.DUSUK,
        sonTeslimTarihi: utcDate(2026, 12, 28),
        hedefDepartmanId: yazilimDept.departmanId,
        atananCalisanId: null,
        incelemeSorumlusuId: yonetici.kullaniciId,
        durum: GorevDurumu.YENI,
      },
    });

    await prisma.bildirim.createMany({
      data: [
        {
          aliciKullaniciId: calisan.kullaniciId,
          baslik: "Yeni Gorev Atandi",
          mesaj: "REST API Guvenlik Testleri gorevi size atandi.",
          tur: BildirimTuru.GOREV_ATAMA,
          ilgiliKayitId: gorev1.gorevId,
        },
        {
          aliciKullaniciId: yonetici.kullaniciId,
          baslik: "Gorev Inceleme Bekliyor",
          mesaj: "Konum Dogrulama Raporu incelemenizi bekliyor.",
          tur: BildirimTuru.GOREV_INCELEME,
          ilgiliKayitId: gorev2.gorevId,
        },
      ],
    });
  }

  console.log("Seed islemi basariyla tamamlandi.");
  console.log("Demo hesaplar (Sifre: 123456): admin, yonetici, ik, calisan");
}

main()
  .catch((e) => {
    console.error("Seed hatasi:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
