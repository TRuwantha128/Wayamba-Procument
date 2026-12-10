import { Router } from "../http/router.js";
import { authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { gatePassService as service } from "../services/gatePassService.js";

const router = Router();
router.use(authenticate);

const origin = (req) => req.get("origin") || `${req.protocol}://${req.get("host")}`;

router.get("/", asyncHandler(async (req, res) => {
  res.json(await service.list(req.user, req.query.status));
}));
router.get("/po/:poId", asyncHandler(async (req, res) => {
  res.json(await service.listForPo(req.user, Number(req.params.poId)));
}));
router.post("/", asyncHandler(async (req, res) => {
  res.status(201).json(await service.create(req.user, req.body, origin(req)));
}));
router.put("/:id", asyncHandler(async (req, res) => {
  res.json(await service.update(req.user, Number(req.params.id), req.body, origin(req)));
}));
router.post("/:id/confirm", asyncHandler(async (req, res) => {
  res.json(await service.confirm(req.user, Number(req.params.id), origin(req)));
}));
router.post("/:id/send-back", asyncHandler(async (req, res) => {
  res.json(await service.sendBack(req.user, Number(req.params.id), req.body?.reason));
}));
router.post("/:id/cancel", asyncHandler(async (req, res) => {
  res.json(await service.cancel(req.user, Number(req.params.id), req.body?.reason, origin(req)));
}));
router.get("/:id/qr.svg", asyncHandler(async (req, res) => {
  const pass = await service.staffPass(req.user, Number(req.params.id));
  res.type("image/svg+xml").send(await service.qrSvg(pass));
}));

export default router;
