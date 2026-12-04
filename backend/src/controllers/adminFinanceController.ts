// Mohamad BIRAHJAKLI - 230404939 (UC-09 Rapor & Mali Ozet Kilitleme, Duzeltme Karari, Denetim Logu - IK-07, IK-13, IK-14)
// Youssef AYOUBI - 230404906 (UC-10 Kullanici, Rol ve Departman Yonetimi - IK-01, IK-02)
// Ahmad Alamin - 230404933 (UC-10 Sistem Ayarlari ve Devamsizlik Isaretleme - IK-03, IK-04, IK-06, IK-13)
import { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../config/prisma";
import {
  BildirimTuru,
  DevamDurumu,
  DuzeltmeTuru,
  GorevDurumu,
  IzinDurumu,
  KuralIhlaliHatasi,
  Rol,
  TalepDurumu,
} from "../domain/enums";
import { DevamKaydiServisi, SistemAyarlariVerisi } from "../domain/DevamKaydi";
import { AylikMaliOzetServisi, DuzeltmeTalebiServisi } from "../domain/AylikMaliOzet";
import { Kullanici } from "../domain/Kullanici";
import { hasApprovedLeave } from "../services/hasApprovedLeave";

const evaluateCorrectionSchema = z.object({
  onay: z.boolean(),
  kararGerekcesi: z.string().trim().optional().default(""),
  duzeltilmisGiris: z.string().optional().nullable(),
  duzeltilmisCikis: z.string().optional().nullable(),
});

const earlyApprovalSchema = z.object({
  onay: z.boolean(),
  gerekce: z.string().trim().optional(),
});

const markAbsentSchema = z.object({
  tarih: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tarih YYYY-AA-GG formatinda olmalidir."),
});

const financialSummarySchema = z.object({
  calisanId: z.coerce.number().int().positive("Gecerli bir calisan secilmelidir."),
  yil: z.coerce.number().int().min(2000).max(2100),
  ay: z.coerce.number().int().min(1).max(12),
});

const createUserSchema = z.object({
  kullaniciAdi: z.string().trim().min(3, "Kullanici adi en az 3 karakter olmalidir."),
  sifre: z.string().min(6, "Sifre en az 6 karakter olmalidir."),
  ad: z.string().trim().min(2),
  soyad: z.string().trim().min(2),
  eposta: z.string().email("Gecerli bir e-posta adresi girin."),
  telefon: z.string().trim().optional(),
  rol: z.nativeEnum(Rol),
  departmanId: z.coerce.number().int().positive().nullable().optional(),
  unvan: z.string().trim().optional(),
  temelUcret: z.coerce.number().min(0).default(40000),
});

const resetUserPasswordSchema = z.object({
  yeniSifre: z
    .string({ required_error: "Yeni şifre girilmelidir.", invalid_type_error: "Yeni şifre metin olmalıdır." })
    .min(6, "Yeni şifre en az 6 karakter olmalıdır."),
});

const settingsSchema = z.object({
  sirketEnlem: z.coerce.number().min(-90).max(90),
  sirketBoylam: z.coerce.number().min(-180).max(180),
  kabulYaricapiMetre: z.coerce.number().positive(),
  maksimumBelirsizlikMetre: z.coerce.number().positive(),
  mesaiBaslangic: z.string().regex(/^\d{2}:\d{2}$/, "Saat SS:DD formatinda olmalidir."),
  mesaiBitis: z.string().regex(/^\d{2}:\d{2}$/, "Saat SS:DD formatinda olmalidir."),
  calismaGunleri: z.array(z.string()).min(1, "En az bir calisma gunu secilmelidir."),
  yesilPuanEsikDakika: z.coerce.number().int().positive(),
  kirmiziPuanAltDakika: z.coerce.number().int().positive(),
  asiriGecEsikDakika: z.coerce.number().int().positive(),
  yesilPuanPrimTutari: z.coerce.number().min(0),
  kirmiziPuanKesintiTutari: z.coerce.number().min(0),
  zamanDilimi: z.string().trim().min(3).default("Europe/Istanbul"),
});

async function getAyarlar(): Promise<SistemAyarlariVerisi> {
  const ayar = await prisma.sistemAyarlari.findFirst();
  if (!ayar) {
    throw new KuralIhlaliHatasi("SISTEM", "Sistem ayarlari bulunamadi.", 500);
  }
  return ayar;
}

// IK-14: Ilgili calisan ve ay icin mali ozet kilitlenmisse degisiklik yapilmasini engeller.
async function assertPeriodNotLocked(calisanId: number, tarih: Date): Promise<void> {
  const mevcutOzet = await prisma.aylikMaliOzet.findUnique({
    where: {
      calisanId_yil_ay: {
        calisanId,
        yil: tarih.getUTCFullYear(),
        ay: tarih.getUTCMonth() + 1,
      },
    },
  });
  if (mevcutOzet) {
    AylikMaliOzetServisi.kilitKontrolu(mevcutOzet.kilitliMi);
  }
}

function parseIstanbulDateTimeInput(tarihStr: string, saatVeyaIso?: string | null): Date | null {
  if (!saatVeyaIso || saatVeyaIso.trim().length === 0) return null;
  const trimmed = saatVeyaIso.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return new Date(`${tarihStr}T${trimmed}:00+03:00`);
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) {
    throw new KuralIhlaliHatasi("IK-07", `Gecersiz tarih/saat degeri: ${trimmed}`, 400);
  }
  return dt;
}

