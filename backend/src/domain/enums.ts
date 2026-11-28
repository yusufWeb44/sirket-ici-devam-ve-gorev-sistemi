// Youssef AYOUBI - 230404906 (Sistem Numaralandirma Tipleri ve Kural Hatasi Sinifi)

export enum Rol {
  CALISAN = "CALISAN",
  DEPARTMAN_YONETICISI = "DEPARTMAN_YONETICISI",
  IK_HESAP_SORUMLUSU = "IK_HESAP_SORUMLUSU",
  SISTEM_YONETICISI = "SISTEM_YONETICISI",
}

export enum DevamDurumu {
  ERKEN = "ERKEN",
  ZAMANINDA = "ZAMANINDA",
  GEC = "GEC",
  ASIRI_GEC = "ASIRI_GEC",
  DEVAMSIZ = "DEVAMSIZ",
}

export enum IzinTuru {
  YILLIK = "YILLIK",
  MAZERET = "MAZERET",
  SAGLIK = "SAGLIK",
  UCRETSIZ = "UCRETSIZ",
}

export enum IzinDurumu {
  BEKLIYOR = "BEKLIYOR",
  ONAYLANDI = "ONAYLANDI",
  REDDEDILDI = "REDDEDILDI",
  IPTAL_EDILDI = "IPTAL_EDILDI",
}

export enum GorevDurumu {
  YENI = "YENI",
  ATANDI = "ATANDI",
  DEVAM_EDIYOR = "DEVAM_EDIYOR",
  INCELEME_BEKLIYOR = "INCELEME_BEKLIYOR",
  DUZELTME_ISTENDI = "DUZELTME_ISTENDI",
  TAMAMLANDI = "TAMAMLANDI",
}

export enum Oncelik {
  DUSUK = "DUSUK",
  ORTA = "ORTA",
  YUKSEK = "YUKSEK",
  ACIL = "ACIL",
}

export enum DuzeltmeTuru {
  EKSIK_GIRIS = "EKSIK_GIRIS",
  EKSIK_CIKIS = "EKSIK_CIKIS",
  KONUM_HATASI = "KONUM_HATASI",
}

export enum TalepDurumu {
  BEKLIYOR = "BEKLIYOR",
  ONAYLANDI = "ONAYLANDI",
  REDDEDILDI = "REDDEDILDI",
}

export enum BildirimTuru {
  GOREV_ATAMA = "GOREV_ATAMA",
  GOREV_INCELEME = "GOREV_INCELEME",
  IZIN_KARARI = "IZIN_KARARI",
  DUZELTME_SONUCU = "DUZELTME_SONUCU",
}

export class KuralIhlaliHatasi extends Error {
  public readonly rule: string;
  public readonly statusCode: number;

  constructor(rule: string, message: string, statusCode = 400) {
    super(message);
    this.name = "KuralIhlaliHatasi";
    this.rule = rule;
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, KuralIhlaliHatasi.prototype);
  }
}
