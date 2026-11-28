// Ahmad Alamin - 230404933 (Express Uygulama Yapilandirmasi ve Rotalari)
import "dotenv/config";
import cors from "cors";
import express from "express";
import { errorHandler } from "./middlewares/errorHandler";
import apiRoutes from "./routes";

export const app = express();
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:3000";

app.use(
  cors({
    origin: CORS_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json());

app.use("/api", apiRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    rule: "ROTA",
    message: "Istenen API adresi bulunamadi.",
  });
});

app.use(errorHandler);
