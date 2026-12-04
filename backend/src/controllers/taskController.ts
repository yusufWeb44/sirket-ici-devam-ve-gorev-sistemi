// Youssef AYOUBI - 230404906 (UC-06 Gorev Olusturma/Atama, UC-07 Durum Guncelleme - IK-02, IK-11, IK-12)
// Ahmad Alamin - 230404933 (UC-08 Gorevi Inceleme/Onaylama ve Ret Akisi - IK-12)
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { BildirimTuru, GorevDurumu, KuralIhlaliHatasi, Oncelik, Rol } from "../domain/enums";
import { Departman } from "../domain/Departman";
import { DevamKaydiServisi } from "../domain/DevamKaydi";
import { GorevServisi } from "../domain/Gorev";

const createTaskSchema = z.object({
  baslik: z.string().trim().min(3, "Gorev basligi en az 3 karakter olmalidir."),
  aciklama: z.string().trim().min(5, "Gorev aciklamasi en az 5 karakter olmalidir."),
  oncelik: z.nativeEnum(Oncelik),
  sonTeslimTarihi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Son teslim tarihi YYYY-AA-GG formatinda olmalidir."),
  hedefDepartmanId: z.coerce.number().int().positive("Gecerli bir hedef departman secin."),
  incelemeSorumlusuId: z.coerce.number().int().positive().optional(),
  atananCalisanId: z.coerce.number().int().positive().nullable().optional(),
});

const assignTaskSchema = z.object({
  atananCalisanId: z.coerce.number().int().positive("Gecerli bir calisan secilmelidir."),
});

const statusUpdateSchema = z.object({
  yeniDurum: z.nativeEnum(GorevDurumu),
  yorum: z.string().trim().optional(),
});

const reviewTaskSchema = z.object({
  onaylandiMi: z.boolean(),
  retGerekcesi: z.string().trim().optional(),
  aciklama: z.string().trim().optional(),
});

function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new KuralIhlaliHatasi("DOGRULAMA", `Gecersiz son teslim tarihi: ${dateStr}.`, 400);
  }
  return dt;
}

