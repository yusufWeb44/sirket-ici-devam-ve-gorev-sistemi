// Mohamad BIRAHJAKLI - 230404939 (DevamDuzeltmeTalebi, IslemGecmisiLog, AylikMaliOzet ve IK-07, IK-13, IK-14 Kurallari)
import { DevamDurumu, DuzeltmeTuru, IzinDurumu, KuralIhlaliHatasi, TalepDurumu } from "./enums";
import { DevamKaydiServisi, SistemAyarlariVerisi } from "./DevamKaydi";

export interface MaliOzetDevamKaydi {
  kayitId: number;
  calisanId: number;
  tarih: Date;
  durum: DevamDurumu;
  kesinlesenYesilPuan: number;
  kirmiziPuan: number;
}

export interface MaliOzetIzinKaydi {
  calisanId: number;
  baslangicTarihi: Date;
  bitisTarihi: Date;
  durum: IzinDurumu;
}

export class DuzeltmeTalebiServisi {
  // IK-07: Calisan kendi kaydi icin gerekceli duzeltme talebi olusturur; dogrudan kaydi degistiremez.
  public static olusturmaKurallariniDogrula(params: {
    tarihUtcDate: Date;
    bugunUtcDate: Date;
    duzeltmeTuru: DuzeltmeTuru;
    gerekce: string;
    mevcutKayit: { girisZamani: Date | null; cikisZamani: Date | null } | null;
    bekleyenAyniTurVarMi: boolean;
  }): void {
    if (!params.gerekce || params.gerekce.trim().length === 0) {
      throw new KuralIhlaliHatasi("IK-07", "Devam duzeltme talebi icin gerekce belirtilmesi zorunludur.", 400);
    }

    if (params.tarihUtcDate.getTime() > params.bugunUtcDate.getTime()) {
      throw new KuralIhlaliHatasi("IK-07", "Gelecek tarihli bir gun icin devam duzeltme talebi acilamaz.", 400);
    }

    if (params.bekleyenAyniTurVarMi) {
      throw new KuralIhlaliHatasi("IK-07", "Bu tarih ve talep turu icin zaten bekleyen bir talebiniz bulunuyor.", 400);
    }

    if (params.duzeltmeTuru === DuzeltmeTuru.EKSIK_GIRIS && params.mevcutKayit?.girisZamani) {
      throw new KuralIhlaliHatasi("IK-07", "Secilen tarihte zaten giris saati mevcut, EKSIK_GIRIS talebi acilamaz.", 400);
    }

    if (
      params.duzeltmeTuru === DuzeltmeTuru.EKSIK_CIKIS &&
      (!params.mevcutKayit || !params.mevcutKayit.girisZamani || params.mevcutKayit.cikisZamani)
    ) {
      throw new KuralIhlaliHatasi(
        "IK-07",
        "EKSIK_CIKIS talebi yalnizca girisi olup cikisi eksik kalmis gunler icin olusturulabilir.",
        400
      );
    }
  }

  // IK-07: Sistem Yoneticisi gerekceli karar verir; onayda duzeltilen saatler ayni gune ait olmalidir.
  public static kararKurallariniDogrula(params: {
    talepDurumu: TalepDurumu;
    duzeltmeTuru: DuzeltmeTuru;
    talepTarihiStr: string;
    onay: boolean;
    kararGerekcesi: string;
    mevcutGiris: Date | null;
    mevcutCikis: Date | null;
    duzeltilmisGiris?: Date | null;
    duzeltilmisCikis?: Date | null;
    zamanDilimi: string;
  }): { yeniGiris: Date | null; yeniCikis: Date | null } {
    if (params.talepDurumu !== TalepDurumu.BEKLIYOR) {
      throw new KuralIhlaliHatasi("IK-07", "Yalnizca BEKLIYOR durumundaki duzeltme talepleri karara baglanabilir.", 400);
    }

    // IK-07: Onay ve ret kararlari icin gerekce alani zorunludur.
    if (!params.kararGerekcesi || params.kararGerekcesi.trim().length === 0) {
      throw new KuralIhlaliHatasi("IK-07", "Karar icin gerekce girilmesi zorunludur.", 400);
    }

    if (!params.onay) {
      return { yeniGiris: params.mevcutGiris, yeniCikis: params.mevcutCikis };
    }

    const giris = params.duzeltilmisGiris ?? params.mevcutGiris;
    const cikis = params.duzeltilmisCikis ?? params.mevcutCikis;

    if (!giris) {
      throw new KuralIhlaliHatasi("IK-07", "Onaylanacak devam kaydinda gecerli bir giris saati bulunmalidir.", 400);
    }

    const girisParca = DevamKaydiServisi.zamanDilimindeTarihVeDakika(giris, params.zamanDilimi);
    if (girisParca.tarihStr !== params.talepTarihiStr) {
      throw new KuralIhlaliHatasi("IK-07", "Duzeltilen giris saati talep edilen gune ait olmalidir.", 400);
    }

    if (cikis) {
      const cikisParca = DevamKaydiServisi.zamanDilimindeTarihVeDakika(cikis, params.zamanDilimi);
      if (cikisParca.tarihStr !== params.talepTarihiStr) {
        throw new KuralIhlaliHatasi("IK-07", "Duzeltilen cikis saati talep edilen gune ait olmalidir.", 400);
      }
      if (cikis.getTime() < giris.getTime()) {
        throw new KuralIhlaliHatasi("IK-07", "Duzeltilen cikis zamani giris zamanindan once olamaz.", 400);
      }
    }

    if (params.duzeltmeTuru === DuzeltmeTuru.EKSIK_GIRIS && !params.duzeltilmisGiris) {
      throw new KuralIhlaliHatasi("IK-07", "EKSIK_GIRIS onayinda duzeltilmis giris saati girilmelidir.", 400);
    }

    if (params.duzeltmeTuru === DuzeltmeTuru.EKSIK_CIKIS && !params.duzeltilmisCikis) {
      throw new KuralIhlaliHatasi("IK-07", "EKSIK_CIKIS onayinda duzeltilmis cikis saati girilmelidir.", 400);
    }

    return { yeniGiris: giris, yeniCikis: cikis ?? null };
  }
}

