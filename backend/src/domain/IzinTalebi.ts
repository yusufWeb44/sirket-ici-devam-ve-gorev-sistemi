// Adnan Dervis - 230404935 (IzinTalebi Domain Sinifi ve IK-08, IK-09, IK-10 Kurallari)
import { IzinDurumu, IzinTuru, KuralIhlaliHatasi, Rol } from "./enums";

export interface IzinAraligiVerisi {
  izinId: number;
  calisanId: number;
  baslangicTarihi: Date;
  bitisTarihi: Date;
  durum: IzinDurumu;
}

export class IzinTalebiServisi {
  // Tam gun sayisini kapsayici sekilde hesaplar.
  public static gunSayisiHesapla(baslangic: Date, bitis: Date): number {
    const msPerDay = 24 * 60 * 60 * 1000;
    return Math.round((bitis.getTime() - baslangic.getTime()) / msPerDay) + 1;
  }

  // IK-08: Saglik (rapor) ve mazeret izinleri icin en az 3 karakterlik aciklama/rapor bilgisi zorunludur.
  public static aciklamaKurallariniDogrula(izinTuru: IzinTuru, aciklama?: string | null): void {
    if (izinTuru === IzinTuru.SAGLIK || izinTuru === IzinTuru.MAZERET) {
      const temiz = (aciklama ?? "").trim();
      if (temiz.length < 3) {
        throw new KuralIhlaliHatasi(
          "IK-08",
          "Rapor ve mazeret izinleri için açıklama / rapor bilgisi zorunludur (en az 3 karakter).",
          400
        );
      }
    }
  }

  // IK-08: Bitis tarihi baslangictan once olamaz ve aktif/onayli izinlerle cakisamaz.
  public static olusturmaKurallariniDogrula(
    baslangic: Date,
    bitis: Date,
    mevcutIzinler: IzinAraligiVerisi[]
  ): void {
    if (Number.isNaN(baslangic.getTime()) || Number.isNaN(bitis.getTime())) {
      throw new KuralIhlaliHatasi("IK-08", "Gecerli baslangic ve bitis tarihleri secilmelidir.", 400);
    }

    // IK-08: Bitis tarihi baslangictan once olamaz.
    if (bitis.getTime() < baslangic.getTime()) {
      throw new KuralIhlaliHatasi("IK-08", "Izin bitis tarihi baslangic tarihinden once olamaz.", 400);
    }

    // IK-08: BEKLIYOR veya ONAYLANDI durumundaki mevcut izinlerle tarih cakismasi kontrol edilir.
    const cakisan = mevcutIzinler.find((mevcut) => {
      if (mevcut.durum !== IzinDurumu.BEKLIYOR && mevcut.durum !== IzinDurumu.ONAYLANDI) {
        return false;
      }
      return !(bitis.getTime() < mevcut.baslangicTarihi.getTime() || baslangic.getTime() > mevcut.bitisTarihi.getTime());
    });

    if (cakisan) {
      throw new KuralIhlaliHatasi(
        "IK-08",
        "Secilen tarih araligi mevcut BEKLIYOR veya ONAYLANDI durumundaki izin talebinizle cakisiyor.",
        400
      );
    }
  }