export async function getDashboardOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);
    const { kullaniciId, rol, yonetilenDepartmanId } = req.user!;

    const bugunkuKayit = await prisma.devamKaydi.findUnique({
      where: { calisanId_tarih: { calisanId: kullaniciId, tarih: sunucu.tarihUtcDate } },
    });

    const kendiGorevSayisi = await prisma.gorev.count({
      where: { atananCalisanId: kullaniciId, durum: { not: GorevDurumu.TAMAMLANDI } },
    });

    const bekleyenKendiIzinSayisi = await prisma.izinTalebi.count({
      where: { calisanId: kullaniciId, durum: IzinDurumu.BEKLIYOR },
    });

    const okunmamisBildirimSayisi = await prisma.bildirim.count({
      where: { aliciKullaniciId: kullaniciId, okunduMu: false },
    });

    const bekleyenYoneticiIzinSayisi =
      rol === Rol.DEPARTMAN_YONETICISI
        ? await prisma.izinTalebi.count({
            where: {
              durum: IzinDurumu.BEKLIYOR,
              calisan: {
                departmanId: yonetilenDepartmanId ?? -1,
                rol: { notIn: [Rol.DEPARTMAN_YONETICISI, Rol.SISTEM_YONETICISI] },
              },
              NOT: { calisanId: kullaniciId },
            },
          })
        : rol === Rol.SISTEM_YONETICISI
          ? await prisma.izinTalebi.count({
              where: { durum: IzinDurumu.BEKLIYOR, NOT: { calisanId: kullaniciId } },
            })
          : 0;

    const incelemeBekleyenGorevSayisi = await prisma.gorev.count({
      where: { incelemeSorumlusuId: kullaniciId, durum: GorevDurumu.INCELEME_BEKLIYOR },
    });

    const bekleyenDuzeltmeSayisi =
      rol === Rol.SISTEM_YONETICISI
        ? await prisma.devamDuzeltmeTalebi.count({ where: { durum: TalepDurumu.BEKLIYOR } })
        : 0;

    let bekleyenErkenGirisSayisi = 0;
    if (rol === Rol.SISTEM_YONETICISI) {
      const kararLoglari = await prisma.islemGecmisiLog.findMany({
        where: { islemTuru: "ERKEN_GIRIS_KARARI" },
        select: { hedefKayitId: true },
      });
      const kararaBaglananIds = Array.from(new Set(kararLoglari.map((l) => l.hedefKayitId)));
      bekleyenErkenGirisSayisi = await prisma.devamKaydi.count({
        where: {
          durum: DevamDurumu.ERKEN,
          adayYesilPuan: { gt: 0 },
          erkenGirisOnaylandiMi: false,
          ...(kararaBaglananIds.length > 0 ? { kayitId: { notIn: kararaBaglananIds } } : {}),
        },
      });
    }

    const kilitliOzetSayisi =
      rol === Rol.IK_HESAP_SORUMLUSU
        ? await prisma.aylikMaliOzet.count({ where: { kilitliMi: true } })
        : 0;

    res.json({
      success: true,
      sunucuTarihi: sunucu.tarihStr,
      bugunkuKayit,
      ozet: {
        kendiGorevSayisi,
        bekleyenKendiIzinSayisi,
        okunmamisBildirimSayisi,
        bekleyenYoneticiIzinSayisi,
        incelemeBekleyenGorevSayisi,
        bekleyenDuzeltmeSayisi,
        bekleyenErkenGirisSayisi,
        kilitliOzetSayisi,
      },
    });
  } catch (err) {
    next(err);
  }
}

// UC-09 / IK-02: Yetki sinirlarina gore devam raporu getirir.
export async function getAttendanceReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { rol, kullaniciId, yonetilenDepartmanId } = req.user!;
    const { baslangic, bitis, departmanId, calisanId } = req.query as Record<string, string | undefined>;

    const where: Record<string, unknown> = {};
    const calisanFilter: Record<string, unknown> = {};

    if (baslangic || bitis) {
      const tarihFilter: Record<string, Date> = {};
      if (baslangic && /^\d{4}-\d{2}-\d{2}$/.test(baslangic)) {
        const [y, m, d] = baslangic.split("-").map(Number);
        tarihFilter.gte = new Date(Date.UTC(y, m - 1, d));
      }
      if (bitis && /^\d{4}-\d{2}-\d{2}$/.test(bitis)) {
        const [y, m, d] = bitis.split("-").map(Number);
        tarihFilter.lte = new Date(Date.UTC(y, m - 1, d));
      }
      where.tarih = tarihFilter;
    }

    // IK-02: Calisan yalnizca kendi kayitlarina, Departman Yoneticisi sadece kendi ekibine erisir.
    if (rol === Rol.CALISAN) {
      where.calisanId = kullaniciId;
    } else if (rol === Rol.DEPARTMAN_YONETICISI) {
      calisanFilter.departmanId = yonetilenDepartmanId ?? -1;
      if (calisanId && Number(calisanId) > 0) {
        where.calisanId = Number(calisanId);
      }
      where.calisan = calisanFilter;
    } else {
      if (calisanId && Number(calisanId) > 0) {
        where.calisanId = Number(calisanId);
      }
      if (departmanId && Number(departmanId) > 0) {
        calisanFilter.departmanId = Number(departmanId);
        where.calisan = calisanFilter;
      }
    }

    const kayitlar = await prisma.devamKaydi.findMany({
      where,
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
      },
      orderBy: [{ tarih: "desc" }, { calisanId: "asc" }],
    });

    res.json({
      success: true,
      kayitlar,
      emptyMessage: kayitlar.length === 0 ? "Kayit bulunamadi." : null,
    });
  } catch (err) {
    next(err);
  }
}

