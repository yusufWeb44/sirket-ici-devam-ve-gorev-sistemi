// Mohamad BIRAHJAKLI - 230404939 (Merkezi Hata Yakalayici ve Yapilandirilmis IK Kurali Yaniti)
import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { KuralIhlaliHatasi } from "../domain/enums";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof KuralIhlaliHatasi) {
    res.status(err.statusCode).json({
      success: false,
      rule: err.rule,
      message: err.message,
    });
    return;
  }

  if (err instanceof ZodError) {
    const ilkHata = err.errors[0]?.message ?? "Gecersiz girdi verisi.";
    res.status(400).json({
      success: false,
      rule: "DOGRULAMA",
      message: ilkHata,
    });
    return;
  }

  if (typeof err === "object" && err !== null && "code" in err) {
    const prismaErr = err as { code?: string };
    if (prismaErr.code === "P2002") {
      res.status(400).json({
        success: false,
        rule: "VERITABANI",
        message: "Bu kayit veya benzersiz alan sistemde zaten mevcut.",
      });
      return;
    }
    if (prismaErr.code === "P2025") {
      res.status(404).json({
        success: false,
        rule: "VERITABANI",
        message: "Istenen kayit veritabaninda bulunamadi.",
      });
      return;
    }
  }

  console.error("Beklenmeyen sunucu hatasi:", err);
  res.status(500).json({
    success: false,
    rule: "SISTEM",
    message: "Sunucuda beklenmeyen bir hata olustu.",
  });
}
