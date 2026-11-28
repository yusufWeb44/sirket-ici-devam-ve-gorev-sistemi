// Youssef AYOUBI - 230404906 (Kullanici Temel Sinifi, OOP Kalitim Yapisi ve IK-01 / IK-02 Kurallari)
import { KuralIhlaliHatasi, Rol } from "./enums";

export interface KullaniciVerisi {
  kullaniciId: number;
  kullaniciAdi: string;
  ad: string;
  soyad: string;
  eposta: string;
  telefon?: string | null;
  rol: Rol;
  aktifMi: boolean;
  departmanId?: number | null;
  unvan?: string | null;
  temelUcret?: number;
  yonetilenDepartmanId?: number | null;
  sorumlulukAlani?: string | null;
  yetkiSeviyesi?: string | null;
}

export abstract class Kullanici {
  public readonly kullaniciId: number;
  public readonly kullaniciAdi: string;
  public readonly ad: string;
  public readonly soyad: string;
  public readonly eposta: string;
  public readonly rol: Rol;
  public readonly aktifMi: boolean;

  constructor(veri: KullaniciVerisi) {
    this.kullaniciId = veri.kullaniciId;
    this.kullaniciAdi = veri.kullaniciAdi;
    this.ad = veri.ad;
    this.soyad = veri.soyad;
    this.eposta = veri.eposta;
    this.rol = veri.rol;
    this.aktifMi = veri.aktifMi;
  }

  // IK-01: Pasife alinmis veya gecersiz kullanici hesaplarinin islem yapmasi engellenir.
  public static aktifHesapDogrula(aktifMi: boolean): void {
    if (!aktifMi) {
      throw new KuralIhlaliHatasi(
        "IK-01",
        "Hesabiniz pasif durumda oldugu icin sisteme erisiminiz ve islem yetkiniz engellendi.",
        403
      );
    }
  }

  // IK-02: Kullanicinin yalnizca kendi rolu kapsamindaki islemlere erismesi saglanir.
  public static rolYetkisiDogrula(kullaniciRolu: Rol, izinliRoller: Rol[], islemAciklamasi: string): void {
    if (!izinliRoller.includes(kullaniciRolu)) {
      throw new KuralIhlaliHatasi(
        "IK-02",
        `Yetkisiz islem: ${islemAciklamasi} islemi icin gerekli rol yetkisine sahip degilsiniz.`,
        403
      );
    }
  }

  // IK-01: Sifre guncelleme icin minimum uzunluk ve aktif hesap kontrolu.
  public static yeniSifreGecerliMi(yeniSifre: string): void {
    if (!yeniSifre || yeniSifre.trim().length < 6) {
      throw new KuralIhlaliHatasi("IK-01", "Yeni sifre en az 6 karakter uzunlugunda olmalidir.", 400);
    }
  }

  public profilBilgisiGetir(): string {
    return `${this.ad} ${this.soyad} (@${this.kullaniciAdi}) - Rol: ${this.rol}`;
  }
}

export class Calisan extends Kullanici {
  public readonly departmanId: number | null;
  public readonly unvan: string | null;
  public readonly temelUcret: number;

  constructor(veri: KullaniciVerisi) {
    super(veri);
    this.departmanId = veri.departmanId ?? null;
    this.unvan = veri.unvan ?? null;
    this.temelUcret = veri.temelUcret ?? 0;
  }
}

export class DepartmanYoneticisi extends Calisan {
  public readonly yonetilenDepartmanId: number | null;

  constructor(veri: KullaniciVerisi) {
    super(veri);
    this.yonetilenDepartmanId = veri.yonetilenDepartmanId ?? veri.departmanId ?? null;
  }
}

export class IKVeHesapSorumlusu extends Calisan {
  public readonly sorumlulukAlani: string | null;

  constructor(veri: KullaniciVerisi) {
    super(veri);
    this.sorumlulukAlani = veri.sorumlulukAlani ?? null;
  }
}

export class SistemYoneticisi extends Kullanici {
  public readonly yetkiSeviyesi: string | null;

  constructor(veri: KullaniciVerisi) {
    super(veri);
    this.yetkiSeviyesi = veri.yetkiSeviyesi ?? "TAM_YETKI";
  }
}

export function kullaniciNesnesiOlustur(veri: KullaniciVerisi): Kullanici {
  switch (veri.rol) {
    case Rol.DEPARTMAN_YONETICISI:
      return new DepartmanYoneticisi(veri);
    case Rol.IK_HESAP_SORUMLUSU:
      return new IKVeHesapSorumlusu(veri);
    case Rol.SISTEM_YONETICISI:
      return new SistemYoneticisi(veri);
    default:
      return new Calisan(veri);
  }
}
