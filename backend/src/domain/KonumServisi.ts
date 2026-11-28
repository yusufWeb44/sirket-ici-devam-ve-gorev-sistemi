// Ahmad Alamin - 230404933 (KonumBilgisi, KonumServisi ve IK-03 Haversine / Belirsizlik Dogrulamasi)
import { KuralIhlaliHatasi } from "./enums";

export class KonumBilgisi {
  public readonly enlem: number;
  public readonly boylam: number;
  public readonly dogrulukPayi: number;
  public readonly olcumZamani: Date;

  constructor(enlem: number, boylam: number, dogrulukPayi: number, olcumZamani: Date = new Date()) {
    this.enlem = enlem;
    this.boylam = boylam;
    this.dogrulukPayi = dogrulukPayi;
    this.olcumZamani = olcumZamani;
  }

  // IK-03: GPS koordinatlari ve dogruluk payi gecerlilik kontrolu.
  public gecerliKoordinatMi(): boolean {
    if (!Number.isFinite(this.enlem) || this.enlem < -90 || this.enlem > 90) return false;
    if (!Number.isFinite(this.boylam) || this.boylam < -180 || this.boylam > 180) return false;
    if (!Number.isFinite(this.dogrulukPayi) || this.dogrulukPayi < 0) return false;
    return this.olcumZamani instanceof Date && !Number.isNaN(this.olcumZamani.getTime());
  }
}

export interface KonumAyarParametreleri {
  sirketEnlem: number;
  sirketBoylam: number;
  kabulYaricapiMetre: number;
  maksimumBelirsizlikMetre: number;
}

export class KonumServisi {
  private static readonly DUNYA_YARICAPI_METRE = 6371000;

  // IK-03: Haversine formulu ile iki koordinat arasi kus ucusu mesafe (metre).
  public static mesafeHesapla(konum1: KonumBilgisi, konum2: KonumBilgisi): number {
    if (!konum1.gecerliKoordinatMi() || !konum2.gecerliKoordinatMi()) {
      throw new KuralIhlaliHatasi("IK-03", "Konum koordinatlari veya dogruluk payi gecersiz.", 400);
    }

    const dereceToRadyan = (deg: number) => (deg * Math.PI) / 180;
    const lat1 = dereceToRadyan(konum1.enlem);
    const lat2 = dereceToRadyan(konum2.enlem);
    const dLat = dereceToRadyan(konum2.enlem - konum1.enlem);
    const dLon = dereceToRadyan(konum2.boylam - konum1.boylam);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return this.DUNYA_YARICAPI_METRE * c;
  }

  // IK-03: Konum sirket yaricapi ve GPS dogruluk payi siniri icinde olmalidir.
  public static konumDogrula(
    anlikKonum: KonumBilgisi | null | undefined,
    ayarlar: KonumAyarParametreleri
  ): { mesafeMetre: number; toplamUzaklik: number } {
    if (!anlikKonum || !anlikKonum.gecerliKoordinatMi()) {
      throw new KuralIhlaliHatasi(
        "IK-03",
        "Konum alinamadi veya koordinat/dogruluk bilgisi gecersiz. Lutfen konum izni verin.",
        400
      );
    }

    // IK-03: Cihaz konum belirsizligi maksimum izin verilen siniri asmamalidir.
    if (ayarlar.maksimumBelirsizlikMetre > 0 && anlikKonum.dogrulukPayi > ayarlar.maksimumBelirsizlikMetre) {
      throw new KuralIhlaliHatasi(
        "IK-03",
        `Konum dogruluk payi cok yuksek (${anlikKonum.dogrulukPayi.toFixed(1)}m > maksimum ${ayarlar.maksimumBelirsizlikMetre}m). Islem reddedildi.`,
        400
      );
    }

    const sirketKonumu = new KonumBilgisi(ayarlar.sirketEnlem, ayarlar.sirketBoylam, 0, anlikKonum.olcumZamani);
    const mesafeMetre = this.mesafeHesapla(anlikKonum, sirketKonumu);
    const toplamUzaklik = mesafeMetre + anlikKonum.dogrulukPayi;

    // IK-03: Sirket merkezine uzaklik + belirsizlik payi kabul yaricapini asmamalidir.
    if (toplamUzaklik > ayarlar.kabulYaricapiMetre) {
      throw new KuralIhlaliHatasi(
        "IK-03",
        `Konum sirket sinirlari disinda! Merkeze uzaklik ${mesafeMetre.toFixed(1)}m + belirsizlik ${anlikKonum.dogrulukPayi.toFixed(1)}m = ${toplamUzaklik.toFixed(1)}m (Limit: ${ayarlar.kabulYaricapiMetre}m).`,
        400
      );
    }

    return { mesafeMetre, toplamUzaklik };
  }
}
