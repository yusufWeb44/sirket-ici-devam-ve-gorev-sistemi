// Ahmad Alamin - 230404933 (SistemAyarlari, DevamKaydi ve IK-04, IK-05, IK-06, IK-13 Kurallari)
// Mohamad BIRAHJAKLI - 230404939 (Duzeltme uygulamasi ve puan yeniden hesaplama entegrasyonu)
import { DevamDurumu, KuralIhlaliHatasi } from "./enums";
import { KonumBilgisi, KonumServisi } from "./KonumServisi";

export interface SistemAyarlariVerisi {
  ayarId: number;
  sirketEnlem: number;
  sirketBoylam: number;
  kabulYaricapiMetre: number;
  maksimumBelirsizlikMetre: number;
  mesaiBaslangic: string;
  mesaiBitis: string;
  calismaGunleri: string[];
  yesilPuanEsikDakika: number;
  kirmiziPuanAltDakika: number;
  asiriGecEsikDakika: number;
  yesilPuanPrimTutari: number;
  kirmiziPuanKesintiTutari: number;
  zamanDilimi: string;
}

const HAFTANIN_GUNLERI = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

export class DevamKaydiServisi {
  // IK-04: Tum devam islemlerinde istemci saati yerine Europe/Istanbul sunucu zamani kullanilir.
  public static sunucuZamaniGetir(zamanDilimi = "Europe/Istanbul"): {
    instant: Date;
    tarihStr: string;
    tarihUtcDate: Date;
    dakikaCinsindenSaat: number;
    haftaGunu: string;
  } {
    const bolge = zamanDilimi && zamanDilimi.trim() ? zamanDilimi.trim() : "Europe/Istanbul";
    const now = new Date();

    const parcalar = new Intl.DateTimeFormat("en-CA", {
      timeZone: bolge,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    }).formatToParts(now);

    const getVal = (type: string) => parcalar.find((p) => p.type === type)?.value ?? "00";
    const year = Number(getVal("year"));
    const month = Number(getVal("month"));
    const day = Number(getVal("day"));
    const hour = Number(getVal("hour")) % 24;
    const minute = Number(getVal("minute"));

    const tarihStr = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const tarihUtcDate = new Date(Date.UTC(year, month - 1, day));
    const haftaGunu = HAFTANIN_GUNLERI[tarihUtcDate.getUTCDay()];

    return {
      instant: now,
      tarihStr,
      tarihUtcDate,
      dakikaCinsindenSaat: hour * 60 + minute,
      haftaGunu,
    };
  }

