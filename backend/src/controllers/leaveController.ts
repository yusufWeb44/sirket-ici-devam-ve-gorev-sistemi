// Adnan Dervis - 230404935 (UC-04 Izin Talebi Olusturma, UC-05 Degerlendirme ve Iptal - IK-08, IK-09, IK-10)
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { BildirimTuru, IzinDurumu, IzinTuru, KuralIhlaliHatasi, Rol } from "../domain/enums";
import { DevamKaydiServisi } from "../domain/DevamKaydi";
import { IzinTalebiServisi } from "../domain/IzinTalebi";

const createLeaveSchema = z.object({
  baslangicTarihi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Baslangic tarihi YYYY-AA-GG formatinda olmalidir."),
  bitisTarihi: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Bitis tarihi YYYY-AA-GG formatinda olmalidir."),
  izinTuru: z.nativeEnum(IzinTuru),
  aciklama: z.string().trim().nullable().optional(),
});

const evaluateLeaveSchema = z.object({
  onaylandiMi: z.boolean(),
  retGerekcesi: z.string().trim().optional(),
});

function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new KuralIhlaliHatasi("IK-08", `Gecersiz takvim tarihi: ${dateStr}.`, 400);
  }
  return dt;
}

export async function createLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createLeaveSchema.parse(req.body);
    // İK-08: Sağlık/Rapor ve Mazeret izinlerinde açıklama (en az 3 karakter) zorunludur.
    IzinTalebiServisi.aciklamaKurallariniDogrula(parsed.izinTuru, parsed.aciklama);
    const baslangic = parseDateOnly(parsed.baslangicTarihi);
    const bitis = parseDateOnly(parsed.bitisTarihi);

    const mevcutIzinler = await prisma.izinTalebi.findMany({
      where: { calisanId: req.user!.kullaniciId },
      select: {
        izinId: true,
        calisanId: true,
        baslangicTarihi: true,
        bitisTarihi: true,
        durum: true,
      },
    });

    // IK-08: Bitis tarihi baslangictan once olamaz ve mevcut aktif/onayli izinlerle cakisamaz.
    IzinTalebiServisi.olusturmaKurallariniDogrula(
      baslangic,
      bitis,
      mevcutIzinler.map((i) => ({ ...i, durum: i.durum as IzinDurumu }))
    );

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const yeniIzin = await prisma.izinTalebi.create({
      data: {
        calisanId: req.user!.kullaniciId,
        baslangicTarihi: baslangic,
        bitisTarihi: bitis,
        izinTuru: parsed.izinTuru,
        aciklama: parsed.aciklama ?? "",
        durum: IzinDurumu.BEKLIYOR,
        olusturmaZamani: sunucu.instant,
      },
    });

    // Yoneticisine veya sistem yoneticisine bildirim gonder
    let aliciId: number | null = null;
    if (req.user!.rol === Rol.DEPARTMAN_YONETICISI || req.user!.rol === Rol.SISTEM_YONETICISI) {
      const admin = await prisma.kullanici.findFirst({
        where: {
          rol: Rol.SISTEM_YONETICISI,
          aktifMi: true,
          kullaniciId: { not: req.user!.kullaniciId },
        },
      });
      aliciId = admin?.kullaniciId ?? null;
    } else if (req.user!.departmanId) {
      const dept = await prisma.departman.findUnique({ where: { departmanId: req.user!.departmanId } });
      aliciId = dept?.yoneticiId ?? null;
    }

    if (aliciId && aliciId !== req.user!.kullaniciId) {
      const gunSayisi = IzinTalebiServisi.gunSayisiHesapla(baslangic, bitis);
      await prisma.bildirim.create({
        data: {
          aliciKullaniciId: aliciId,
          baslik: "Yeni Izin Talebi",
          mesaj: `${req.user!.ad} ${req.user!.soyad} tarafindan ${parsed.baslangicTarihi} - ${parsed.bitisTarihi} (${gunSayisi} gun, ${parsed.izinTuru}) izin talebi olusturuldu.`,
          tur: BildirimTuru.IZIN_KARARI,
          ilgiliKayitId: yeniIzin.izinId,
          olusturmaZamani: sunucu.instant,
        },
      });
    }

    res.status(201).json({
      success: true,
      message: "Izin talebiniz olusturuldu ve onay bekliyor.",
      izin: yeniIzin,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyLeaves(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // IK-02: Calisan yalnizca kendi izin taleplerini goruntuler.
    const izinler = await prisma.izinTalebi.findMany({
      where: { calisanId: req.user!.kullaniciId },
      include: {
        onaylayanYonetici: { select: { kullaniciId: true, ad: true, soyad: true } },
      },
      orderBy: { olusturmaZamani: "desc" },
    });

    res.json({ success: true, izinler });
  } catch (err) {
    next(err);
  }
}

export async function getPendingLeaves(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { kullaniciId, rol, yonetilenDepartmanId } = req.user!;

    // IK-02 & IK-09: Kendi talepleri onay listesinde yer almaz.
    // Departman yoneticisi ve sistem yoneticisi talepleri yalnizca Sistem Yoneticisine duser.
    const whereClause =
      rol === Rol.SISTEM_YONETICISI
        ? {
            calisanId: { not: kullaniciId },
          }
        : {
            calisanId: { not: kullaniciId },
            calisan: {
              departmanId: yonetilenDepartmanId ?? -1,
              rol: { notIn: [Rol.DEPARTMAN_YONETICISI, Rol.SISTEM_YONETICISI] },
            },
          };

    const izinler = await prisma.izinTalebi.findMany({
      where: whereClause,
      include: {
        calisan: {
          select: {
            kullaniciId: true,
            ad: true,
            soyad: true,
            rol: true,
            departmanId: true,
            departman: { select: { departmanAdi: true } },
          },
        },
        onaylayanYonetici: { select: { kullaniciId: true, ad: true, soyad: true } },
      },
      orderBy: { olusturmaZamani: "desc" },
    });

    res.json({ success: true, izinler });
  } catch (err) {
    next(err);
  }
}

