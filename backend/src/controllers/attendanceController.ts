// Ahmad Alamin - 230404933 (UC-02 Ise Giris/Cikis, UC-03 Konum Dogrulama - IK-03, IK-04, IK-05, IK-13)
// Mohamad BIRAHJAKLI - 230404939 (Devam Duzeltme Talebi Olusturma - IK-07)
import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { DevamDurumu, DuzeltmeTuru, KuralIhlaliHatasi, TalepDurumu } from "../domain/enums";
import { KonumBilgisi } from "../domain/KonumServisi";
import { DevamKaydiServisi, SistemAyarlariVerisi } from "../domain/DevamKaydi";
import { AylikMaliOzetServisi, DuzeltmeTalebiServisi } from "../domain/AylikMaliOzet";
import { hasApprovedLeave } from "../services/hasApprovedLeave";

const konumSchema = z.object({
  enlem: z.coerce.number().min(-90, "Gecersiz enlem degeri.").max(90, "Gecersiz enlem degeri."),
  boylam: z.coerce.number().min(-180, "Gecersiz boylam degeri.").max(180, "Gecersiz boylam degeri."),
  dogrulukPayi: z.coerce.number().min(0, "GPS dogruluk payi negatif olamaz."),
});

const duzeltmeTalepSchema = z.object({
  tarih: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG formatinda olmalidir."),
  duzeltmeTuru: z.nativeEnum(DuzeltmeTuru),
  gerekce: z.string().trim().optional().default(""),
});

function parseStrictUtcDate(dateStr: string, rule = "DOGRULAMA"): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    throw new KuralIhlaliHatasi(rule, `Gecersiz takvim tarihi: ${dateStr}.`, 400);
  }
  return dt;
}

async function getAyarlar(): Promise<SistemAyarlariVerisi> {
  const ayar = await prisma.sistemAyarlari.findFirst();
  if (!ayar) {
    throw new KuralIhlaliHatasi("SISTEM", "Sistem ayarlari tanimlanmamis.", 500);
  }
  return ayar;
}

export async function checkIn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = konumSchema.parse(req.body);
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    const mevcutKayit = await prisma.devamKaydi.findUnique({
      where: {
        calisanId_tarih: {
          calisanId: req.user!.kullaniciId,
          tarih: sunucu.tarihUtcDate,
        },
      },
    });

    const onayliIzinVarMi = await hasApprovedLeave(req.user!.kullaniciId, sunucu.tarihUtcDate);

    const konum = new KonumBilgisi(parsed.enlem, parsed.boylam, parsed.dogrulukPayi, sunucu.instant);

    // İK-03, İK-04, İK-05, İK-10, İK-13: Ofis konum/belirsizlik kontrolü, sunucu saati, günde tek giriş, onaylı izin engeli ve erken/geç puanlama domain katmanında doğrulanır.
    const sonuc = DevamKaydiServisi.iseGirisHazirla({
      mevcutGunKaydiVarMi: Boolean(mevcutKayit),
      onayliIzinVarMi,
      konum,
      ayarlar,
    });

    const kayit = await prisma.devamKaydi.create({
      data: {
        calisanId: req.user!.kullaniciId,
        tarih: sonuc.tarih,
        girisZamani: sonuc.girisZamani,
        girisEnlem: konum.enlem,
        girisBoylam: konum.boylam,
        girisDogrulukPayi: konum.dogrulukPayi,
        girisOlcumZamani: konum.olcumZamani,
        durum: sonuc.durum,
        adayYesilPuan: sonuc.adayYesilPuan,
        kesinlesenYesilPuan: sonuc.kesinlesenYesilPuan,
        kirmiziPuan: sonuc.kirmiziPuan,
        erkenGirisOnaylandiMi: false,
      },
    });

    res.status(201).json({
      success: true,
      message: `Ise giris kaydedildi (${kayit.durum}).`,
      kayit,
    });
  } catch (err) {
    next(err);
  }
}