// UC-09 / IK-02 / IK-14: Kayitli aylik mali ozetler ve canli onizleme.
export async function getFinancialSummaries(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { rol, kullaniciId, yonetilenDepartmanId } = req.user!;
    const { calisanId: qCalisanId, yil: qYil, ay: qAy } = req.query as Record<string, string | undefined>;

    const where =
      rol === Rol.CALISAN
        ? { calisanId: kullaniciId }
        : rol === Rol.DEPARTMAN_YONETICISI
          ? { calisan: { departmanId: yonetilenDepartmanId ?? -1 } }
          : {};

    const ozetler = await prisma.aylikMaliOzet.findMany({
      where,
      include: {
        calisan: {
          select: {
            kullaniciId: true,
            ad: true,
            soyad: true,
            temelUcret: true,
            departman: { select: { departmanAdi: true } },
          },
        },
      },
      orderBy: [{ yil: "desc" }, { ay: "desc" }, { calisanId: "asc" }],
    });

    let onizleme = null;
    if (qCalisanId && qYil && qAy) {
      const targetId = rol === Rol.CALISAN ? kullaniciId : Number(qCalisanId);
      const yil = Number(qYil);
      const ay = Number(qAy);

      const hedefCalisan = await prisma.kullanici.findUnique({ where: { kullaniciId: targetId } });
      if (hedefCalisan) {
        // IK-02: Departman yoneticisi baska departmandaki calisanin mali ozetini goremez.
        if (
          rol === Rol.DEPARTMAN_YONETICISI &&
          hedefCalisan.departmanId !== (yonetilenDepartmanId ?? -1)
        ) {
          throw new KuralIhlaliHatasi(
            "IK-02",
            "Baska bir departmandaki calisanin mali ozetini goruntuleme yetkiniz yok.",
            403
          );
        }

        const kilitliMevcut = await prisma.aylikMaliOzet.findUnique({
          where: { calisanId_yil_ay: { calisanId: targetId, yil, ay } },
        });

        if (kilitliMevcut) {
          onizleme = { ...kilitliMevcut, kilitDurumuMesaji: "Kilitli donem - gecmis ay verisi korunmaktadir." };
        } else {
          const ayarlar = await getAyarlar();
          const kayitlar = await prisma.devamKaydi.findMany({ where: { calisanId: targetId } });
          const izinler = await prisma.izinTalebi.findMany({ where: { calisanId: targetId } });

          const hesap = AylikMaliOzetServisi.maliOzetHesapla({
            calisanId: targetId,
            yil,
            ay,
            temelUcret: hedefCalisan.temelUcret,
            kayitlar: kayitlar.map((k) => ({
              kayitId: k.kayitId,
              calisanId: k.calisanId,
              tarih: k.tarih,
              durum: k.durum as DevamDurumu,
              kesinlesenYesilPuan: k.kesinlesenYesilPuan,
              kirmiziPuan: k.kirmiziPuan,
            })),
            izinler: izinler.map((i) => ({
              calisanId: i.calisanId,
              baslangicTarihi: i.baslangicTarihi,
              bitisTarihi: i.bitisTarihi,
              durum: i.durum as IzinDurumu,
            })),
            ayarlar,
          });

          onizleme = { ...hesap, kilitliMi: false, kilitDurumuMesaji: "Onizleme - henuz kilitlenmedi." };
        }
      }
    }

    res.json({ success: true, ozetler, onizleme });
  } catch (err) {
    next(err);
  }
}

