import { useCallback, useEffect, useState } from "react";
import { listSupplierCategories } from "../api/supplierEndpoints";
import { SUPPLIER_CATEGORIES } from "../utils/clerkJobs";

// Supplier categories managed by supply branch. Falls back to the built-in
// list if the server can't be reached, so category pickers never go empty.
export default function useSupplierCategories() {
  const [list, setList] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await listSupplierCategories();
      setList(Array.isArray(res.data) ? res.data : []);
    } catch {
      setList(SUPPLIER_CATEGORIES.map((name, i) => ({ id: `default-${i}`, name, is_active: true, supplier_count: 0 })));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const names = list.filter((c) => c.is_active !== false).map((c) => c.name);
  return { categories: list, names, loaded, reload };
}
