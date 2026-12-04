import { prisma } from "../config/prisma";
import { IzinDurumu } from "../domain/enums";

export async function hasApprovedLeave(calisanId: number, tarih: Date): Promise<boolean> {
  const izin = await prisma.izinTalebi.findFirst({
    where: {
      calisanId,
      durum: IzinDurumu.ONAYLANDI,
      baslangicTarihi: { lte: tarih },
      bitisTarihi: { gte: tarih },
    },
    select: { izinId: true },
  });

  return izin !== null;
}