// UC-09 / IK-14: IK ve Hesap Sorumlusu tarafindan aylik mali ozet olusturur ve donemi kilitler.
export async function createAndLockFinancialSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { calisanId, yil, ay } = financialSummarySchema.parse(req.body);

    const mevcutOzet = await prisma.aylikMaliOzet.findUnique({
      where: { calisanId_yil_ay: { calisanId, yil, ay } },
    });

    // IK-14: Kilitli mali ozet uzerinde yeniden hesaplama veya degisiklik yapilamaz.
    if (mevcutOzet) {
      AylikMaliOzetServisi.kilitKontrolu(mevcutOzet.kilitliMi);
    }

    const calisan = await prisma.kullanici.findUnique({ where: { kullaniciId: calisanId } });
    if (!calisan) {
      throw new KuralIhlaliHatasi("VERITABANI", "Calisan bulunamadi.", 404);
    }

    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);
    const kayitlar = await prisma.devamKaydi.findMany({ where: { calisanId } });
    const izinler = await prisma.izinTalebi.findMany({ where: { calisanId } });

    const hesap = AylikMaliOzetServisi.maliOzetHesapla({
      calisanId,
      yil,
      ay,
      temelUcret: calisan.temelUcret,
      kayitlar: kayitlar.map((k) => ({
        kayitId: k.kayitId,
        calisanId: k.calisanId,
        tarih: k.tarih,
        durum: k.durum as DevamDurumu,
        kesinlesenYesilPuan: k.kesinlesenYesilPuan,
        kirmiziPuan: k.kirmiziPuan,
      })),
      izinler: izinler.map((i) => ({
        calisanId: i.calisanId,
        baslangicTarihi: i.baslangicTarihi,
        bitisTarihi: i.bitisTarihi,
        durum: i.durum as IzinDurumu,
      })),
      ayarlar,
    });

    const kilitliOzet = await prisma.aylikMaliOzet.create({
      data: {
        ...hesap,
        kilitliMi: true,
        olusturmaZamani: sunucu.instant,
      },
      include: {
        calisan: { select: { kullaniciId: true, ad: true, soyad: true } },
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "MALI_OZET_KILITLEME",
        hedefKayitId: kilitliOzet.ozetId,
        eskiDeger: "Kilitli=false",
        yeniDeger: `Yesil=${kilitliOzet.toplamYesilPuan}, Kirmizi=${kilitliOzet.toplamKirmiziPuan}, Net=${kilitliOzet.netMaliFark} TL, Kilitli=true`,
        gerekce: `${calisan.ad} ${calisan.soyad} icin ${yil}-${String(ay).padStart(2, "0")} donem ozeti kilitlendi.`,
        islemZamani: sunucu.instant,
      },
    });

    res.status(201).json({
      success: true,
      message: `${yil}-${String(ay).padStart(2, "0")} donemi aylik mali ozeti olusturuldu ve kilitlendi.`,
      ozet: kilitliOzet,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAllCorrectionRequests(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const talepler = await prisma.devamDuzeltmeTalebi.findMany({
      include: {
        calisan: { select: { kullaniciId: true, ad: true, soyad: true, kullaniciAdi: true } },
        devamKaydi: true,
        kararVerenAdmin: { select: { kullaniciId: true, ad: true, soyad: true } },
      },
      orderBy: { olusturmaZamani: "desc" },
    });

    res.json({ success: true, talepler });
  } catch (err) {
    next(err);
  }
}

// UC-10 / IK-07: Sistem Yoneticisi devam duzeltme talebini karara baglar ve denetim izi loglar.
export async function evaluateCorrectionRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const talepId = Number(req.params.id);
    if (!Number.isInteger(talepId) || talepId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz talep kimligi.", 400);
    }

    const { onay, kararGerekcesi, duzeltilmisGiris, duzeltilmisCikis } = evaluateCorrectionSchema.parse(req.body);
    const ayarlar = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir(ayarlar.zamanDilimi);

    const talep = await prisma.devamDuzeltmeTalebi.findUnique({
      where: { talepId },
      include: { devamKaydi: true },
    });

    if (!talep) {
      throw new KuralIhlaliHatasi("VERITABANI", "Duzeltme talebi bulunamadi.", 404);
    }

    const talepTarihiStr = talep.tarih.toISOString().slice(0, 10);
    const parsedGiris = parseIstanbulDateTimeInput(talepTarihiStr, duzeltilmisGiris);
    const parsedCikis = parseIstanbulDateTimeInput(talepTarihiStr, duzeltilmisCikis);

    const mevcutKayit =
      talep.devamKaydi ??
      (await prisma.devamKaydi.findUnique({
        where: { calisanId_tarih: { calisanId: talep.calisanId, tarih: talep.tarih } },
      }));

    if (onay) {
      await assertPeriodNotLocked(talep.calisanId, talep.tarih);
      if (await hasApprovedLeave(talep.calisanId, talep.tarih)) {
        throw new KuralIhlaliHatasi("IK-10", "Onaylı izin günlerine ait devam düzeltme talepleri onaylanamaz.", 400);
      }
    }

    // IK-07: Talep durumu, zorunlu gerekce ve ayni gun saat tutarliligi domain katmaninda kontrol edilir.
    const { yeniGiris, yeniCikis } = DuzeltmeTalebiServisi.kararKurallariniDogrula({
      talepDurumu: talep.durum as TalepDurumu,
      duzeltmeTuru: talep.duzeltmeTuru as DuzeltmeTuru,
      talepTarihiStr,
      onay,
      kararGerekcesi,
      mevcutGiris: mevcutKayit?.girisZamani ?? null,
      mevcutCikis: mevcutKayit?.cikisZamani ?? null,
      duzeltilmisGiris: parsedGiris,
      duzeltilmisCikis: parsedCikis,
      zamanDilimi: ayarlar.zamanDilimi,
    });

    const eskiDeger = mevcutKayit
      ? `Giris=${mevcutKayit.girisZamani?.toISOString() ?? "null"}, Cikis=${mevcutKayit.cikisZamani?.toISOString() ?? "null"}, Durum=${mevcutKayit.durum}`
      : "Devam kaydi yok";

    let guncelKayitId = mevcutKayit?.kayitId ?? talep.devamKaydiId ?? null;
    let yeniDeger = eskiDeger;

    if (onay && yeniGiris) {
      const parca = DevamKaydiServisi.zamanDilimindeTarihVeDakika(yeniGiris, ayarlar.zamanDilimi);
      const girisDegisti =
        !mevcutKayit?.girisZamani || mevcutKayit.girisZamani.getTime() !== yeniGiris.getTime();
      const puanlama = girisDegisti
        ? DevamKaydiServisi.durumuVePuanlariHesapla(parca.dakikaCinsindenSaat, ayarlar, false)
        : {
            durum: mevcutKayit!.durum as DevamDurumu,
            adayYesilPuan: mevcutKayit!.adayYesilPuan,
            kesinlesenYesilPuan: mevcutKayit!.kesinlesenYesilPuan,
            kirmiziPuan: mevcutKayit!.kirmiziPuan,
          };

      if (mevcutKayit) {
        const guncelKayit = await prisma.devamKaydi.update({
          where: { kayitId: mevcutKayit.kayitId },
          data: {
            girisZamani: yeniGiris,
            cikisZamani: yeniCikis,
            durum: puanlama.durum,
            adayYesilPuan: puanlama.adayYesilPuan,
            kesinlesenYesilPuan: puanlama.kesinlesenYesilPuan,
            kirmiziPuan: puanlama.kirmiziPuan,
            erkenGirisOnaylandiMi: girisDegisti ? false : mevcutKayit.erkenGirisOnaylandiMi,
          },
        });
        guncelKayitId = guncelKayit.kayitId;
        yeniDeger = `Giris=${guncelKayit.girisZamani?.toISOString() ?? "null"}, Cikis=${guncelKayit.cikisZamani?.toISOString() ?? "null"}, Durum=${guncelKayit.durum}`;
      } else {
        const olusanKayit = await prisma.devamKaydi.create({
          data: {
            calisanId: talep.calisanId,
            tarih: talep.tarih,
            girisZamani: yeniGiris,
            cikisZamani: yeniCikis,
            durum: puanlama.durum,
            adayYesilPuan: puanlama.adayYesilPuan,
            kesinlesenYesilPuan: puanlama.kesinlesenYesilPuan,
            kirmiziPuan: puanlama.kirmiziPuan,
            erkenGirisOnaylandiMi: false,
          },
        });
        guncelKayitId = olusanKayit.kayitId;
        yeniDeger = `Giris=${olusanKayit.girisZamani?.toISOString() ?? "null"}, Cikis=${olusanKayit.cikisZamani?.toISOString() ?? "null"}, Durum=${olusanKayit.durum}`;
      }
    }

    const yeniDurum = onay ? TalepDurumu.ONAYLANDI : TalepDurumu.REDDEDILDI;
    const guncelTalep = await prisma.devamDuzeltmeTalebi.update({
      where: { talepId },
      data: {
        devamKaydiId: guncelKayitId,
        durum: yeniDurum,
        kararVerenAdminId: req.user!.kullaniciId,
        kararGerekcesi: kararGerekcesi.trim(),
        kararZamani: sunucu.instant,
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: `DEVAM_DUZELTME_${yeniDurum}`,
        hedefKayitId: guncelKayitId ?? talepId,
        eskiDeger,
        yeniDeger,
        gerekce: kararGerekcesi.trim(),
        islemZamani: sunucu.instant,
      },
    });

    await prisma.bildirim.create({
      data: {
        aliciKullaniciId: talep.calisanId,
        baslik: "Devam Duzeltme Sonucu",
        mesaj: `Devam duzeltme talebiniz (#${talepId}) ${yeniDurum}: ${kararGerekcesi.trim()}`,
        tur: BildirimTuru.DUZELTME_SONUCU,
        ilgiliKayitId: talepId,
        olusturmaZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: onay
        ? "Duzeltme talebi onaylandi, devam kaydi guncellendi ve denetim logu yazildi."
        : "Duzeltme talebi gerekcesiyle reddedildi ve loglandi.",
      talep: guncelTalep,
    });
  } catch (err) {
    next(err);
  }
}

