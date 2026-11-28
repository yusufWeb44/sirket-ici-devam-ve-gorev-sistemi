// Youssef AYOUBI - 230404906 (JWT Kimlik Dogrulama ve RBAC Rol Yetki Muhafizlari - IK-01, IK-02)
import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { KuralIhlaliHatasi, Rol } from "../domain/enums";
import { Kullanici } from "../domain/Kullanici";

export interface JwtKullaniciBilgisi {
  kullaniciId: number;
  kullaniciAdi: string;
  ad: string;
  soyad: string;
  rol: Rol;
  aktifMi: boolean;
  departmanId: number | null;
  yonetilenDepartmanId: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtKullaniciBilgisi;
    }
  }
}

export async function authMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new KuralIhlaliHatasi("IK-01", "Oturum acilmadan bu isleme erisilemez. Lutfen giris yapin.", 401);
    }

    const token = authHeader.slice(7).trim();
    const secret = process.env.JWT_SECRET || "sirket-devam-gorev-super-gizli-anahtar-2026";

    let decoded: { kullaniciId: number };
    try {
      decoded = jwt.verify(token, secret) as { kullaniciId: number };
    } catch {
      throw new KuralIhlaliHatasi("IK-01", "Oturum suresi dolmus veya token gecersiz. Tekrar giris yapin.", 401);
    }

    // IK-01: Her istekte kullanicinin guncel aktiflik ve rol durumu veritabanindan dogrulanir.
    const dbUser = await prisma.kullanici.findUnique({
      where: { kullaniciId: decoded.kullaniciId },
    });

    if (!dbUser) {
      throw new KuralIhlaliHatasi("IK-01", "Kullanici hesabi bulunamadi.", 401);
    }

    Kullanici.aktifHesapDogrula(dbUser.aktifMi);

    req.user = {
      kullaniciId: dbUser.kullaniciId,
      kullaniciAdi: dbUser.kullaniciAdi,
      ad: dbUser.ad,
      soyad: dbUser.soyad,
      rol: dbUser.rol as Rol,
      aktifMi: dbUser.aktifMi,
      departmanId: dbUser.departmanId,
      yonetilenDepartmanId: dbUser.yonetilenDepartmanId ?? dbUser.departmanId,
    };

    next();
  } catch (err) {
    next(err);
  }
}

// IK-02: Belirli rollere izin veren Express middleware olusturucu.
export function rolGerekli(izinliRoller: Rol[], islemAciklamasi = "Bu islem") {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.user) {
        throw new KuralIhlaliHatasi("IK-01", "Oturum acilmadan islem yapilamaz.", 401);
      }
      Kullanici.rolYetkisiDogrula(req.user.rol, izinliRoller, islemAciklamasi);
      next();
    } catch (err) {
      next(err);
    }
  };
}
