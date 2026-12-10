import { Router } from "../http/router.js";
import { supplierController } from "../controllers/supplierController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);

router.post("/register", supplierController.registerSupplier);
router.get("/", supplierController.listSuppliers);
router.get("/categories", supplierController.listCategories);
router.post("/categories", supplierController.createCategory);
router.patch("/categories/:categoryId", supplierController.renameCategory);
router.delete("/categories/:categoryId", supplierController.deleteCategory);
router.get("/:supplierId", supplierController.getSupplier);
router.patch("/:supplierId", supplierController.updateSupplier);
router.delete("/:supplierId/deactivate", supplierController.deactivateSupplier);
router.patch("/:supplierId/reactivate", supplierController.reactivateSupplier);
router.delete("/:supplierId", supplierController.deleteSupplier);

export default router;