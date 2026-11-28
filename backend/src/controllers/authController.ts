// Ahmad Alamin - 230404933 (UC-01 Oturum Acma, Profil ve Sifre Yonetimi - IK-01, IK-02, IK-04)
import { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { KuralIhlaliHatasi } from "../domain/enums";
import { Kullanici } from "../domain/Kullanici";
import { DevamKaydiServisi } from "../domain/DevamKaydi";

const loginSchema = z.object({
  kullaniciAdi: z.string().trim().min(1, "Kullanici adi bos olamaz."),
  sifre: z.string().min(1, "Sifre bos olamaz."),
});

const passwordSchema = z.object({
  eskiSifre: z.string().min(1, "Mevcut sifre girilmelidir."),
  yeniSifre: z.string().min(6, "Yeni sifre en az 6 karakter olmalidir."),
});

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { kullaniciAdi, sifre } = loginSchema.parse(req.body);

    const dbUser = await prisma.kullanici.findUnique({
      where: { kullaniciAdi },
      include: { departman: true },
    });

    // IK-01: Kullanici bulunamazsa veya sifre uyusmazsa oturum acilmaz.
    if (!dbUser) {
      throw new KuralIhlaliHatasi("IK-01", "Kullanici adi veya sifre hatali.", 401);
    }

    // IK-01: Pasife alinmis hesaplar sisteme giris yapamaz.
    Kullanici.aktifHesapDogrula(dbUser.aktifMi);

    const sifreDogruMu = await bcrypt.compare(sifre, dbUser.sifreHash);
    if (!sifreDogruMu) {
      throw new KuralIhlaliHatasi("IK-01", "Kullanici adi veya sifre hatali.", 401);
    }

    // IK-04: Son giris zamani Europe/Istanbul sunucu saatine gore kaydedilir.
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const guncelUser = await prisma.kullanici.update({
      where: { kullaniciId: dbUser.kullaniciId },
      data: { sonGirisTarihi: sunucu.instant },
      include: { departman: true },
    });

    const secret = process.env.JWT_SECRET || "sirket-devam-gorev-super-gizli-anahtar-2026";
    const expiresIn = (process.env.JWT_EXPIRES_IN || "12h") as jwt.SignOptions["expiresIn"];
    const token = jwt.sign(
      {
        kullaniciId: guncelUser.kullaniciId,
        rol: guncelUser.rol,
      },
      secret,
      { expiresIn }
    );

    const { sifreHash: _gizli, ...guvenliUser } = guncelUser;
    res.json({
      success: true,
      message: "Oturum basariyla acildi.",
      token,
      user: guvenliUser,
    });
  } catch (err) {
    next(err);
  }
}

export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.kullanici.findUnique({
      where: { kullaniciId: req.user!.kullaniciId },
      include: { departman: true },
    });

    if (!user) {
      throw new KuralIhlaliHatasi("IK-01", "Kullanici bulunamadi.", 404);
    }

    const bildirimler = await prisma.bildirim.findMany({
      where: { aliciKullaniciId: user.kullaniciId },
      orderBy: { olusturmaZamani: "desc" },
      take: 25,
    });

    const { sifreHash: _gizli, ...guvenliUser } = user;
    res.json({
      success: true,
      user: guvenliUser,
      bildirimler,
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { eskiSifre, yeniSifre } = passwordSchema.parse(req.body);
    Kullanici.yeniSifreGecerliMi(yeniSifre);

    const user = await prisma.kullanici.findUnique({
      where: { kullaniciId: req.user!.kullaniciId },
    });

    if (!user) {
      throw new KuralIhlaliHatasi("IK-01", "Kullanici bulunamadi.", 404);
    }

    Kullanici.aktifHesapDogrula(user.aktifMi);

    const eslesiyorMu = await bcrypt.compare(eskiSifre, user.sifreHash);
    if (!eslesiyorMu) {
      throw new KuralIhlaliHatasi("IK-01", "Mevcut sifreniz hatali.", 400);
    }

    const yeniHash = await bcrypt.hash(yeniSifre, 10);
    await prisma.kullanici.update({
      where: { kullaniciId: user.kullaniciId },
      data: { sifreHash: yeniHash },
    });

    res.json({
      success: true,
      message: "Sifreniz basariyla guncellendi.",
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const bildirimId = Number(req.params.id);
    if (!Number.isInteger(bildirimId) || bildirimId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz bildirim kimligi.", 400);
    }

    const bildirim = await prisma.bildirim.findUnique({ where: { bildirimId } });
    if (!bildirim || bildirim.aliciKullaniciId !== req.user!.kullaniciId) {
      throw new KuralIhlaliHatasi("IK-02", "Bu bildirime erisim yetkiniz yok.", 403);
    }

    const guncel = await prisma.bildirim.update({
      where: { bildirimId },
      data: { okunduMu: true },
    });

    res.json({ success: true, bildirim: guncel });
  } catch (err) {
    next(err);
  }
}