export async function getEarlyCheckIns(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const kayitlar = await prisma.devamKaydi.findMany({
      where: { durum: DevamDurumu.ERKEN, adayYesilPuan: { gt: 0 } },
      include: {
        calisan: {
          select: {
            kullaniciId: true,
            ad: true,
            soyad: true,
            departman: { select: { departmanAdi: true } },
          },
        },
      },
      orderBy: { tarih: "desc" },
    });

    const erkenLoglar = await prisma.islemGecmisiLog.findMany({
      where: { islemTuru: "ERKEN_GIRIS_KARARI" },
      orderBy: { islemZamani: "desc" },
    });
    const sonKararByKayitId = new Map<number, string>();
    for (const log of erkenLoglar) {
      if (!sonKararByKayitId.has(log.hedefKayitId)) {
        sonKararByKayitId.set(log.hedefKayitId, log.yeniDeger);
      }
    }

    const zenginKayitlar = kayitlar.map((k) => {
      let onayDurumu: "BEKLIYOR" | "ONAYLANDI" | "REDDEDILDI" = "BEKLIYOR";
      if (k.erkenGirisOnaylandiMi || k.kesinlesenYesilPuan > 0) {
        onayDurumu = "ONAYLANDI";
      } else if (sonKararByKayitId.has(k.kayitId)) {
        const logVal = sonKararByKayitId.get(k.kayitId) ?? "";
        onayDurumu = logVal.includes("Kesinlesen yesil=0") ? "REDDEDILDI" : "ONAYLANDI";
      }
      return {
        ...k,
        onayDurumu,
      };
    });

    res.json({ success: true, kayitlar: zenginKayitlar });
  } catch (err) {
    next(err);
  }
}