export async function evaluateLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const izinId = Number(req.params.id);
    if (!Number.isInteger(izinId) || izinId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz izin kimligi.", 400);
    }

    const { onaylandiMi, retGerekcesi } = evaluateLeaveSchema.parse(req.body);

    const talep = await prisma.izinTalebi.findUnique({
      where: { izinId },
      include: { calisan: true },
    });

    if (!talep) {
      throw new KuralIhlaliHatasi("VERITABANI", "Izin talebi bulunamadi.", 404);
    }

    // IK-09 / IK-02 / IK-10 kurallari domain servisi ile denetlenir.
    IzinTalebiServisi.degerlendirmeKurallariniDogrula({
      talepSahibiId: talep.calisanId,
      talepSahibiRol: talep.calisan.rol as Rol,
      talepSahibiDepartmanId: talep.calisan.departmanId,
      talepDurumu: talep.durum as IzinDurumu,
      degerlendirenId: req.user!.kullaniciId,
      degerlendirenRol: req.user!.rol,
      degerlendirenYonetilenDepartmanId: req.user!.yonetilenDepartmanId,
      onaylandiMi,
      retGerekcesi,
    });

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const yeniDurum = onaylandiMi ? IzinDurumu.ONAYLANDI : IzinDurumu.REDDEDILDI;

    const guncelTalep = await prisma.izinTalebi.update({
      where: { izinId },
      data: {
        durum: yeniDurum,
        onaylayanYoneticiId: req.user!.kullaniciId,
        retGerekcesi: onaylandiMi ? null : retGerekcesi!.trim(),
        kararZamani: sunucu.instant,
      },
    });

    await prisma.bildirim.create({
      data: {
        aliciKullaniciId: talep.calisanId,
        baslik: "Izin Karari",
        mesaj: onaylandiMi
          ? `Izin talebiniz (#${izinId}) onaylandi.`
          : `Izin talebiniz (#${izinId}) reddedildi: ${retGerekcesi!.trim()}`,
        tur: BildirimTuru.IZIN_KARARI,
        ilgiliKayitId: izinId,
        olusturmaZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: onaylandiMi ? "Izin talebi onaylandi." : "Izin talebi gerekceyle reddedildi.",
      izin: guncelTalep,
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelLeave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const izinId = Number(req.params.id);
    if (!Number.isInteger(izinId) || izinId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz izin kimligi.", 400);
    }

    const talep = await prisma.izinTalebi.findUnique({
      where: { izinId },
      include: { calisan: true },
    });

    if (!talep) {
      throw new KuralIhlaliHatasi("VERITABANI", "Izin talebi bulunamadi.", 404);
    }

    // IK-10 & IK-09: Bekleyen izin calisan tarafindan iptal edilebilir; onayli izin iptali yetkili yonetici/sistem yoneticisi onayi gerektirir.
    IzinTalebiServisi.iptalKurallariniDogrula({
      talepSahibiId: talep.calisanId,
      talepSahibiRol: talep.calisan.rol as Rol,
      talepDurumu: talep.durum as IzinDurumu,
      islemYapanId: req.user!.kullaniciId,
      islemYapanRol: req.user!.rol,
      talepSahibiDepartmanId: talep.calisan.departmanId,
      islemYapanYonetilenDepartmanId: req.user!.yonetilenDepartmanId,
    });

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const guncelTalep = await prisma.izinTalebi.update({
      where: { izinId },
      data: {
        durum: IzinDurumu.IPTAL_EDILDI,
        kararZamani: sunucu.instant,
      },
    });

    if (req.user!.kullaniciId !== talep.calisanId) {
      await prisma.bildirim.create({
        data: {
          aliciKullaniciId: talep.calisanId,
          baslik: "Izin Iptal Onayi",
          mesaj: `Onayli izin talebiniz (#${izinId}) yonetici onayi ile iptal edildi.`,
          tur: BildirimTuru.IZIN_KARARI,
          ilgiliKayitId: izinId,
          olusturmaZamani: sunucu.instant,
        },
      });
    }

    res.json({
      success: true,
      message: "Izin talebi iptal edildi.",
      izin: guncelTalep,
    });
  } catch (err) {
    next(err);
  }
}
