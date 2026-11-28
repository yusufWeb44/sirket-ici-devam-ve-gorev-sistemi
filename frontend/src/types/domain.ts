// Youssef AYOUBI - 230404906 (Paylasilan TypeScript Domain Arayuzleri ve Enum Tipleri)

export enum Rol {
  CALISAN = "CALISAN",
  DEPARTMAN_YONETICISI = "DEPARTMAN_YONETICISI",
  IK_HESAP_SORUMLUSU = "IK_HESAP_SORUMLUSU",
  SISTEM_YONETICISI = "SISTEM_YONETICISI",
}

export enum DevamDurumu {
  ERKEN = "ERKEN",
  ZAMANINDA = "ZAMANINDA",
  GEC = "GEC",
  ASIRI_GEC = "ASIRI_GEC",
  DEVAMSIZ = "DEVAMSIZ",
}

export enum IzinTuru {
  YILLIK = "YILLIK",
  MAZERET = "MAZERET",
  SAGLIK = "SAGLIK",
  UCRETSIZ = "UCRETSIZ",
}

export enum IzinDurumu {
  BEKLIYOR = "BEKLIYOR",
  ONAYLANDI = "ONAYLANDI",
  REDDEDILDI = "REDDEDILDI",
  IPTAL_EDILDI = "IPTAL_EDILDI",
}

export enum GorevDurumu {
  YENI = "YENI",
  ATANDI = "ATANDI",
  DEVAM_EDIYOR = "DEVAM_EDIYOR",
  INCELEME_BEKLIYOR = "INCELEME_BEKLIYOR",
  DUZELTME_ISTENDI = "DUZELTME_ISTENDI",
  TAMAMLANDI = "TAMAMLANDI",
}

export enum Oncelik {
  DUSUK = "DUSUK",
  ORTA = "ORTA",
  YUKSEK = "YUKSEK",
  ACIL = "ACIL",
}

export enum DuzeltmeTuru {
  EKSIK_GIRIS = "EKSIK_GIRIS",
  EKSIK_CIKIS = "EKSIK_CIKIS",
  KONUM_HATASI = "KONUM_HATASI",
}

export enum TalepDurumu {
  BEKLIYOR = "BEKLIYOR",
  ONAYLANDI = "ONAYLANDI",
  REDDEDILDI = "REDDEDILDI",
}

export enum BildirimTuru {
  GOREV_ATAMA = "GOREV_ATAMA",
  GOREV_INCELEME = "GOREV_INCELEME",
  IZIN_KARARI = "IZIN_KARARI",
  DUZELTME_SONUCU = "DUZELTME_SONUCU",
}

export interface Departman {
  departmanId: number;
  departmanAdi: string;
  yoneticiId: number | null;
  aktifMi: boolean;
  olusturmaTarihi?: string;
  _count?: {
    calisanlar: number;
    gorevler: number;
  };
}

export interface Kullanici {
  kullaniciId: number;
  kullaniciAdi: string;
  ad: string;
  soyad: string;
  eposta: string;
  telefon?: string | null;
  rol: Rol;
  aktifMi: boolean;
  olusturmaTarihi?: string;
  sonGirisTarihi?: string | null;
  unvan?: string | null;
  temelUcret: number;
  departmanId?: number | null;
  yonetilenDepartmanId?: number | null;
  sorumlulukAlani?: string | null;
  yetkiSeviyesi?: string | null;
  departman?: { departmanId: number; departmanAdi: string } | null;
}

export interface SistemAyarlari {
  ayarId: number;
  sirketEnlem: number;
  sirketBoylam: number;
  kabulYaricapiMetre: number;
  maksimumBelirsizlikMetre: number;
  mesaiBaslangic: string;
  mesaiBitis: string;
  calismaGunleri: string[];
  yesilPuanEsikDakika: number;
  kirmiziPuanAltDakika: number;
  asiriGecEsikDakika: number;
  yesilPuanPrimTutari: number;
  kirmiziPuanKesintiTutari: number;
  zamanDilimi: string;
}

