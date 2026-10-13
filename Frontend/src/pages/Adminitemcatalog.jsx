import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

const typeBadgeClass = (t) =>
  t === "IT" ? "adm-blue" : t === "NON_IT" ? "adm-green" : "adm-yellow";

export default function AdminItemCatalog() {
  const [categories, setCategories]       = useState([]);
  const [loading, setLoading]             = useState(true);
  const [search, setSearch]               = useState("");
  const [filterType, setFilterType]       = useState("");
  const [expanded, setExpanded]           = useState(null);

  // Item types (dynamic, admin-managed)
  const [itemTypeOptions, setItemTypeOptions] = useState([]);
  const [itemTypes, setItemTypes]             = useState([]);

  // Category modal
  const [catModal, setCatModal]           = useState(false);
  const [catEdit, setCatEdit]             = useState(null);
  const [catForm, setCatForm]             = useState({ name: "", item_type: "IT", description: "" });
  const [catSaving, setCatSaving]         = useState(false);

  // Item modal
  const [itemModal, setItemModal]         = useState(false);
  const [itemEdit, setItemEdit]           = useState(null);
  const [itemCatId, setItemCatId]         = useState(null);
  const [itemForm, setItemForm]           = useState({ name: "", description: "" });
  const [itemSaving, setItemSaving]       = useState(false);

  // New Item Type modal
  const [typeModal, setTypeModal]         = useState(false);
  const [newTypeForm, setNewTypeForm]     = useState({ type_key: "", display_name: "" });

  const [confirmDelete, setConfirmDelete] = useState(null); // { type: 'category'|'item'|'itemType', id, catId?, name? }
  const [toast, setToast]                 = useState("");

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminEndpoints.getCategories();
      setCategories(res.data.categories || []);
    } catch {
      showToast("Failed to load catalog");
    } finally {
      setLoading(false);
    }
  };

  const loadItemTypes = async () => {
    try {
      const res = await adminEndpoints.getItemTypes();
      setItemTypes(res.data.types || []);
      const types = (res.data.types || []).filter((t) => t.is_active);
      setItemTypeOptions([
        ...types.map((t) => ({ value: t.type_key, label: t.display_name })),
        { value: "BOTH", label: "Both (multiple types)" },
      ]);
    } catch {
      setItemTypeOptions([{ value: "BOTH", label: "Both (multiple types)" }]);
    }
  };

  useEffect(() => { load(); loadItemTypes(); }, []);

  const typeLabel = (t) =>
    itemTypeOptions.find((o) => o.value === t)?.label || t;

  // ── Filtered list ───────────────────────────────────────────────────────────
  const filtered = categories.filter((c) => {
    const matchType   = !filterType || c.item_type === filterType || c.item_type === "BOTH";
    const matchSearch = !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.items || []).some((i) => i.name.toLowerCase().includes(search.toLowerCase()));
    return matchType && matchSearch;
  });

  // ── Category CRUD ───────────────────────────────────────────────────────────
  const openNewCat = () => {
    setCatEdit(null);
    setCatForm({ name: "", item_type: itemTypeOptions[0]?.value || "IT", description: "" });
    setCatModal(true);
  };

  const openEditCat = (cat) => {
    setCatEdit(cat);
    setCatForm({ name: cat.name, item_type: cat.item_type, description: cat.description || "" });
    setCatModal(true);
  };

  const saveCat = async () => {
    if (!catForm.name.trim()) return;
    setCatSaving(true);
    try {
      if (catEdit) {
        await adminEndpoints.updateCategory(catEdit.id, {
          ...catForm,
          is_active: catEdit.is_active,
        });
        showToast("Category updated");
      } else {
        await adminEndpoints.createCategory(catForm);
        showToast("Category created");
      }
      setCatModal(false);
      load();
    } catch (e) {
      showToast(e.response?.data?.message || "Save failed");
    } finally {
      setCatSaving(false);
    }
  };

  const toggleCatActive = async (cat) => {
    try {
      await adminEndpoints.updateCategory(cat.id, {
        name: cat.name,
        item_type: cat.item_type,
        description: cat.description,
        is_active: !cat.is_active,
      });
      showToast(cat.is_active ? "Category deactivated" : "Category activated");
      load();
    } catch {
      showToast("Failed to update");
    }
  };

  const deleteCat = async (id) => {
    try {
      await adminEndpoints.deleteCategory(id);
      showToast("Category deleted");
      setConfirmDelete(null);
      load();
    } catch {
      showToast("Delete failed — remove items first");
      setConfirmDelete(null);
    }
  };

  // ── Item CRUD ───────────────────────────────────────────────────────────────
  const openNewItem = (catId) => {
    setItemEdit(null);
    setItemCatId(catId);
    setItemForm({ name: "", description: "" });
    setItemModal(true);
  };

  const openEditItem = (catId, item) => {
    setItemEdit(item);
    setItemCatId(catId);
    setItemForm({ name: item.name, description: item.description || "" });
    setItemModal(true);
  };

  const saveItem = async () => {
    if (!itemForm.name.trim()) return;
    setItemSaving(true);
    try {
      if (itemEdit) {
        await adminEndpoints.updateCategoryItem(itemCatId, itemEdit.id, {
          ...itemForm,
          is_active: itemEdit.is_active,
        });
        showToast("Item updated");
      } else {
        await adminEndpoints.addCategoryItem(itemCatId, itemForm);
        showToast("Item added");
      }
      setItemModal(false);
      load();
    } catch (e) {
      showToast(e.response?.data?.message || "Save failed");
    } finally {
      setItemSaving(false);
    }
  };

  const toggleItemActive = async (catId, item) => {
    try {
      await adminEndpoints.updateCategoryItem(catId, item.id, {
        name: item.name,
        description: item.description,
        is_active: !item.is_active,
      });
      showToast(item.is_active ? "Item hidden" : "Item visible");
      load();
    } catch {
      showToast("Failed to update");
    }
  };

  const deleteItem = async (catId, itemId) => {
    try {
      await adminEndpoints.deleteCategoryItem(catId, itemId);
      showToast("Item deleted");
      setConfirmDelete(null);
      load();
    } catch {
      showToast("Delete failed");
      setConfirmDelete(null);
    }
  };

  // ── Item Type CRUD ──────────────────────────────────────────────────────────
  const saveNewType = async () => {
    if (!newTypeForm.type_key.trim() || !newTypeForm.display_name.trim()) return;
    try {
      await adminEndpoints.createItemType({
        type_key: newTypeForm.type_key.toUpperCase().replace(/\s/g, "_"),
        display_name: newTypeForm.display_name,
      });
      setTypeModal(false);
      setNewTypeForm({ type_key: "", display_name: "" });
      loadItemTypes();
      showToast("Item type created");
    } catch (e) {
      showToast(e.response?.data?.message || "Failed to add item type");
    }
  };

  const deleteType = async (id) => {
    try {
      await adminEndpoints.deleteItemType(id);
      showToast("Item type deleted");
      if (filterType && !itemTypes.some((t) => t.id !== id && t.type_key === filterType)) setFilterType("");
      loadItemTypes();
    } catch (e) {
      showToast(e.response?.data?.message || "Delete failed");
    }
    setConfirmDelete(null);
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  const totalItems = categories.reduce((s, c) => s + (c.items?.length || 0), 0);
  const activeItems = categories.reduce(
    (s, c) => s + (c.items?.filter((i) => i.is_active).length || 0), 0
  );

  return (
    <div>
      {/* ── Stats ── */}
      <div className="adm-stats-grid" style={{ marginBottom: 20 }}>
        {[
          { label: "TOTAL CATEGORIES", value: categories.length, color: "var(--navy-700)" },
          { label: "ACTIVE CATEGORIES", value: categories.filter((c) => c.is_active).length, color: "var(--success)" },
          { label: "TOTAL ITEMS", value: totalItems, color: "var(--warning-solid)" },
          { label: "ACTIVE ITEMS", value: activeItems, color: "var(--blue-700)" },
        ].map((s) => (
          <div key={s.label} className="adm-stat-card">
            <div className="adm-stat-label">{s.label}</div>
            <div className="adm-stat-value" style={{ color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="adm-card">
        {/* ── Toolbar ── */}
        <div className="adm-panel-header">
          <h3>📦 Item Categories & Catalog</h3>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="adm-btn adm-btn-gray" onClick={() => setTypeModal(true)}>
              Item Types
            </button>
            <button className="adm-btn adm-btn-primary" onClick={openNewCat}>
              + New Category
            </button>
          </div>
        </div>

        <div className="adm-search-row">
          <input
            className="adm-search-input"
            placeholder="Search categories or items…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="adm-filter-sel"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="">All Types</option>
            {itemTypeOptions.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        {/* ── Category list ── */}
        {loading ? (
          <div className="adm-empty">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="adm-empty">No categories found.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filtered.map((cat) => (
              <div
                key={cat.id}
                style={{
                  border: "1.5px solid var(--gray-200)",
                  borderRadius: 10,
                  overflow: "hidden",
                  opacity: cat.is_active ? 1 : 0.55,
                }}
              >
                {/* ── Category row ── */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "11px 16px",
                    background: cat.is_active ? "var(--gray-50)" : "var(--gray-50)",
                    cursor: "pointer",
                    borderBottom: expanded === cat.id ? "1.5px solid var(--gray-200)" : "none",
                  }}
                  onClick={() => setExpanded(expanded === cat.id ? null : cat.id)}
                >
                  <span style={{ fontSize: 13, color: "var(--gray-400)", width: 16 }}>
                    {expanded === cat.id ? "▾" : "▸"}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: 14, flex: 1, color: "var(--gray-900)" }}>
                    {cat.name}
                  </span>
                  <span className={`adm-badge-tag ${typeBadgeClass(cat.item_type)}`} style={{ fontSize: 11 }}>
                    {typeLabel(cat.item_type)}
                  </span>
                  <span className="adm-badge-tag" style={{ fontSize: 11, background: "var(--gray-100)", color: "var(--gray-600)" }}>
                    {(cat.items || []).filter((i) => i.is_active).length} / {(cat.items || []).length} items
                  </span>
                  {!cat.is_active && (
                    <span className="adm-badge-tag adm-red" style={{ fontSize: 10 }}>INACTIVE</span>
                  )}
                  <div
                    className="adm-actions-row"
                    onClick={(e) => e.stopPropagation()}
                    style={{ marginLeft: 4 }}
                  >
                    <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => openEditCat(cat)}>Edit</button>
                    <button
                      className={`adm-btn adm-btn-sm ${cat.is_active ? "adm-btn-warning" : "adm-btn-success"}`}
                      onClick={() => toggleCatActive(cat)}
                    >
                      {cat.is_active ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      className="adm-btn adm-btn-danger adm-btn-sm"
                      onClick={() => setConfirmDelete({ type: "category", id: cat.id })}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* ── Items panel ── */}
                {expanded === cat.id && (
                  <div style={{ padding: "12px 16px", background: "var(--white)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--gray-600)", letterSpacing: 1, textTransform: "uppercase" }}>
                        Items in this category
                      </span>
                      <button
                        className="adm-btn adm-btn-success adm-btn-sm"
                        onClick={() => openNewItem(cat.id)}
                      >
                        + Add Item
                      </button>
                    </div>

                    {(cat.items || []).length === 0 ? (
                      <div style={{ color: "var(--gray-300)", fontSize: 13, padding: "8px 0" }}>
                        No items yet. Add the first one!
                      </div>
                    ) : (
                      <table className="adm-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Item Name</th>
                            <th>Description</th>
                            <th>Status</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(cat.items || []).map((item, idx) => (
                            <tr key={item.id} style={{ opacity: item.is_active ? 1 : 0.5 }}>
                              <td style={{ color: "var(--gray-400)", width: 32 }}>{idx + 1}</td>
                              <td style={{ fontWeight: 600, fontSize: 13 }}>{item.name}</td>
                              <td style={{ fontSize: 12, color: "var(--gray-400)" }}>{item.description || "—"}</td>
                              <td>
                                <span className={`adm-badge-tag ${item.is_active ? "adm-green" : "adm-gray"}`} style={{ fontSize: 11 }}>
                                  {item.is_active ? "Active" : "Hidden"}
                                </span>
                              </td>
                              <td>
                                <div className="adm-actions-row">
                                  <button
                                    className="adm-btn adm-btn-primary adm-btn-sm"
                                    onClick={() => openEditItem(cat.id, item)}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    className={`adm-btn adm-btn-sm ${item.is_active ? "adm-btn-warning" : "adm-btn-success"}`}
                                    onClick={() => toggleItemActive(cat.id, item)}
                                  >
                                    {item.is_active ? "Hide" : "Show"}
                                  </button>
                                  <button
                                    className="adm-btn adm-btn-danger adm-btn-sm"
                                    onClick={() => setConfirmDelete({ type: "item", id: item.id, catId: cat.id })}
                                  >
                                    Del
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Category Modal ── */}
      {catModal && (
        <div className="adm-overlay">
          <div className="adm-modal">
            <h4>{catEdit ? "Edit Category" : "New Category"}</h4>
            <div className="adm-row">
              <label>CATEGORY NAME *</label>
              <input
                value={catForm.name}
                onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Audio Visual Equipment"
              />
            </div>
            <div className="adm-row">
              <label>ITEM TYPE *</label>
              <select
                value={catForm.item_type}
                onChange={(e) => setCatForm((p) => ({ ...p, item_type: e.target.value }))}
              >
                {itemTypeOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="adm-row">
              <label>DESCRIPTION (optional)</label>
              <textarea
                rows={2}
                value={catForm.description}
                onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Brief description of this category"
              />
            </div>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setCatModal(false)}>Cancel</button>
              <button
                className="adm-btn adm-btn-primary"
                onClick={saveCat}
                disabled={catSaving || !catForm.name.trim()}
              >
                {catSaving ? "Saving…" : catEdit ? "Update" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Item Modal ── */}
      {itemModal && (
        <div className="adm-overlay">
          <div className="adm-modal">
            <h4>{itemEdit ? "Edit Item" : "Add New Item"}</h4>
            <div className="adm-row">
              <label>ITEM NAME *</label>
              <input
                value={itemForm.name}
                onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Laptop Computer"
                autoFocus
              />
            </div>
            <div className="adm-row">
              <label>DESCRIPTION (optional)</label>
              <textarea
                rows={2}
                value={itemForm.description}
                onChange={(e) => setItemForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Brief description"
              />
            </div>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setItemModal(false)}>Cancel</button>
              <button
                className="adm-btn adm-btn-primary"
                onClick={saveItem}
                disabled={itemSaving || !itemForm.name.trim()}
              >
                {itemSaving ? "Saving…" : itemEdit ? "Update" : "Add Item"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── New Item Type Modal ── */}
      {typeModal && (
        <div className="adm-overlay">
          <div className="adm-modal" style={{ maxWidth: 420 }}>
            <h4>Item Types</h4>
            {itemTypes.length > 0 && (
              <table className="adm-table" style={{ marginBottom: 16 }}>
                <tbody>
                  {itemTypes.map((t) => (
                    <tr key={t.id}>
                      <td style={{ fontWeight: 600, fontSize: 13 }}>{t.display_name}</td>
                      <td style={{ fontSize: 12, color: "var(--gray-400)" }}>{t.type_key}</td>
                      <td style={{ textAlign: "right" }}>
                        {["IT", "NON_IT"].includes(t.type_key) ? (
                          <span style={{ fontSize: 11, color: "var(--gray-400)" }}>Built-in</span>
                        ) : (
                          <button
                            className="adm-btn adm-btn-danger adm-btn-sm"
                            onClick={() => setConfirmDelete({ type: "itemType", id: t.id, name: t.display_name })}
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--gray-600)", letterSpacing: 1, marginBottom: 8 }}>
              ADD NEW TYPE
            </div>
            <div className="adm-row">
              <label>TYPE KEY * (e.g. LAB_EQUIPMENT)</label>
              <input
                value={newTypeForm.type_key}
                onChange={(e) =>
                  setNewTypeForm((p) => ({ ...p, type_key: e.target.value.toUpperCase().replace(/\s/g, "_") }))
                }
                placeholder="TYPE_KEY"
              />
            </div>
            <div className="adm-row">
              <label>DISPLAY NAME *</label>
              <input
                value={newTypeForm.display_name}
                onChange={(e) => setNewTypeForm((p) => ({ ...p, display_name: e.target.value }))}
                placeholder="e.g. Lab Equipment"
              />
            </div>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setTypeModal(false)}>Close</button>
              <button
                className="adm-btn adm-btn-primary"
                onClick={saveNewType}
                disabled={!newTypeForm.type_key.trim() || !newTypeForm.display_name.trim()}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirm Delete Modal ── */}
      {confirmDelete && (
        <div className="adm-overlay">
          <div className="adm-modal" style={{ maxWidth: 380 }}>
            <h4>⚠️ Confirm Delete</h4>
            <p style={{ fontSize: 13, color: "var(--gray-600)", marginBottom: 20 }}>
              {confirmDelete.type === "category"
                ? "Deleting a category will also delete ALL its items. This cannot be undone."
                : confirmDelete.type === "itemType"
                ? `Delete the item type "${confirmDelete.name}"? This cannot be undone.`
                : "Are you sure you want to permanently delete this item?"}
            </p>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button
                className="adm-btn adm-btn-danger"
                onClick={() =>
                  confirmDelete.type === "category"
                    ? deleteCat(confirmDelete.id)
                    : confirmDelete.type === "itemType"
                    ? deleteType(confirmDelete.id)
                    : deleteItem(confirmDelete.catId, confirmDelete.id)
                }
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Toast ── */}
      {toast && (
        <div style={{
          position: "fixed", bottom: 24, right: 24,
          background: "var(--gray-900)", color: "var(--white)",
          padding: "10px 20px", borderRadius: 8,
          fontSize: 13, fontWeight: 600,
          boxShadow: "0 4px 20px rgba(0,0,0,0.25)",
          zIndex: 9999, animation: "fadeIn 0.2s ease",
        }}>
          {toast}
        </div>
      )}
    </div>
  );
}