  // IK-09 / IK-02: Izin degerlendirme yetkisi, kendi talebini onaylama engeli ve zorunlu ret gerekcesi.
  public static degerlendirmeKurallariniDogrula(params: {
    talepSahibiId: number;
    talepSahibiRol: Rol;
    talepSahibiDepartmanId: number | null;
    talepDurumu: IzinDurumu;
    degerlendirenId: number;
    degerlendirenRol: Rol;
    degerlendirenYonetilenDepartmanId: number | null;
    onaylandiMi: boolean;
    retGerekcesi?: string | null;
  }): void {
    // IK-09: Hicbir kullanici veya yonetici kendi izin talebini onaylayamaz/reddedemez.
    if (params.talepSahibiId === params.degerlendirenId) {
      throw new KuralIhlaliHatasi(
        "IK-09",
        "Kendi izin talebinizi degerlendiremez veya onaylayamazsiniz. Talep bir ust yetkiliye yonlendirilmelidir.",
        403
      );
    }

    // IK-09 / IK-02: Departman yoneticisi ve Sistem Yoneticisi taleplerini sadece baska bir Sistem Yoneticisi karara baglar.
    if (
      (params.talepSahibiRol === Rol.DEPARTMAN_YONETICISI || params.talepSahibiRol === Rol.SISTEM_YONETICISI) &&
      params.degerlendirenRol !== Rol.SISTEM_YONETICISI
    ) {
      throw new KuralIhlaliHatasi(
        "IK-09",
        "Yönetici veya sistem yöneticisi izinleri yalnızca sistem yöneticisi tarafından değerlendirilebilir.",
        403
      );
    }

    // IK-02: Departman yoneticisi yalnizca kendi departmanindaki calisanlarin izinlerini degerlendirir.
    if (params.degerlendirenRol === Rol.DEPARTMAN_YONETICISI) {
      if (
        !params.degerlendirenYonetilenDepartmanId ||
        params.talepSahibiDepartmanId !== params.degerlendirenYonetilenDepartmanId
      ) {
        throw new KuralIhlaliHatasi(
          "IK-02",
          "Bu izin talebi sizin yonettiginiz departmana ait bir calisana ait degil.",
          403
        );
      }
    } else if (params.degerlendirenRol !== Rol.SISTEM_YONETICISI) {
      throw new KuralIhlaliHatasi("IK-02", "Izin degerlendirme yetkiniz bulunmuyor.", 403);
    }

    // IK-10: Yalnizca BEKLIYOR durumundaki talepler onay/ret islemine uygundur.
    if (params.talepDurumu !== IzinDurumu.BEKLIYOR) {
      throw new KuralIhlaliHatasi(
        "IK-10",
        `Yalnizca BEKLIYOR durumundaki izin talepleri degerlendirilebilir (Mevcut durum: ${params.talepDurumu}).`,
        400
      );
    }

    // IK-09: Ret isleminde gerekce alani bos birakilamaz.
    if (!params.onaylandiMi && (!params.retGerekcesi || params.retGerekcesi.trim().length === 0)) {
      throw new KuralIhlaliHatasi("IK-09", "Izin talebi reddedilirken ret gerekcesi girilmesi zorunludur.", 400);
    }
  }

  // IK-10 & IK-09: Bekleyen izin calisan tarafindan direkt iptal edilir; onayli izin iptali yetkili yonetici/sistem yoneticisi onayi gerektirir.
  public static iptalKurallariniDogrula(params: {
    talepSahibiId: number;
    talepSahibiRol: Rol;
    talepDurumu: IzinDurumu;
    islemYapanId: number;
    islemYapanRol: Rol;
    talepSahibiDepartmanId: number | null;
    islemYapanYonetilenDepartmanId: number | null;
  }): void {
    if (params.talepDurumu === IzinDurumu.BEKLIYOR) {
      if (params.islemYapanId !== params.talepSahibiId) {
        throw new KuralIhlaliHatasi(
          "IK-10",
          "Bekleyen izin talebini yalnizca talebi olusturan calisan dogrudan iptal edebilir.",
          403
        );
      }
      return;
    }

    if (params.talepDurumu === IzinDurumu.ONAYLANDI) {
      // IK-09: Yonetici veya Sistem Yoneticisi onayli iznini yalnizca baska bir Sistem Yoneticisi iptal edebilir.
      if (params.talepSahibiRol === Rol.DEPARTMAN_YONETICISI || params.talepSahibiRol === Rol.SISTEM_YONETICISI) {
        if (params.islemYapanRol !== Rol.SISTEM_YONETICISI) {
          throw new KuralIhlaliHatasi(
            "IK-09",
            "Yönetici veya sistem yöneticisi izinleri yalnızca sistem yöneticisi tarafından değerlendirilebilir.",
            403
          );
        }
        if (params.islemYapanId === params.talepSahibiId) {
          throw new KuralIhlaliHatasi(
            "IK-09",
            "Kendi onayli izin talebinizi iptal edemezsiniz. Talep bir ust veya baska bir Sistem Yoneticisi tarafindan iptal edilmelidir.",
            403
          );
        }
        return;
      }

      // IK-10: Onaylanmis izin calisan tarafindan dogrudan iptal edilemez; yonetici veya sistem yoneticisi onayi gerekir.
      const yoneticiYetkili =
        params.islemYapanRol === Rol.SISTEM_YONETICISI ||
        (params.islemYapanRol === Rol.DEPARTMAN_YONETICISI &&
          params.islemYapanId !== params.talepSahibiId &&
          params.islemYapanYonetilenDepartmanId === params.talepSahibiDepartmanId);

      if (!yoneticiYetkili) {
        throw new KuralIhlaliHatasi(
          "IK-10",
          "Onaylanmis izin talebi calisan tarafindan dogrudan iptal edilemez; Departman Yoneticisi veya Sistem Yoneticisi onayi gerekir.",
          403
        );
      }
      return;
    }

    throw new KuralIhlaliHatasi(
      "IK-10",
      `Mevcut durumda (${params.talepDurumu}) bulunan izin talebi iptal edilemez.`,
      400
    );
  }
}
