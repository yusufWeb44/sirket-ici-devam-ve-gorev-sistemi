// Youssef AYOUBI - 230404906 (Kok Uygulama Sablonu ve AuthProvider Sarmalayicisi)
import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";

export const metadata: Metadata = {
  title: "Şirket İçi Devam Takibi ve Görev Yönetimi Sistemi",
  description: "Tek şirket ve tek lokasyon için devam takibi, izin, görev ve aylık örnek mali özet sistemi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-screen antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