// IK-13: Aday yesil puan yalnizca yonetici onayiyla kesinlesir.
export async function approveEarlyCheckIn(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const kayitId = Number(req.params.id);
    if (!Number.isInteger(kayitId) || kayitId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz devam kaydi kimligi.", 400);
    }

    const { onay, gerekce } = earlyApprovalSchema.parse(req.body);

    const kayit = await prisma.devamKaydi.findUnique({ where: { kayitId } });
    if (!kayit) {
      throw new KuralIhlaliHatasi("VERITABANI", "Devam kaydi bulunamadi.", 404);
    }

    // IK-14: Kilitlenmis mali ozet donemindeki devam kaydi degistirilemez.
    await assertPeriodNotLocked(kayit.calisanId, kayit.tarih);

    if (kayit.durum !== DevamDurumu.ERKEN || kayit.adayYesilPuan <= 0) {
      throw new KuralIhlaliHatasi("IK-13", "Bu kayit erken giris aday puani icermiyor.", 400);
    }

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const eskiPuan = kayit.kesinlesenYesilPuan;
    const yeniPuan = onay ? kayit.adayYesilPuan : 0;

    const guncelKayit = await prisma.devamKaydi.update({
      where: { kayitId },
      data: {
        erkenGirisOnaylandiMi: onay,
        kesinlesenYesilPuan: yeniPuan,
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "ERKEN_GIRIS_KARARI",
        hedefKayitId: kayitId,
        eskiDeger: `Kesinlesen yesil=${eskiPuan}`,
        yeniDeger: `Kesinlesen yesil=${yeniPuan}`,
        gerekce: gerekce && gerekce.length > 0 ? gerekce : onay ? "Erken giris onaylandi" : "Erken giris onaylanmadi",
        islemZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: onay ? "Erken giris yesil puani kesinlestirildi." : "Erken giris aday puani reddedildi.",
      kayit: {
        ...guncelKayit,
        onayDurumu: onay ? "ONAYLANDI" : "REDDEDILDI",
      },
    });
  } catch (err) {
    next(err);
  }
}

// IK-06: Calisma gununde giris ve onayli izni olmayan aktif calisanlari DEVAMSIZ isaretler.
export async function markAbsentForDate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { tarih } = markAbsentSchema.parse(req.body);
    const [y, m, d] = tarih.split("-").map(Number);
    const tarihUtcDate = new Date(Date.UTC(y, m - 1, d));
    if (tarihUtcDate.getUTCFullYear() !== y || tarihUtcDate.getUTCMonth() !== m - 1 || tarihUtcDate.getUTCDate() !== d) {
      throw new KuralIhlaliHatasi("IK-06", `Gecersiz takvim tarihi: ${tarih}.`, 400);
    }
    const ayarlar = await getAyarlar();

    if (!DevamKaydiServisi.calismaGunuMu(tarihUtcDate, ayarlar)) {
      throw new KuralIhlaliHatasi("IK-06", `${tarih} calisma gunu olmadigi icin devamsiz kaydi acilamaz.`, 400);
    }

    const kilitliOzetler = await prisma.aylikMaliOzet.findMany({
      where: { yil: y, ay: m, kilitliMi: true },
      select: { calisanId: true },
    });
    const kilitliCalisanIds = new Set(kilitliOzetler.map((o) => o.calisanId));

    const aktifCalisanlar = await prisma.kullanici.findMany({ where: { aktifMi: true } });
    let isaretlenenSayisi = 0;

    for (const calisan of aktifCalisanlar) {
      // IK-14: Donem mali ozeti kilitlenmis calisan icin geriye donuk devamsizlik acilmaz.
      if (kilitliCalisanIds.has(calisan.kullaniciId)) {
        continue;
      }

      const mevcutKayit = await prisma.devamKaydi.findUnique({
        where: { calisanId_tarih: { calisanId: calisan.kullaniciId, tarih: tarihUtcDate } },
      });

      const onayliIzin = await prisma.izinTalebi.findFirst({
        where: {
          calisanId: calisan.kullaniciId,
          durum: IzinDurumu.ONAYLANDI,
          baslangicTarihi: { lte: tarihUtcDate },
          bitisTarihi: { gte: tarihUtcDate },
        },
      });

      if (!mevcutKayit && !onayliIzin) {
        await prisma.devamKaydi.create({
          data: {
            calisanId: calisan.kullaniciId,
            tarih: tarihUtcDate,
            durum: DevamDurumu.DEVAMSIZ,
            adayYesilPuan: 0,
            kesinlesenYesilPuan: 0,
            kirmiziPuan: 0,
            erkenGirisOnaylandiMi: false,
          },
        });
        isaretlenenSayisi++;
      }
    }

    res.json({
      success: true,
      message: `${tarih} icin giris/izni bulunmayan ${isaretlenenSayisi} calisan DEVAMSIZ olarak isaretlendi.`,
      isaretlenenSayisi,
    });
  } catch (err) {
    next(err);
  }
}

