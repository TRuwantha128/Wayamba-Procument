import { useEffect, useState } from "react";
import SupplierDirectory from "./SupplierDirectory";
import useSupplierCategories from "../hooks/useSupplierCategories";
import {
  listSuppliers,
  registerSupplier,
  updateSupplier,
  deactivateSupplier,
  reactivateSupplier,
  deleteSupplier,
  createSupplierCategory,
  renameSupplierCategory,
  deleteSupplierCategory,
} from "../api/supplierEndpoints";
import { dialog } from "../utils/dialog";

// Supplier directory (add, edit, deactivate suppliers and their categories).
export default function SuppliersTab() {
  const [suppliers, setSuppliers] = useState([]);
  const supplierCategories = useSupplierCategories();
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [supplierSuccess, setSupplierSuccess] = useState("");
  const [filterCategory, setFilterCategory] = useState("");

  const loadSuppliers = async (category) => {
    setSupplierLoading(true);
    try {
      const res = await listSuppliers(category || "");
      const data = res.data.data || res.data;
      setSuppliers(Array.isArray(data) ? data : []);
    } catch {
      setSupplierError("Failed to load suppliers");
    } finally {
      setSupplierLoading(false);
    }
  };

  const showSupplierSuccess = (msg) => {
    setSupplierSuccess(msg);
    setTimeout(() => setSupplierSuccess(""), 3500);
  };

  const handleAddSupplier = async (form) => {
    setSupplierError("");
    try {
      await registerSupplier(form);
      showSupplierSuccess(`${form.name} registered as a supplier`);
      loadSuppliers(filterCategory);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to register supplier");
      return false;
    }
  };

  const handleUpdateSupplier = async (supplier, form) => {
    setSupplierError("");
    try {
      await updateSupplier(supplier.id, form);
      showSupplierSuccess("Supplier updated");
      loadSuppliers(filterCategory);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to update supplier");
      return false;
    }
  };

  const handleDeactivateSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will no longer appear when selecting suppliers for a job.`, { title: "Deactivate supplier?", tone: "danger", confirmText: "Deactivate" }))) return;
    setSupplierError("");
    try {
      await deactivateSupplier(supplier.id);
      showSupplierSuccess("Supplier deactivated");
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to deactivate supplier");
    }
  };

  const handleReactivateSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will appear again when selecting suppliers for a job.`, { title: "Reactivate supplier?", tone: "success", confirmText: "Reactivate" }))) return;
    setSupplierError("");
    try {
      await reactivateSupplier(supplier.id);
      showSupplierSuccess("Supplier reactivated");
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to reactivate supplier");
    }
  };

  const handleDeleteSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will be permanently removed from the supplier directory. This cannot be undone.`, { title: "Delete supplier?", tone: "danger", confirmText: "Delete" }))) return;
    setSupplierError("");
    try {
      await deleteSupplier(supplier.id);
      showSupplierSuccess("Supplier deleted");
      loadSuppliers(filterCategory);
      supplierCategories.reload();
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to delete supplier");
    }
  };

  const handleAddSupplierCategory = async (name) => {
    setSupplierError("");
    try {
      await createSupplierCategory(name);
      showSupplierSuccess(`Category "${name}" added`);
      supplierCategories.reload();
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to add category");
      return false;
    }
  };

  const handleRenameSupplierCategory = async (cat, name) => {
    setSupplierError("");
    try {
      const res = await renameSupplierCategory(cat.id, name);
      const moved = res.data?.suppliersUpdated || 0;
      showSupplierSuccess(`Category renamed to "${name}"${moved ? ` — ${moved} supplier${moved === 1 ? "" : "s"} updated` : ""}`);
      supplierCategories.reload();
      const nextFilter = filterCategory === cat.name ? name : filterCategory;
      if (nextFilter !== filterCategory) setFilterCategory(nextFilter);
      loadSuppliers(nextFilter);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to rename category");
      return false;
    }
  };

  const handleDeleteSupplierCategory = async (cat) => {
    if (!(await dialog.confirm(`"${cat.name}" will be removed from the category list.`, { title: "Delete category?", tone: "danger", confirmText: "Delete" }))) return false;
    setSupplierError("");
    try {
      await deleteSupplierCategory(cat.id);
      showSupplierSuccess(`Category "${cat.name}" deleted`);
      supplierCategories.reload();
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to delete category");
      return false;
    }
  };

  const handleFilterCategory = (cat) => {
    setFilterCategory(cat);
    loadSuppliers(cat);
  };

  useEffect(() => { loadSuppliers(); }, []);

  return (
    <SupplierDirectory
      suppliers={suppliers}
      categories={supplierCategories.names}
      categoryList={supplierCategories.categories}
      onAddCategory={handleAddSupplierCategory}
      onRenameCategory={handleRenameSupplierCategory}
      onDeleteCategory={handleDeleteSupplierCategory}
      loading={supplierLoading}
      error={supplierError}
      success={supplierSuccess}
      onDismissError={() => setSupplierError("")}
      onDismissSuccess={() => setSupplierSuccess("")}
      onCreate={handleAddSupplier}
      onUpdate={handleUpdateSupplier}
      onDeactivate={handleDeactivateSupplier}
      onReactivate={handleReactivateSupplier}
      onDelete={handleDeleteSupplier}
      onFilterCategory={handleFilterCategory}
    />
  );
}
