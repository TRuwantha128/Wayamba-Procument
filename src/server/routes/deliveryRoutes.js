import { Router } from "../http/router.js";
import { deliveryController } from "../controllers/deliveryController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.get("/mine", deliveryController.getMyDeliveries);
router.get("/mine/count", deliveryController.countMyOpenDeliveries);
router.post("/lines/:token/receipts", deliveryController.recordReceipt);
router.get("/notes/:noteId/download", deliveryController.downloadDeliveryNoteById);

export default router;
