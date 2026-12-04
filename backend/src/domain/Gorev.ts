// Youssef AYOUBI - 230404906 (Gorev, GorevGecmisi Domain Kurallari ve IK-11, IK-12 Kontrolleri)
import { GorevDurumu, KuralIhlaliHatasi, Rol } from "./enums";
import { Departman, DepartmanUyesi } from "./Departman";

export class GorevServisi {
  // İK-11: Görev yalnızca Departman Yöneticisi (kendi departmanı için) veya Sistem Yöneticisi tarafından oluşturulabilir.
  public static olusturmaKurallariniDogrula(params: {
    olusturanRol: Rol;
    olusturanDepartmanId?: number | null;
    hedefDepartmanId?: number | null;
  }): void {
    if (
      params.olusturanRol !== Rol.DEPARTMAN_YONETICISI &&
      params.olusturanRol !== Rol.SISTEM_YONETICISI
    ) {
      throw new KuralIhlaliHatasi(
        "IK-11",
        "Yetkisiz islem: Sadece Departman Yoneticisi veya Sistem Yoneticisi gorev olusturabilir.",
        403
      );
    }

    if (
      params.olusturanRol === Rol.DEPARTMAN_YONETICISI &&
      params.hedefDepartmanId !== undefined &&
      params.hedefDepartmanId !== null &&
      params.olusturanDepartmanId !== params.hedefDepartmanId
    ) {
      throw new KuralIhlaliHatasi(
        "IK-11",
        "Yetkisiz departman: Departman yoneticisi yalnizca kendi departmani icin gorev olusturabilir.",
        403
      );
    }
  }

  // IK-11: Departman yoneticisi veya sistem yoneticisi gorevi ilgili departmandaki aktif calisana atar.
  public static atamaKurallariniDogrula(params: {
    gorevDurumu: GorevDurumu;
    hedefDepartman: Departman;
    hedefCalisan: DepartmanUyesi;
    atayanKullaniciRol: Rol;
    atayanYonetilenDepartmanId: number | null;
    incelemeSorumlusuId?: number | null;
  }): void {
    if (params.gorevDurumu === GorevDurumu.TAMAMLANDI) {
      throw new KuralIhlaliHatasi("IK-12", "Tamamlanmis gorev yeniden atanamaz.", 400);
    }

    // IK-11: Departman yoneticisi yalnizca kendi yonettigi departmana gelen gorevleri atayabilir.
    if (params.atayanKullaniciRol === Rol.DEPARTMAN_YONETICISI) {
      if (params.atayanYonetilenDepartmanId !== params.hedefDepartman.departmanId) {
        throw new KuralIhlaliHatasi(
          "IK-11",
          "Yetkisiz departman: Baska bir departmana yonlendirilen gorevi atayamazsiniz.",
          403
        );
      }
    } else if (params.atayanKullaniciRol !== Rol.SISTEM_YONETICISI) {
      throw new KuralIhlaliHatasi("IK-11", "Gorev atama yetkiniz bulunmuyor.", 403);
    }

    // IK-11: Hedef calisan hedef departmanda aktif olmali.
    params.hedefDepartman.atamaUygunlugunuDogrula(params.hedefCalisan);

    // İK-11: Öz-inceleme engeli — görevin inceleme sorumlusu aynı görevi yürütmek üzere kendine atanamaz.
    if (
      params.incelemeSorumlusuId !== undefined &&
      params.incelemeSorumlusuId !== null &&
      params.hedefCalisan.kullaniciId === params.incelemeSorumlusuId
    ) {
      throw new KuralIhlaliHatasi(
        "IK-11",
        "Oz-inceleme engeli: Gorevin inceleme sorumlusu olan kullanici ayni gorevi yurutemez.",
        400
      );
    }
  }

