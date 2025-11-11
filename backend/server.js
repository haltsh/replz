import 'dotenv/config';
import express from "express";
import cors from "cors";
import inventoryRoutes from "./routes/inventory.js";
import itemRoutes from "./routes/items.js";
import receiptsRoutes from "./routes/receipts.js";
import recipeRoutes from "./routes/recipe.js";

const app = express();

app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true
}));

app.use(express.json());
app.use("/uploads", express.static("uploads"));

app.get("/", (req, res) => {
  res.send("✅ Backend server is running!");
});

// 라우터 등록
app.use("/api/inventories", inventoryRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/receipts", receiptsRoutes);
app.use("/api", recipeRoutes);

// 🆕 전역 에러 핸들러
app.use((err, req, res, next) => {
  console.error('전역 에러:', err);
  res.status(500).json({ 
    error: '서버 에러가 발생했습니다',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});