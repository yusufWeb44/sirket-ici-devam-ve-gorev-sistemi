// Youssef AYOUBI - 230404906 (Departman Sinifi ve IK-11 Aktif Departman Uyesi Kurallari)
import { KuralIhlaliHatasi } from "./enums";

export interface DepartmanUyesi {
  kullaniciId: number;
  ad: string;
  soyad: string;
  aktifMi: boolean;
  departmanId: number | null;
}

export class Departman {
  public readonly departmanId: number;
  public readonly departmanAdi: string;
  public readonly yoneticiId: number | null;
  public readonly aktifMi: boolean;
  private readonly calisanlar: DepartmanUyesi[];

  constructor(params: {
    departmanId: number;
    departmanAdi: string;
    yoneticiId: number | null;
    aktifMi: boolean;
    calisanlar?: DepartmanUyesi[];
  }) {
    this.departmanId = params.departmanId;
    this.departmanAdi = params.departmanAdi;
    this.yoneticiId = params.yoneticiId;
    this.aktifMi = params.aktifMi;
    this.calisanlar = params.calisanlar ?? [];
  }

  // IK-11: Yonetici gorevi yalnizca departmanindaki aktif calisanlara atayabilir.
  public aktifCalisanlariGetir(): DepartmanUyesi[] {
    return this.calisanlar.filter((c) => c.aktifMi && c.departmanId === this.departmanId);
  }

  // IK-11: Departman aktiflik ve hedef calisan uyelik/aktiflik dogrulamasi.
  public atamaUygunlugunuDogrula(hedefCalisan: DepartmanUyesi): void {
    if (!this.aktifMi) {
      throw new KuralIhlaliHatasi("IK-11", "Pasif durumdaki departmana gorev atanamaz.", 400);
    }

    // IK-11: Hedef calisan gorevin yonlendirildigi departmana bagli olmalidir.
    if (hedefCalisan.departmanId !== this.departmanId) {
      throw new KuralIhlaliHatasi(
        "IK-11",
        `${hedefCalisan.ad} ${hedefCalisan.soyad} hedef departmana (${this.departmanAdi}) bagli degil.`,
        400
      );
    }

    // IK-11: Pasif durumdaki calisana gorev atanamaz.
    if (!hedefCalisan.aktifMi) {
      throw new KuralIhlaliHatasi(
        "IK-11",
        `Pasif durumdaki calisana (${hedefCalisan.ad} ${hedefCalisan.soyad}) gorev atanamaz.`,
        400
      );
    }
  }
}