export class AylikMaliOzetServisi {
  private static readonly PRIM_ICIN_YESIL_PUAN = 5;

  // IK-14: Kilitli mali ozet uzerinde hicbir degisiklik yapilamaz.
  public static kilitKontrolu(kilitliMi: boolean): void {
    if (kilitliMi) {
      throw new KuralIhlaliHatasi(
        "IK-14",
        "Bu doneme ait aylik mali ozet kilitlenmistir. Kilitli donem kayitlari degistirilemez ve yeniden hesaplanamaz.",
        400
      );
    }
  }

  // IK-14 & IK-10: Onayli izin gunleri devamsizlik/kirmizi puan kesintisi olusturmaz;
  // her 5 kesinlesen yesil puan prim, her kirmizi puan kesinti uretir ve artan puan sonraki aya devretmez.
  public static maliOzetHesapla(params: {
    calisanId: number;
    yil: number;
    ay: number;
    temelUcret: number;
    kayitlar: MaliOzetDevamKaydi[];
    izinler: MaliOzetIzinKaydi[];
    ayarlar: SistemAyarlariVerisi;
  }) {
    if (params.yil < 2000 || params.yil > 2100 || params.ay < 1 || params.ay > 12) {
      throw new KuralIhlaliHatasi("IK-14", "Gecersiz yil veya ay degeri.", 400);
    }

    const ayBaslangic = new Date(Date.UTC(params.yil, params.ay - 1, 1));
    const aySonu = new Date(Date.UTC(params.yil, params.ay, 0));

    // IK-10: Ay icindeki onaylanmis tum izin gunlerini topla
    const izinliGunler = new Set<string>();
    for (const izin of params.izinler) {
      if (izin.calisanId !== params.calisanId || izin.durum !== IzinDurumu.ONAYLANDI) continue;
      let cur = new Date(Math.max(izin.baslangicTarihi.getTime(), ayBaslangic.getTime()));
      const bitis = new Date(Math.min(izin.bitisTarihi.getTime(), aySonu.getTime()));
      while (cur.getTime() <= bitis.getTime()) {
        izinliGunler.add(cur.toISOString().slice(0, 10));
        cur = new Date(cur.getTime() + 24 * 60 * 60 * 1000);
      }
    }

    let toplamYesilPuan = 0;
    let toplamKirmiziPuan = 0;
    const devamsizGunler = new Set<string>();

    for (const kayit of params.kayitlar) {
      if (kayit.calisanId !== params.calisanId) continue;
      const gunStr = kayit.tarih.toISOString().slice(0, 10);
      if (kayit.tarih.getTime() < ayBaslangic.getTime() || kayit.tarih.getTime() > aySonu.getTime()) {
        continue;
      }

      toplamYesilPuan += kayit.kesinlesenYesilPuan;

      // IK-10: Onayli izin gunleri devamsizlik veya gec kalma kesintisi uretmez.
      if (!izinliGunler.has(gunStr)) {
        toplamKirmiziPuan += kayit.kirmiziPuan;
        if (kayit.durum === DevamDurumu.DEVAMSIZ) {
          devamsizGunler.add(gunStr);
        }
      }
    }

    // IK-14: Sadece bu ayin kesinlesen 5'li yesil puan gruplari prim uretir, kalan puan sonraki aya devretmez.
    const primAdedi = Math.floor(toplamYesilPuan / this.PRIM_ICIN_YESIL_PUAN);
    const ornekPrimTutari = Number((primAdedi * params.ayarlar.yesilPuanPrimTutari).toFixed(2));
    const ornekKesintiTutari = Number((toplamKirmiziPuan * params.ayarlar.kirmiziPuanKesintiTutari).toFixed(2));
    const netMaliFark = Number((ornekPrimTutari - ornekKesintiTutari).toFixed(2));

    return {
      calisanId: params.calisanId,
      yil: params.yil,
      ay: params.ay,
      toplamYesilPuan,
      toplamKirmiziPuan,
      toplamIzinliGun: izinliGunler.size,
      toplamDevamsizGun: devamsizGunler.size,
      temelUcret: params.temelUcret,
      ornekPrimTutari,
      ornekKesintiTutari,
      netMaliFark,
    };
  }
}