  // IK-12: Atanan calisan gorevi DEVAM_EDIYOR veya INCELEME_BEKLIYOR durumuna tasir; dogrudan TAMAMLANDI yapamaz.
  public static calisanDurumGecisiDogrula(params: {
    mevcutDurum: GorevDurumu;
    yeniDurum: GorevDurumu;
    atananCalisanId: number | null;
    islemYapanId: number;
  }): void {
    // IK-12: Calisan gorevi dogrudan TAMAMLANDI yapamaz; inceleme sorumlusu onayi zorunludur.
    if (params.yeniDurum === GorevDurumu.TAMAMLANDI) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        "Yetkisiz islem: Calisan gorevi dogrudan TAMAMLANDI durumuna cekemez, incelemeye gondermelidir.",
        403
      );
    }

    if (params.atananCalisanId !== params.islemYapanId) {
      throw new KuralIhlaliHatasi("IK-02", "Yalnizca size atanmis gorevlerin durumunu guncelleyebilirsiniz.", 403);
    }

    if (params.mevcutDurum === GorevDurumu.TAMAMLANDI) {
      throw new KuralIhlaliHatasi("IK-12", "Tamamlanmis gorev uzerinde durum degisikligi yapilamaz.", 400);
    }

    // IK-12: Calisan sadece DEVAM_EDIYOR veya INCELEME_BEKLIYOR gecislerini yapabilir.
    if (params.yeniDurum !== GorevDurumu.DEVAM_EDIYOR && params.yeniDurum !== GorevDurumu.INCELEME_BEKLIYOR) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        "Calisan gorevi yalnizca DEVAM_EDIYOR veya INCELEME_BEKLIYOR durumuna tasiyabilir.",
        400
      );
    }

    // Gecerli baslangic durumlari kontrolu.
    const gecerliOnceki =
      params.mevcutDurum === GorevDurumu.ATANDI ||
      params.mevcutDurum === GorevDurumu.DEVAM_EDIYOR ||
      params.mevcutDurum === GorevDurumu.DUZELTME_ISTENDI;

    if (!gecerliOnceki) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        `Mevcut durumda (${params.mevcutDurum}) calisan durum guncellemesi yapilamaz.`,
        400
      );
    }
  }

  // IK-12: Sadece gorevde tanimli inceleme sorumlusu TAMAMLANDI veya DUZELTME_ISTENDI karari verebilir.
  public static incelemeKarariDogrula(params: {
    mevcutDurum: GorevDurumu;
    incelemeSorumlusuId: number;
    atananCalisanId?: number | null;
    islemYapanId: number;
    onaylandiMi: boolean;
    retGerekcesi?: string | null;
  }): void {
    // İK-12: Öz-inceleme engeli — çalışan kendi yürüttüğü görevi inceleyemez.
    if (params.atananCalisanId && params.atananCalisanId === params.islemYapanId) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        "Oz-inceleme engeli: Atanan kullanici kendi gorevini inceleyip onaylayamaz.",
        403
      );
    }

    // IK-12: Sadece inceleme sorumlusu onay veya duzeltme karari verebilir.
    if (params.incelemeSorumlusuId !== params.islemYapanId) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        "Yetkisiz inceleme: Bu gorevi yalnizca belirlenen inceleme sorumlusu inceleyebilir.",
        403
      );
    }

    // IK-12: Gorev inceleme bekliyor asamasinda olmalidir.
    if (params.mevcutDurum !== GorevDurumu.INCELEME_BEKLIYOR) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        `Inceleme yapilabilmesi icin gorev INCELEME_BEKLIYOR durumunda olmalidir (Mevcut: ${params.mevcutDurum}).`,
        400
      );
    }

    // IK-12: Eksik/hatali is iadesinde (DUZELTME_ISTENDI) retGerekcesi girilmesi zorunludur.
    if (!params.onaylandiMi && (!params.retGerekcesi || params.retGerekcesi.trim().length === 0)) {
      throw new KuralIhlaliHatasi(
        "IK-12",
        "Gorev duzeltmeye gonderilirken ret gerekcesi girilmesi zorunludur.",
        400
      );
    }
  }
}