export async function getUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // İK-02: Departman Yöneticisi yalnızca kendi departmanındaki kullanıcıları görüntüleyebilir.
    const { rol, yonetilenDepartmanId } = req.user!;
    const where =
      rol === Rol.DEPARTMAN_YONETICISI ? { departmanId: yonetilenDepartmanId ?? -1 } : {};

    const users = await prisma.kullanici.findMany({
      where,
      select: {
        kullaniciId: true,
        kullaniciAdi: true,
        ad: true,
        soyad: true,
        eposta: true,
        telefon: true,
        rol: true,
        aktifMi: true,
        departmanId: true,
        yonetilenDepartmanId: true,
        unvan: true,
        temelUcret: true,
        olusturmaTarihi: true,
        sonGirisTarihi: true,
        departman: { select: { departmanId: true, departmanAdi: true } },
      },
      orderBy: { kullaniciId: "asc" },
    });

    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = createUserSchema.parse(req.body);
    const sifreHash = await bcrypt.hash(parsed.sifre, 10);
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");

    const yeniKullanici = await prisma.kullanici.create({
      data: {
        kullaniciAdi: parsed.kullaniciAdi,
        sifreHash,
        ad: parsed.ad,
        soyad: parsed.soyad,
        eposta: parsed.eposta,
        telefon: parsed.telefon ?? null,
        rol: parsed.rol,
        aktifMi: true,
        departmanId: parsed.departmanId ?? null,
        yonetilenDepartmanId: parsed.rol === Rol.DEPARTMAN_YONETICISI ? parsed.departmanId ?? null : null,
        unvan: parsed.unvan ?? null,
        temelUcret: parsed.temelUcret,
        olusturmaTarihi: sunucu.instant,
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "KULLANICI_OLUSTURMA",
        hedefKayitId: yeniKullanici.kullaniciId,
        eskiDeger: "-",
        yeniDeger: `${yeniKullanici.kullaniciAdi} (${yeniKullanici.rol})`,
        gerekce: "Sistem yoneticisi tarafindan yeni kullanici hesabi acildi.",
        islemZamani: sunucu.instant,
      },
    });

    const { sifreHash: _gizli, ...guvenli } = yeniKullanici;
    res.status(201).json({
      success: true,
      message: "Yeni kullanici hesabi basariyla olusturuldu.",
      user: guvenli,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const kullaniciId = Number(req.params.id);
    if (!Number.isInteger(kullaniciId) || kullaniciId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz kullanici kimligi.", 400);
    }

    const { aktifMi } = z.object({ aktifMi: z.boolean() }).parse(req.body);

    const mevcut = await prisma.kullanici.findUnique({ where: { kullaniciId } });
    if (!mevcut) {
      throw new KuralIhlaliHatasi("VERITABANI", "Kullanici bulunamadi.", 404);
    }

    // İK-01: Sistem Yöneticisi kendi hesabını pasife alamaz; hesap aktiflik değişimi denetim izine işlenir.
    if (kullaniciId === req.user!.kullaniciId && !aktifMi) {
      throw new KuralIhlaliHatasi("IK-01", "Sistem yoneticisi kendi hesabini pasife alamaz.", 400);
    }

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const guncel = await prisma.kullanici.update({
      where: { kullaniciId },
      data: { aktifMi },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "HESAP_DURUM_GUNCELLEME",
        hedefKayitId: kullaniciId,
        eskiDeger: `aktifMi=${mevcut.aktifMi}`,
        yeniDeger: `aktifMi=${aktifMi}`,
        gerekce: aktifMi ? "Hesap tekrar aktif edildi." : "Hesap pasife alindi.",
        islemZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: `${guncel.ad} ${guncel.soyad} hesabi ${aktifMi ? "AKTIF" : "PASIF"} yapildi.`,
      user: { kullaniciId: guncel.kullaniciId, aktifMi: guncel.aktifMi },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // İK-02: Kullanıcı rol değişiklikleri yalnızca Sistem Yöneticisi tarafından yapılır ve denetim izine işlenir.
    const kullaniciId = Number(req.params.id);
    if (!Number.isInteger(kullaniciId) || kullaniciId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Gecersiz kullanici kimligi.", 400);
    }

    const { rol } = z.object({ rol: z.nativeEnum(Rol) }).parse(req.body);

    const mevcut = await prisma.kullanici.findUnique({ where: { kullaniciId } });
    if (!mevcut) {
      throw new KuralIhlaliHatasi("VERITABANI", "Kullanici bulunamadi.", 404);
    }

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const guncel = await prisma.kullanici.update({
      where: { kullaniciId },
      data: {
        rol,
        yonetilenDepartmanId: rol === Rol.DEPARTMAN_YONETICISI ? mevcut.departmanId : null,
      },
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "ROL_ATAMA",
        hedefKayitId: kullaniciId,
        eskiDeger: mevcut.rol,
        yeniDeger: rol,
        gerekce: "Sistem yoneticisi tarafindan rol guncellendi.",
        islemZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: `${guncel.ad} ${guncel.soyad} rolu ${rol} olarak guncellendi.`,
    });
  } catch (err) {
    next(err);
  }
}

// UC-01 / IK-01 / IK-02: Sistem Yoneticisi kullanici sifresini sifirlar ve denetim izi kaydi olusturur.
export async function resetUserPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const kullaniciId = Number(req.params.id);
    if (!Number.isInteger(kullaniciId) || kullaniciId <= 0) {
      throw new KuralIhlaliHatasi("DOGRULAMA", "Geçersiz kullanıcı kimliği.", 400);
    }

    const { yeniSifre } = resetUserPasswordSchema.parse(req.body);
    Kullanici.yeniSifreGecerliMi(yeniSifre);

    const hedefKullanici = await prisma.kullanici.findUnique({ where: { kullaniciId } });
    if (!hedefKullanici) {
      throw new KuralIhlaliHatasi("VERITABANI", "Kullanıcı bulunamadı.", 404);
    }

    const yeniHash = await bcrypt.hash(yeniSifre, 10);
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");

    await prisma.$transaction([
      prisma.kullanici.update({
        where: { kullaniciId },
        data: { sifreHash: yeniHash },
      }),
      prisma.islemGecmisiLog.create({
        data: {
          islemYapanKullaniciId: req.user!.kullaniciId,
          islemTuru: "SIFRE_SIFIRLAMA",
          hedefKayitId: kullaniciId,
          eskiDeger: "********",
          yeniDeger: "Şifre sıfırlandı",
          gerekce: `Sistem yöneticisi kullanıcı şifresini sıfırladı: @${hedefKullanici.kullaniciAdi}`,
          islemZamani: sunucu.instant,
        },
      }),
      prisma.bildirim.create({
        data: {
          aliciKullaniciId: kullaniciId,
          baslik: "Geçici Şifre Tanımlandı",
          mesaj:
            "Şifreniz sistem yöneticisi tarafından varsayılan/geçici bir şifre ile değiştirildi. Güvenliğiniz için lütfen kendi özel şifrenizi belirleyip güncelleyin.",
          tur: BildirimTuru.DUZELTME_SONUCU,
          ilgiliKayitId: kullaniciId,
          olusturmaZamani: sunucu.instant,
        },
      }),
    ]);

    res.status(200).json({
      success: true,
      message: "Kullanıcı şifresi başarıyla sıfırlandı.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getDepartments(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const departmanlar = await prisma.departman.findMany({
      include: { _count: { select: { calisanlar: true, gorevler: true } } },
      orderBy: { departmanId: "asc" },
    });
    res.json({ success: true, departmanlar });
  } catch (err) {
    next(err);
  }
}

