import express from "express";
import cors from "cors";
import router from "./routes/index.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import supplierRoutes from "./routes/supplierRoutes.js";
import mppRoutes from "./routes/mppRoutes.js";

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api", router);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/mpp", mppRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;