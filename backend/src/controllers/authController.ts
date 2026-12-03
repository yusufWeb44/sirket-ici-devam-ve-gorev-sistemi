// Ahmad Alamin - 230404933 (UC-01 Oturum Acma, Profil ve Sifre Yonetimi - IK-01, IK-02, IK-04)
import { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { BildirimTuru, KuralIhlaliHatasi, Rol } from "../domain/enums";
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

const forgotPasswordRequestSchema = z.object({
  kullaniciAdi: z
    .string({ required_error: "Kullanıcı adı boş olamaz.", invalid_type_error: "Kullanıcı adı metin olmalıdır." })
    .trim()
    .min(1, "Kullanıcı adı boş olamaz."),
  iletisimBilgisi: z
    .string({ invalid_type_error: "İletişim bilgisi metin olmalıdır." })
    .trim()
    .max(120, "İletişim bilgisi en fazla 120 karakter olabilir.")
    .optional(),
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
    // İK-01: Şifre güncellemesi aktif hesap, mevcut şifre doğrulaması ve en az 6 karakter kuralına tabidir.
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
    await prisma.$transaction([
      prisma.kullanici.update({
        where: { kullaniciId: user.kullaniciId },
        data: { sifreHash: yeniHash },
      }),
      prisma.bildirim.updateMany({
        where: {
          aliciKullaniciId: user.kullaniciId,
          baslik: "Geçici Şifre Tanımlandı",
          okunduMu: false,
        },
        data: { okunduMu: true },
      }),
    ]);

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
    // İK-02: Kullanıcı yalnızca kendisine ait bildirimleri okundu olarak işaretleyebilir.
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

// UC-01 / İK-01: Oturum açamayan kullanıcının şifre sıfırlama talebi aktif Sistem Yöneticilerine bildirilir.
export async function requestPasswordReset(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { kullaniciAdi, iletisimBilgisi } = forgotPasswordRequestSchema.parse(req.body);
    const temizArama = kullaniciAdi.trim().replace(/^@+/, "");
    if (!temizArama) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Geçerli bir kullanıcı adı veya e-posta girin.", 400);
    }

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");

    const dbUser = await prisma.kullanici.findFirst({
      where: {
        OR: [
          { kullaniciAdi: { equals: temizArama, mode: "insensitive" } },
          { eposta: { equals: temizArama, mode: "insensitive" } },
        ],
      },
      select: {
        kullaniciId: true,
        kullaniciAdi: true,
        ad: true,
        soyad: true,
      },
    });

    if (!dbUser) {
      throw new KuralIhlaliHatasi(
        "IK-01",
        "Bu kullanıcı adı veya e-posta ile eşleşen bir hesap bulunamadı.",
        404
      );
    }

    const aktifYoneticiler = await prisma.kullanici.findMany({
      where: { rol: Rol.SISTEM_YONETICISI, aktifMi: true },
      select: { kullaniciId: true },
    });

    if (aktifYoneticiler.length === 0) {
      throw new KuralIhlaliHatasi(
        "SISTEM",
        "Bildirim gönderilecek aktif sistem yöneticisi bulunamadı.",
        404
      );
    }

    const onSaniyeOnce = new Date(sunucu.instant.getTime() - 10 * 1000);
    const cokYakinTalep = await prisma.islemGecmisiLog.findFirst({
      where: {
        islemTuru: "SIFRE_SIFIRLAMA_TALEBI",
        hedefKayitId: dbUser.kullaniciId,
        islemZamani: { gte: onSaniyeOnce },
      },
    });

    if (cokYakinTalep) {
      throw new KuralIhlaliHatasi(
        "IK-01",
        "Bu hesap için talebiniz az önce iletildi. Lütfen birkaç saniye bekleyin.",
        429
      );
    }

    const temizIletisim = iletisimBilgisi && iletisimBilgisi.length > 0 ? iletisimBilgisi : null;
    const bildirimMesaji = temizIletisim
      ? `@${dbUser.kullaniciAdi} (${dbUser.ad} ${dbUser.soyad}) şifre sıfırlama talep etti. İletişim: ${temizIletisim}`
      : `@${dbUser.kullaniciAdi} (${dbUser.ad} ${dbUser.soyad}) şifre sıfırlama talep etti.`;

    await prisma.$transaction([
      ...aktifYoneticiler.map((admin) =>
        prisma.bildirim.create({
          data: {
            aliciKullaniciId: admin.kullaniciId,
            baslik: "Şifre Sıfırlama Talebi",
            mesaj: bildirimMesaji,
            tur: BildirimTuru.DUZELTME_SONUCU,
            ilgiliKayitId: dbUser.kullaniciId,
            olusturmaZamani: sunucu.instant,
          },
        })
      ),
      prisma.islemGecmisiLog.create({
        data: {
          islemYapanKullaniciId: dbUser.kullaniciId,
          islemTuru: "SIFRE_SIFIRLAMA_TALEBI",
          hedefKayitId: dbUser.kullaniciId,
          eskiDeger: "-",
          yeniDeger: `${aktifYoneticiler.length} yönetici bilgilendirildi`,
          gerekce: bildirimMesaji,
          islemZamani: sunucu.instant,
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Talebiniz sistem yöneticisine iletildi. Yeni şifreniz tanımlandığında bilgi verilecektir.",
    });
  } catch (err) {
    next(err);
  }
}
