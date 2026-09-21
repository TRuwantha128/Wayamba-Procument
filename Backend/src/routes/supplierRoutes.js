import { Router } from "express";
import { supplierController } from "../controllers/supplierController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.post("/register", supplierController.registerSupplier);
router.get("/", supplierController.listSuppliers);
router.get("/:supplierId", supplierController.getSupplier);
router.patch("/:supplierId", supplierController.updateSupplier);
router.delete("/:supplierId/deactivate", supplierController.deactivateSupplier);
router.patch("/:supplierId/reactivate", supplierController.reactivateSupplier);

export default router;