export interface DevamKaydi {
  kayitId: number;
  calisanId: number;
  tarih: string;
  girisZamani: string | null;
  cikisZamani: string | null;
  girisEnlem: number | null;
  girisBoylam: number | null;
  girisDogrulukPayi: number | null;
  cikisEnlem: number | null;
  cikisBoylam: number | null;
  cikisDogrulukPayi: number | null;
  durum: DevamDurumu;
  adayYesilPuan: number;
  kesinlesenYesilPuan: number;
  kirmiziPuan: number;
  erkenGirisOnaylandiMi: boolean;
  onayDurumu?: "BEKLIYOR" | "ONAYLANDI" | "REDDEDILDI";
  calisan?: {
    kullaniciId: number;
    ad: string;
    soyad: string;
    rol?: Rol;
    departman?: { departmanAdi: string } | null;
  };
}

export interface DevamDuzeltmeTalebi {
  talepId: number;
  calisanId: number;
  devamKaydiId: number | null;
  tarih: string;
  duzeltmeTuru: DuzeltmeTuru;
  gerekce: string;
  durum: TalepDurumu;
  kararVerenAdminId: number | null;
  kararGerekcesi: string | null;
  kararZamani: string | null;
  olusturmaZamani: string;
  calisan?: { kullaniciId: number; ad: string; soyad: string; kullaniciAdi: string };
  devamKaydi?: DevamKaydi | null;
}

export interface IzinTalebi {
  izinId: number;
  calisanId: number;
  baslangicTarihi: string;
  bitisTarihi: string;
  izinTuru: IzinTuru;
  aciklama: string | null;
  durum: IzinDurumu;
  onaylayanYoneticiId: number | null;
  retGerekcesi: string | null;
  olusturmaZamani: string;
  kararZamani: string | null;
  calisan?: {
    kullaniciId: number;
    ad: string;
    soyad: string;
    rol: Rol;
    departmanId: number | null;
    departman?: { departmanAdi: string } | null;
  };
  onaylayanYonetici?: { kullaniciId: number; ad: string; soyad: string } | null;
}

export interface GorevGecmisi {
  gecmisId: number;
  gorevId: number;
  oncekiDurum: GorevDurumu | null;
  yeniDurum: GorevDurumu;
  islemYapanId: number;
  islemZamani: string;
  yorum: string;
  islemYapan?: { kullaniciId: number; ad: string; soyad: string; rol?: Rol };
}

export interface Gorev {
  gorevId: number;
  baslik: string;
  aciklama: string;
  oncelik: Oncelik;
  sonTeslimTarihi: string;
  hedefDepartmanId: number;
  atananCalisanId: number | null;
  incelemeSorumlusuId: number;
  durum: GorevDurumu;
  retGerekcesi: string | null;
  olusturmaTarihi: string;
  tamamlanmaTarihi: string | null;
  hedefDepartman?: { departmanId: number; departmanAdi: string };
  atananCalisan?: { kullaniciId: number; ad: string; soyad: string; aktifMi: boolean; departmanId: number | null } | null;
  incelemeSorumlusu?: { kullaniciId: number; ad: string; soyad: string; rol: Rol };
  gecmis?: GorevGecmisi[];
}

export interface AylikMaliOzet {
  ozetId?: number;
  calisanId: number;
  yil: number;
  ay: number;
  toplamYesilPuan: number;
  toplamKirmiziPuan: number;
  toplamIzinliGun: number;
  toplamDevamsizGun: number;
  temelUcret: number;
  ornekPrimTutari: number;
  ornekKesintiTutari: number;
  netMaliFark: number;
  kilitliMi: boolean;
  olusturmaZamani?: string;
  kilitDurumuMesaji?: string;
  calisan?: {
    kullaniciId: number;
    ad: string;
    soyad: string;
    temelUcret?: number;
    departman?: { departmanAdi: string } | null;
  };
}

export interface Bildirim {
  bildirimId: number;
  aliciKullaniciId: number;
  baslik: string;
  mesaj: string;
  tur: BildirimTuru;
  ilgiliKayitId: number;
  okunduMu: boolean;
  olusturmaZamani: string;
}

export interface IslemGecmisiLog {
  logId: number;
  islemYapanKullaniciId: number;
  islemTuru: string;
  hedefKayitId: number;
  eskiDeger: string;
  yeniDeger: string;
  gerekce: string;
  islemZamani: string;
  islemYapan?: { kullaniciId: number; ad: string; soyad: string; rol: Rol };
}

export interface AlertState {
  type: "success" | "error";
  rule?: string;
  message: string;
}