export async function getTasks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { rol, kullaniciId, departmanId, yonetilenDepartmanId } = req.user!;

    // İK-02: Sistem Yöneticisi tüm görevleri, Departman Yöneticisi yalnızca kendi departmanının görevlerini, Çalışan ve İK Hesap Sorumlusu yalnızca kendine atanan veya inceleme sorumlusu olduğu görevleri görür.
    const whereClause =
      rol === Rol.SISTEM_YONETICISI
        ? {}
        : rol === Rol.DEPARTMAN_YONETICISI
          ? { hedefDepartmanId: yonetilenDepartmanId ?? departmanId ?? -1 }
          : {
              OR: [
                { atananCalisanId: kullaniciId },
                { incelemeSorumlusuId: kullaniciId },
              ],
            };

    const gorevler = await prisma.gorev.findMany({
      where: whereClause,
      include: {
        hedefDepartman: { select: { departmanId: true, departmanAdi: true } },
        atananCalisan: { select: { kullaniciId: true, ad: true, soyad: true, aktifMi: true, departmanId: true } },
        incelemeSorumlusu: { select: { kullaniciId: true, ad: true, soyad: true, rol: true } },
        gecmis: {
          include: { islemYapan: { select: { kullaniciId: true, ad: true, soyad: true } } },
          orderBy: { islemZamani: "desc" },
        },
      },
      orderBy: { olusturmaTarihi: "desc" },
    });

    const departmanlar = await prisma.departman.findMany({ orderBy: { departmanAdi: "asc" } });
    const calisanlar = await prisma.kullanici.findMany({
      select: {
        kullaniciId: true,
        kullaniciAdi: true,
        ad: true,
        soyad: true,
        rol: true,
        aktifMi: true,
        departmanId: true,
      },
      orderBy: [{ ad: "asc" }, { soyad: "asc" }],
    });

    res.json({ success: true, gorevler, departmanlar, calisanlar });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // İK-11: Görev yalnızca Departman Yöneticisi veya Sistem Yöneticisi tarafından oluşturulabilir.
    GorevServisi.olusturmaKurallariniDogrula({
      olusturanRol: req.user!.rol,
    });

    const parsed = createTaskSchema.parse(req.body);
    // İK-11: Departman Yöneticisi yalnızca kendi departmanı için görev oluşturabilir.
    GorevServisi.olusturmaKurallariniDogrula({
      olusturanRol: req.user!.rol,
      olusturanDepartmanId: req.user!.yonetilenDepartmanId ?? req.user!.departmanId ?? null,
      hedefDepartmanId: parsed.hedefDepartmanId,
    });

    const hedefDept = await prisma.departman.findUnique({
      where: { departmanId: parsed.hedefDepartmanId },
      include: { calisanlar: true },
    });

    if (!hedefDept) {
      throw new KuralIhlaliHatasi("IK-11", "Hedef departman bulunamadi.", 404);
    }

    // İK-11: İnceleme sorumlusu varsayılan olarak görevi oluşturan yönetici/admin (req.user.kullaniciId) olur;
    // açıkça geçersiz/yetkisiz bir inceleme sorumlusu gönderilirse reddedilir.
    let incelemeSorumlusuId = req.user!.kullaniciId;
    if (parsed.incelemeSorumlusuId !== undefined) {
      const secilenInceleme = await prisma.kullanici.findUnique({
        where: { kullaniciId: parsed.incelemeSorumlusuId },
      });
      if (
        !secilenInceleme ||
        !secilenInceleme.aktifMi ||
        (secilenInceleme.rol !== Rol.DEPARTMAN_YONETICISI && secilenInceleme.rol !== Rol.SISTEM_YONETICISI)
      ) {
        throw new KuralIhlaliHatasi(
          "IK-11",
          "Secilen inceleme sorumlusu aktif bir Departman Yoneticisi veya Sistem Yoneticisi olmalidir.",
          400
        );
      }
      incelemeSorumlusuId = secilenInceleme.kullaniciId;
    }

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    let baslangicDurumu = GorevDurumu.YENI;

    if (parsed.atananCalisanId) {
      const hedefCalisan = await prisma.kullanici.findUnique({
        where: { kullaniciId: parsed.atananCalisanId },
      });
      if (!hedefCalisan) {
        throw new KuralIhlaliHatasi("IK-11", "Secilen hedef calisan bulunamadi.", 404);
      }

      const deptDomain = new Departman({
        departmanId: hedefDept.departmanId,
        departmanAdi: hedefDept.departmanAdi,
        yoneticiId: hedefDept.yoneticiId,
        aktifMi: hedefDept.aktifMi,
      });

      // IK-11: Atama yapilacaksa yonetici yetkisi, ayni departman, aktiflik ve oz-inceleme engeli zorunludur.
      GorevServisi.atamaKurallariniDogrula({
        gorevDurumu: GorevDurumu.YENI,
        hedefDepartman: deptDomain,
        hedefCalisan,
        atayanKullaniciRol: req.user!.rol,
        atayanYonetilenDepartmanId: req.user!.yonetilenDepartmanId,
        incelemeSorumlusuId,
      });

      baslangicDurumu = GorevDurumu.ATANDI;
    }

    const yeniGorev = await prisma.gorev.create({
      data: {
        baslik: parsed.baslik,
        aciklama: parsed.aciklama,
        oncelik: parsed.oncelik,
        sonTeslimTarihi: parseDateOnly(parsed.sonTeslimTarihi),
        hedefDepartmanId: parsed.hedefDepartmanId,
        atananCalisanId: parsed.atananCalisanId ?? null,
        incelemeSorumlusuId,
        durum: baslangicDurumu,
        olusturmaTarihi: sunucu.instant,
      },
    });

    await prisma.gorevGecmisi.create({
      data: {
        gorevId: yeniGorev.gorevId,
        oncekiDurum: null,
        yeniDurum: baslangicDurumu,
        islemYapanId: req.user!.kullaniciId,
        islemZamani: sunucu.instant,
        yorum: parsed.atananCalisanId
          ? `Gorev olusturuldu ve calisana (#${parsed.atananCalisanId}) atandi.`
          : "Gorev olusturuldu (YENI).",
      },
    });

    if (parsed.atananCalisanId) {
      await prisma.bildirim.create({
        data: {
          aliciKullaniciId: parsed.atananCalisanId,
          baslik: "Yeni Gorev Atandi",
          mesaj: `'${yeniGorev.baslik}' gorevi size atandi.`,
          tur: BildirimTuru.GOREV_ATAMA,
          ilgiliKayitId: yeniGorev.gorevId,
          olusturmaZamani: sunucu.instant,
        },
      });
    }

    res.status(201).json({
      success: true,
      message:
        baslangicDurumu === GorevDurumu.ATANDI
          ? "Gorev olusturuldu ve secilen calisana atandi."
          : "Gorev olusturuldu ve departman yoneticisi atamasi bekliyor.",
      gorev: yeniGorev,
    });
  } catch (err) {
    next(err);
  }
}