export async function createDepartment(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { departmanAdi, yoneticiId } = z
      .object({
        departmanAdi: z.string().trim().min(2, "Departman adi bos olamaz."),
        yoneticiId: z.coerce.number().int().positive().nullable().optional(),
      })
      .parse(req.body);

    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");
    const departman = await prisma.departman.create({
      data: {
        departmanAdi,
        yoneticiId: yoneticiId ?? null,
        aktifMi: true,
        olusturmaTarihi: sunucu.tarihUtcDate,
      },
    });

    res.status(201).json({
      success: true,
      message: "Yeni departman olusturuldu.",
      departman,
    });
  } catch (err) {
    next(err);
  }
}

export async function getSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ayarlar = await getAyarlar();
    res.json({ success: true, ayarlar });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // İK-03 & İK-14: Ofis konumu, çalışma saatleri ve puanlama parametreleri güncellenir; kilitli geçmiş mali özetler etkilenmez.
    const parsed = settingsSchema.parse(req.body);
    const mevcut = await getAyarlar();
    const sunucu = DevamKaydiServisi.sunucuZamaniGetir("Europe/Istanbul");

    const guncel = await prisma.sistemAyarlari.update({
      where: { ayarId: mevcut.ayarId },
      data: parsed,
    });

    await prisma.islemGecmisiLog.create({
      data: {
        islemYapanKullaniciId: req.user!.kullaniciId,
        islemTuru: "SISTEM_AYARLARI_GUNCELLEME",
        hedefKayitId: guncel.ayarId,
        eskiDeger: `Yaricap=${mevcut.kabulYaricapiMetre}m, Mesai=${mevcut.mesaiBaslangic}, Prim=${mevcut.yesilPuanPrimTutari}`,
        yeniDeger: `Yaricap=${guncel.kabulYaricapiMetre}m, Mesai=${guncel.mesaiBaslangic}, Prim=${guncel.yesilPuanPrimTutari}`,
        gerekce: "Sistem yoneticisi tarafindan sirket parametreleri guncellendi.",
        islemZamani: sunucu.instant,
      },
    });

    res.json({
      success: true,
      message: "Sistem ayarlari guncellendi. Kilitlenmis gecmis mali ozetler bu degisiklikten etkilenmez (IK-14).",
      ayarlar: guncel,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAuditLogs(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const loglar = await prisma.islemGecmisiLog.findMany({
      include: {
        islemYapan: { select: { kullaniciId: true, ad: true, soyad: true, rol: true } },
      },
      orderBy: { islemZamani: "desc" },
      take: 100,
    });

    res.json({ success: true, loglar });
  } catch (err) {
    next(err);
  }
}
