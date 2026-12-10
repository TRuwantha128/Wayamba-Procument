// The API application.
//
// This is the same wiring the Express server had — the body parser, CORS, the
// three mount points and the two error handlers, in the same order. Only the
// router comes from this project's own http/ folder now instead of Express;
// every route file, middleware, controller, service and repository below it is
// unchanged.

import { Router } from "./http/router.js";
import { cors } from "./http/cors.js";
import { jsonBody, urlencodedBody } from "./http/req.js";
import router from "./routes/index.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import supplierRoutes from "./routes/supplierRoutes.js";
import mppRoutes from "./routes/mppRoutes.js";

const app = Router();

app.use(cors());
app.use(urlencodedBody());
app.use(jsonBody());
app.use("/api", router);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/mpp", mppRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