export async function assignTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const gorevId = Number(req.params.id);
    if (!Number.isInteger(gorevId) || gorevId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz gorev kimligi.", 400);
    }

    const { atananCalisanId } = assignTaskSchema.parse(req.body);

    const gorev = await prisma.gorev.findUnique({
      where: { gorevId },
      include: { hedefDepartman: true },
    });
    if (!gorev) {
      throw new KuralIhlaliHatasi("VERITABANI", "Gorev bulunamadi.", 404);
    }

    const hedefCalisan = await prisma.kullanici.findUnique({
      where: { kullaniciId: atananCalisanId },
    });
    if (!hedefCalisan) {
      throw new KuralIhlaliHatasi("IK-11", "Hedef calisan bulunamadi.", 404);
    }

    const deptDomain = new Departman({
      departmanId: gorev.hedefDepartman.departmanId,
      departmanAdi: gorev.hedefDepartman.departmanAdi,
      yoneticiId: gorev.hedefDepartman.yoneticiId,
      aktifMi: gorev.hedefDepartman.aktifMi,
    });

    const incelemeSorumlusuId =
      req.user!.rol === Rol.DEPARTMAN_YONETICISI ? req.user!.kullaniciId : gorev.incelemeSorumlusuId;

    // IK-11: Yonetici sadece hedef departmanindaki aktif ve inceleme sorumlusu olmayan calisana atama yapabilir.
    GorevServisi.atamaKurallariniDogrula({
      gorevDurumu: gorev.durum as GorevDurumu,
      hedefDepartman: deptDomain,
      hedefCalisan,
      atayanKullaniciRol: req.user!.rol,
      atayanYonetilenDepartmanId: req.user!.yonetilenDepartmanId,
      incelemeSorumlusuId,
    });

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");

    const guncelGorev = await prisma.gorev.update({
      where: { gorevId },
      data: {
        atananCalisanId,
        incelemeSorumlusuId,
        durum: GorevDurumu.ATANDI,
      },
    });

    await prisma.gorevGecmisi.create({
      data: {
        gorevId,
        oncekiDurum: gorev.durum,
        yeniDurum: GorevDurumu.ATANDI,
        islemYapanId: req.user!.kullaniciId,
        islemZamani: sunucu.instant,
        yorum: `Gorev ${hedefCalisan.ad} ${hedefCalisan.soyad} calisanina atandi.`,
      },
    });

    await prisma.bildirim.create({
      data: {
        aliciKullaniciId: atananCalisanId,
        baslik: "Yeni Gorev Atandi",
        mesaj: `'${gorev.baslik}' baslikli gorev size atandi.`,
        tur: BildirimTuru.GOREV_ATAMA,
        ilgiliKayitId: gorevId,
        olusturmaZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: `Gorev ${hedefCalisan.ad} ${hedefCalisan.soyad} calisanina atandi.`,
      gorev: guncelGorev,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const gorevId = Number(req.params.id);
    if (!Number.isInteger(gorevId) || gorevId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz gorev kimligi.", 400);
    }

    const { yeniDurum, yorum } = statusUpdateSchema.parse(req.body);
    const gorev = await prisma.gorev.findUnique({ where: { gorevId } });
    if (!gorev) {
      throw new KuralIhlaliHatasi("VERITABANI", "Gorev bulunamadi.", 404);
    }

    // IK-12: Calisan gorevi dogrudan TAMAMLANDI yapamaz; sadece DEVAM_EDIYOR veya INCELEME_BEKLIYOR'a tasir.
    GorevServisi.calisanDurumGecisiDogrula({
      mevcutDurum: gorev.durum as GorevDurumu,
      yeniDurum,
      atananCalisanId: gorev.atananCalisanId,
      islemYapanId: req.user!.kullaniciId,
    });

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const guncelGorev = await prisma.gorev.update({
      where: { gorevId },
      data: { durum: yeniDurum },
    });

    await prisma.gorevGecmisi.create({
      data: {
        gorevId,
        oncekiDurum: gorev.durum,
        yeniDurum,
        islemYapanId: req.user!.kullaniciId,
        islemZamani: sunucu.instant,
        yorum: yorum && yorum.length > 0 ? yorum : `Durum ${yeniDurum} olarak guncellendi.`,
      },
    });

    if (yeniDurum === GorevDurumu.INCELEME_BEKLIYOR) {
      await prisma.bildirim.create({
        data: {
          aliciKullaniciId: gorev.incelemeSorumlusuId,
          baslik: "Gorev Inceleme Bekliyor",
          mesaj: `${req.user!.ad} ${req.user!.soyad} '${gorev.baslik}' gorevini incelemeye gonderdi.`,
          tur: BildirimTuru.GOREV_INCELEME,
          ilgiliKayitId: gorevId,
          olusturmaZamani: sunucu.instant,
        },
      });
    }

    res.json({
      success: true,
      message:
        yeniDurum === GorevDurumu.INCELEME_BEKLIYOR
          ? "Gorev inceleme icin sorumlu kisiye gonderildi."
          : `Gorev durumu ${yeniDurum} olarak guncellendi.`,
      gorev: guncelGorev,
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewTask(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const gorevId = Number(req.params.id);
    if (!Number.isInteger(gorevId) || gorevId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz gorev kimligi.", 400);
    }

    const { onaylandiMi, retGerekcesi, aciklama } = reviewTaskSchema.parse(req.body);
    const gorev = await prisma.gorev.findUnique({ where: { gorevId } });
    if (!gorev) {
      throw new KuralIhlaliHatasi("VERITABANI", "Gorev bulunamadi.", 404);
    }

    // IK-12: Yalnizca inceleme sorumlusu onay/ret karari verebilir ve duzeltme isteminde gerekce zorunludur.
    GorevServisi.incelemeKarariDogrula({
      mevcutDurum: gorev.durum as GorevDurumu,
      incelemeSorumlusuId: gorev.incelemeSorumlusuId,
      atananCalisanId: gorev.atananCalisanId,
      islemYapanId: req.user!.kullaniciId,
      onaylandiMi,
      retGerekcesi,
    });

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const yeniDurum = onaylandiMi ? GorevDurumu.TAMAMLANDI : GorevDurumu.DUZELTME_ISTENDI;

    const guncelGorev = await prisma.gorev.update({
      where: { gorevId },
      data: {
        durum: yeniDurum,
        retGerekcesi: onaylandiMi ? null : retGerekcesi!.trim(),
        tamamlanmaTarihi: onaylandiMi ? sunucu.instant : null,
      },
    });

    await prisma.gorevGecmisi.create({
      data: {
        gorevId,
        oncekiDurum: gorev.durum,
        yeniDurum,
        islemYapanId: req.user!.kullaniciId,
        islemZamani: sunucu.instant,
        yorum: onaylandiMi
          ? aciklama && aciklama.length > 0
            ? aciklama
            : "Gorev incelendi ve TAMAMLANDI olarak onaylandi."
          : `Duzeltme istendi: ${retGerekcesi!.trim()}`,
      },
    });

    if (gorev.atananCalisanId) {
      await prisma.bildirim.create({
        data: {
          aliciKullaniciId: gorev.atananCalisanId,
          baslik: onaylandiMi ? "Gorev Onaylandi" : "Gorev Icin Duzeltme Istendi",
          mesaj: onaylandiMi
            ? `'${gorev.baslik}' goreviniz onaylandi ve TAMAMLANDI durumuna alindi.`
            : `'${gorev.baslik}' gorevi icin duzeltme istendi. Gerekce: ${retGerekcesi!.trim()}`,
          tur: BildirimTuru.GOREV_INCELEME,
          ilgiliKayitId: gorevId,
          olusturmaZamani: sunucu.instant,
        },
      });
    }

    res.json({
      success: true,
      message: onaylandiMi
        ? "Gorev basariyla onaylandi ve TAMAMLANDI durumuna getirildi."
        : "Gorev gerekcesiyle birlikte DUZELTME_ISTENDI durumuna gonderildi.",
      gorev: guncelGorev,
    });
  } catch (err) {
    next(err);
  }
}

export async function getTaskHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const gorevId = Number(req.params.id);
    if (!Number.isInteger(gorevId) || gorevId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz gorev kimligi.", 400);
    }

    const gorev = await prisma.gorev.findUnique({ where: { gorevId } });
    if (!gorev) {
      throw new KuralIhlaliHatasi("VERITABANI", "Gorev bulunamadi.", 404);
    }

    // İK-02: Sistem Yöneticisi tüm geçmişleri, Departman Yöneticisi kendi departmanını, Çalışan ve İK Hesap Sorumlusu yalnızca atanan veya inceleme sorumlusu oldukları görevin geçmişini görür.
    if (
      (req.user!.rol === Rol.CALISAN || req.user!.rol === Rol.IK_HESAP_SORUMLUSU) &&
      gorev.atananCalisanId !== req.user!.kullaniciId &&
      gorev.incelemeSorumlusuId !== req.user!.kullaniciId
    ) {
      throw new KuralIhlaliHatasi("IK-02", "Bu gorev gecmisini goruntuleme yetkiniz yok.", 403);
    }
    if (
      req.user!.rol === Rol.DEPARTMAN_YONETICISI &&
      gorev.hedefDepartmanId !== (req.user!.yonetilenDepartmanId ?? req.user!.departmanId ?? -1)
    ) {
      throw new KuralIhlaliHatasi("IK-02", "Bu gorev gecmisini goruntuleme yetkiniz yok.", 403);
    }

    const gecmis = await prisma.gorevGecmisi.findMany({
      where: { gorevId },
      include: { islemYapan: { select: { kullaniciId: true, ad: true, soyad: true, rol: true } } },
      orderBy: { islemZamani: "desc" },
    });

    res.json({ success: true, gecmis });
  } catch (err) {
    next(err);
  }
}