export async function checkOut(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = konumSchema.parse(req.body);
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    const mevcutKayit = await prisma.devamKaydi.findUnique({
      where: {
        calisanId_tarih: {
          calisanId: req.user!.kullaniciId,
          tarih: sunucu.tarihUtcDate,
        },
      },
    });

    const konum = new KonumBilgisi(parsed.enlem, parsed.boylam, parsed.dogrulukPayi, sunucu.instant);

    // İK-03, İK-04, İK-05: Ofis konumu, sunucu saati ve aktif giriş olmadan çıkış yapılamaması kuralları domain katmanında doğrulanır.
    const sonuc = DevamKaydiServisi.iseCikisHazirla({
      mevcutKayit,
      konum,
      ayarlar,
    });

    const guncelKayit = await prisma.devamKaydi.update({
      where: { kayitId: mevcutKayit!.kayitId },
      data: {
        cikisZamani: sonuc.cikisZamani,
        cikisEnlem: konum.enlem,
        cikisBoylam: konum.boylam,
        cikisDogrulukPayi: konum.dogrulukPayi,
        cikisOlcumZamani: konum.olcumZamani,
      },
    });

    res.json({
      success: true,
      message: "Ise cikis basariyla kaydedildi.",
      kayit: guncelKayit,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyAttendance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    // IK-02: Calisan yalnizca kendi devam kayitlarini goruntuler.
    const kayitlar = await prisma.devamKaydi.findMany({
      where: { calisanId: req.user!.kullaniciId },
      orderBy: { tarih: "desc" },
    });

    const bugunkuKayit = await prisma.devamKaydi.findUnique({
      where: {
        calisanId_tarih: {
          calisanId: req.user!.kullaniciId,
          tarih: sunucu.tarihUtcDate,
        },
      },
    });

    res.json({
      success: true,
      sunucuTarihi: sunucu.tarihStr,
      sunucuSaati: sunucu.instant.toISOString(),
      bugunkuKayit,
      ayarlar: {
        sirketEnlem: ayarlar.sirketEnlem,
        sirketBoylam: ayarlar.sirketBoylam,
        kabulYaricapiMetre: ayarlar.kabulYaricapiMetre,
        maksimumBelirsizlikMetre: ayarlar.maksimumBelirsizlikMetre,
        mesaiBaslangic: ayarlar.mesaiBaslangic,
        mesaiBitis: ayarlar.mesaiBitis,
        zamanDilimi: ayarlar.zamanDilimi,
      },
      kayitlar,
    });
  } catch (err) {
    next(err);
  }
}

export async function createCorrectionRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = duzeltmeTalepSchema.parse(req.body);
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    const tarihUtcDate = parseStrictUtcDate(parsed.tarih, "IK-07");

    // IK-14: Kilitlenmis aylik mali ozet donemine ait gunler icin duzeltme talebi acilamaz.
    const mevcutMaliOzet = await prisma.aylikMaliOzet.findUnique({
      where: {
        calisanId_yil_ay: {
          calisanId: req.user!.kullaniciId,
          yil: tarihUtcDate.getUTCFullYear(),
          ay: tarihUtcDate.getUTCMonth() + 1,
        },
      },
    });
    if (mevcutMaliOzet) {
      AylikMaliOzetServisi.kilitKontrolu(mevcutMaliOzet.kilitliMi);
    }

    if (await hasApprovedLeave(req.user!.kullaniciId, tarihUtcDate)) {
      throw new KuralIhlaliHatasi("IK-10", "Onaylı izin günleri için devam düzeltme talebi oluşturulamaz.", 400);
    }

    const mevcutKayit = await prisma.devamKaydi.findUnique({
      where: {
        calisanId_tarih: {
          calisanId: req.user!.kullaniciId,
          tarih: tarihUtcDate,
        },
      },
    });

    const bekleyenTalep = await prisma.devamDuzeltmeTalebi.findFirst({
      where: {
        calisanId: req.user!.kullaniciId,
        tarih: tarihUtcDate,
        duzeltmeTuru: parsed.duzeltmeTuru,
        durum: TalepDurumu.BEKLIYOR,
      },
    });

    // IK-07: Talep turu, gerekce ve tarih kurallari kontrol edilir.
    DuzeltmeTalebiServisi.olusturmaKurallariniDogrula({
      tarihUtcDate,
      bugunUtcDate: sunucu.tarihUtcDate,
      duzeltmeTuru: parsed.duzeltmeTuru,
      gerekce: parsed.gerekce,
      mevcutKayit,
      bekleyenAyniTurVarMi: Boolean(bekleyenTalep),
    });

    const talep = await prisma.devamDuzeltmeTalebi.create({
      data: {
        calisanId: req.user!.kullaniciId,
        devamKaydiId: mevcutKayit?.kayitId ?? null,
        tarih: tarihUtcDate,
        duzeltmeTuru: parsed.duzeltmeTuru,
        gerekce: parsed.gerekce,
        durum: TalepDurumu.BEKLIYOR,
      },
    });

    res.status(201).json({
      success: true,
      message: "Devam duzeltme talebiniz Sistem Yoneticisi incelemesine gonderildi.",
      talep,
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyCorrectionRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // İK-02: Çalışan yalnızca kendi devam düzeltme taleplerini görüntüleyebilir.
    const talepler = await prisma.devamDuzeltmeTalebi.findMany({
      where: { calisanId: req.user!.kullaniciId },
      orderBy: { olusturmaZamani: "desc" },
    });

    res.json({ success: true, talepler });
  } catch (err) {
    next(err);
  }
}