  public static zamanDilimindeTarihVeDakika(
    zaman: Date,
    zamanDilimi = "Europe/Istanbul"
  ): { tarihStr: string; tarihUtcDate: Date; dakikaCinsindenSaat: number } {
    const parcalar = new Intl.DateTimeFormat("en-CA", {
      timeZone: zamanDilimi || "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(zaman);

    const getVal = (type: string) => parcalar.find((p) => p.type === type)?.value ?? "00";
    const year = Number(getVal("year"));
    const month = Number(getVal("month"));
    const day = Number(getVal("day"));
    const hour = Number(getVal("hour")) % 24;
    const minute = Number(getVal("minute"));

    return {
      tarihStr: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      tarihUtcDate: new Date(Date.UTC(year, month - 1, day)),
      dakikaCinsindenSaat: hour * 60 + minute,
    };
  }

  public static saatMetniniDakikayaCevir(saatMetni: string): number {
    const [saatStr, dakikaStr] = saatMetni.split(":");
    const saat = Number(saatStr);
    const dakika = Number(dakikaStr);
    if (!Number.isFinite(saat) || !Number.isFinite(dakika)) {
      throw new KuralIhlaliHatasi("IK-13", `Gecersiz mesai saati formati: ${saatMetni}`, 400);
    }
    return saat * 60 + dakika;
  }

  // IK-06: Verilen tarihin calisma gunu olup olmadigini kontrol eder.
  public static calismaGunuMu(tarihUtcDate: Date, ayarlar: SistemAyarlariVerisi): boolean {
    const gunAdi = HAFTANIN_GUNLERI[tarihUtcDate.getUTCDay()];
    return ayarlar.calismaGunleri.includes(gunAdi);
  }

  // IK-13: Mesai baslangic saatine gore devam durumu ve puanlari hesaplar.
  // - >= 60 dk erken: ERKEN, adayYesilPuan = 1 (kesinlesenYesilPuan yonetici onayina kadar 0 kalir)
  // - (-60..0] dk: ZAMANINDA
  // - (0..59] dk gec: GEC (kirmiziPuan = 0)
  // - 60..119 dk gec: GEC + kirmiziPuan = 1
  // - >= 120 dk gec: ASIRI_GEC (siyah gosterim, kirmiziPuan = 0)
  public static durumuVePuanlariHesapla(
    girisDakika: number,
    ayarlar: SistemAyarlariVerisi,
    erkenGirisOnaylandiMi = false
  ): { durum: DevamDurumu; adayYesilPuan: number; kesinlesenYesilPuan: number; kirmiziPuan: number } {
    const mesaiBaslangicDakika = this.saatMetniniDakikayaCevir(ayarlar.mesaiBaslangic);
    const farkDakika = girisDakika - mesaiBaslangicDakika;

    const erkenEsik = ayarlar.yesilPuanEsikDakika > 0 ? ayarlar.yesilPuanEsikDakika : 60;
    const kirmiziAlt = ayarlar.kirmiziPuanAltDakika > 0 ? ayarlar.kirmiziPuanAltDakika : 60;
    const asiriGecEsik = ayarlar.asiriGecEsikDakika > 0 ? ayarlar.asiriGecEsikDakika : 120;

    if (farkDakika <= -erkenEsik) {
      return {
        durum: DevamDurumu.ERKEN,
        adayYesilPuan: 1,
        kesinlesenYesilPuan: erkenGirisOnaylandiMi ? 1 : 0,
        kirmiziPuan: 0,
      };
    }
    if (farkDakika <= 0) {
      return { durum: DevamDurumu.ZAMANINDA, adayYesilPuan: 0, kesinlesenYesilPuan: 0, kirmiziPuan: 0 };
    }
    if (farkDakika < kirmiziAlt) {
      return { durum: DevamDurumu.GEC, adayYesilPuan: 0, kesinlesenYesilPuan: 0, kirmiziPuan: 0 };
    }
    if (farkDakika < asiriGecEsik) {
      return { durum: DevamDurumu.GEC, adayYesilPuan: 0, kesinlesenYesilPuan: 0, kirmiziPuan: 1 };
    }
    return { durum: DevamDurumu.ASIRI_GEC, adayYesilPuan: 0, kesinlesenYesilPuan: 0, kirmiziPuan: 0 };
  }

  // IK-03, IK-04, IK-05, IK-13: Ise giris oncesi tum kurallari dogrular.
  public static iseGirisHazirla(params: {
    mevcutGunKaydiVarMi: boolean;
    onayliIzinVarMi: boolean;
    konum: KonumBilgisi;
    ayarlar: SistemAyarlariVerisi;
  }) {
    // IK-03: Konum sirket yaricapi ve GPS dogruluk payi sinirinda olmalidir.
    KonumServisi.konumDogrula(params.konum, params.ayarlar);

    // IK-05: Ayni calisma gununde ikinci kez ise giris yapilamaz.
    if (params.mevcutGunKaydiVarMi) {
      throw new KuralIhlaliHatasi("IK-05", "Bugun icin zaten aktif bir ise giris kaydiniz bulunuyor.", 400);
    }

    // IK-10: Onayli izinli olunan gunde bilgi amacli giris engeli.
    if (params.onayliIzinVarMi) {
      throw new KuralIhlaliHatasi("IK-10", "Bugun onaylanmis tam gun izniniz oldugu icin giris kaydi acilamaz.", 400);
    }

    // IK-04: Sunucu saati Europe/Istanbul olarak alinir.
    const sunucu = this.sunucuZamaniGetir(params.ayarlar.zamanDilimi);
    const puanlama = this.durumuVePuanlariHesapla(sunucu.dakikaCinsindenSaat, params.ayarlar, false);

    return {
      tarih: sunucu.tarihUtcDate,
      girisZamani: sunucu.instant,
      ...puanlama,
    };
  }

  // IK-03, IK-04, IK-05: Ise cikis oncesi giris varligi, tek cikis ve konum kontrolu.
  public static iseCikisHazirla(params: {
    mevcutKayit: { girisZamani: Date | null; cikisZamani: Date | null } | null;
    konum: KonumBilgisi;
    ayarlar: SistemAyarlariVerisi;
  }) {
    // IK-05: Giris kaydi olmadan cikis yapilamaz.
    if (!params.mevcutKayit || !params.mevcutKayit.girisZamani) {
      throw new KuralIhlaliHatasi("IK-05", "Bugune ait ise giris kaydi bulunmadan cikis yapilamaz.", 400);
    }

    // IK-05: Ayni gun ikinci cikis engellenir.
    if (params.mevcutKayit.cikisZamani) {
      throw new KuralIhlaliHatasi("IK-05", "Bugun icin zaten ise cikis kaydi olusturulmus.", 400);
    }

    // IK-03: Cikis aninda da gecerli sirket konumu gerekir.
    KonumServisi.konumDogrula(params.konum, params.ayarlar);

    // IK-04: Sunucu saati Europe/Istanbul olarak alinir ve giristen once olamaz.
    const sunucu = this.sunucuZamaniGetir(params.ayarlar.zamanDilimi);
    if (sunucu.instant.getTime() < params.mevcutKayit.girisZamani.getTime()) {
      throw new KuralIhlaliHatasi("IK-04", "Cikis zamani giris zamanindan once olamaz.", 400);
    }

    return {
      cikisZamani: sunucu.instant,
    };
  }

  // IK-06: Calisma gununde girisi ve onayli izni olmayan calisan icin DEVAMSIZ kontrolu.
  public static devamsizlikUygunMu(params: {
    tarihUtcDate: Date;
    mevcutKayitVarMi: boolean;
    onayliIzinVarMi: boolean;
    ayarlar: SistemAyarlariVerisi;
  }): void {
    // IK-06: Tatiller ve calisma disi gunler devamsiz sayilmaz.
    if (!this.calismaGunuMu(params.tarihUtcDate, params.ayarlar)) {
      throw new KuralIhlaliHatasi("IK-06", "Secilen tarih calisma gunu olmadigi icin devamsiz isaretlenemez.", 400);
    }

    // IK-06 / IK-10: Giris kaydi veya onayli izin varsa devamsiz kaydi olusturulamaz.
    if (params.mevcutKayitVarMi) {
      throw new KuralIhlaliHatasi("IK-06", "Bu tarihte zaten devam kaydi bulunuyor.", 400);
    }
    if (params.onayliIzinVarMi) {
      throw new KuralIhlaliHatasi("IK-10", "Onayli izin gunu devamsizlik olarak isaretlenemez.", 400);
    }
  }
}
