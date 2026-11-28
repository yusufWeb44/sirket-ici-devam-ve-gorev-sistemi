// Ahmad Alamin - 230404933 (Express Sunucu Baslangic Noktasi)
import { app } from "./app";

export { app };

const PORT = Number(process.env.PORT) || 5000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Sirket Devam ve Gorev Yonetimi API http://localhost:${PORT}/api adresinde hazir.`);
  });
}
