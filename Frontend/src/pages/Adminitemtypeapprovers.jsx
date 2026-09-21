import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function AdminItemTypeApprovers() {
  const [config,   setConfig]   = useState([]);
  const [roles,    setRoles]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [form,     setForm]     = useState({ item_type: "", approver_role: "", description: "" });
  const [saving,   setSaving]   = useState(false);
  const [toast,    setToast]    = useState("");

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 3000); };

  const load = async () => {
    setLoading(true);
    try {
      const [cfgRes, rolesRes] = await Promise.all([
        adminEndpoints.getItemTypeApprovers(),
        adminEndpoints.getRoles(),
      ]);
      setConfig(cfgRes.data.config || []);
      setRoles((rolesRes.data.roles || []).filter((r) => r.is_active));
    } catch { showToast("Failed to load"); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const openEdit = (row) => {
    setEditing(row);
    setForm({ item_type: row.item_type, approver_role: row.approver_role, description: row.description || "" });
    setModal(true);
  };

  const openNew = () => {
    setEditing(null);
    setForm({ item_type: "", approver_role: "", description: "" });
    setModal(true);
  };

  const save = async () => {
    if (!form.item_type.trim() || !form.approver_role) return;
    setSaving(true);
    try {
      if (editing) {
        await adminEndpoints.updateItemTypeApprover(editing.id, form);
        showToast("Updated successfully");
      } else {
        await adminEndpoints.createItemTypeApprover(form);
        showToast("Created successfully");
      }
      setModal(false);
      load();
    } catch (e) {
      showToast(e.response?.data?.message || "Save failed");
    } finally { setSaving(false); }
  };

  return (
    <div>
      <div className="adm-card">
        <div className="adm-panel-header">
          <div>
            <h3>🔀 Item Type → Approver Routing</h3>
            <p style={{ fontSize: 12, color: "var(--gray-400)", margin: "4px 0 0" }}>
              Configure which role approves each item type before going to Dean
            </p>
          </div>
          <button className="adm-btn adm-btn-primary" onClick={openNew}>
            + Add Routing
          </button>
        </div>

        {loading ? (
          <div className="adm-empty">Loading...</div>
        ) : config.length === 0 ? (
          <div className="adm-empty">No routing configured yet.</div>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>ITEM TYPE</th>
                <th>GOES TO (APPROVER ROLE)</th>
                <th>DESCRIPTION</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {config.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className={`adm-badge-tag ${row.item_type === "IT" ? "adm-blue" : "adm-green"}`}>
                      {row.item_type}
                    </span>
                  </td>
                  <td>
                    <code style={{ background: "var(--gray-100)", padding: "2px 8px", borderRadius: 4, fontSize: 12 }}>
                      {row.approver_role}
                    </code>
                  </td>
                  <td style={{ color: "var(--gray-400)", fontSize: 13 }}>{row.description || "—"}</td>
                  <td>
                    <span className={`adm-badge-tag ${row.is_active ? "adm-green" : "adm-gray"}`}>
                      {row.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(row)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Flow diagram */}
        {config.length > 0 && (
          <div style={{ marginTop: 20, padding: "14px 18px", background: "var(--gray-50)", borderRadius: 10, border: "1px solid var(--gray-200)" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gray-400)", letterSpacing: 1, marginBottom: 10, textTransform: "uppercase" }}>
              Current Approval Flow
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
              <span style={{ background: "var(--blue-100)", color: "var(--blue-700)", padding: "4px 10px", borderRadius: 6, fontWeight: 600 }}>
                Requester
              </span>
              <span style={{ color: "var(--gray-400)" }}>→</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {config.filter((c) => c.is_active).map((c) => (
                  <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: c.item_type === "IT" ? "var(--blue-100)" : "var(--success-bg)", color: c.item_type === "IT" ? "var(--blue-700)" : "var(--success)", padding: "3px 8px", borderRadius: 5, fontSize: 12, fontWeight: 600 }}>
                      {c.item_type} items
                    </span>
                    <span style={{ color: "var(--gray-400)", fontSize: 11 }}>→</span>
                    <span style={{ background: "var(--warning-bg)", color: "var(--warning)", padding: "3px 8px", borderRadius: 5, fontSize: 12, fontWeight: 600 }}>
                      {c.approver_role}
                    </span>
                  </div>
                ))}
              </div>
              <span style={{ color: "var(--gray-400)" }}>→</span>
              <span style={{ background: "var(--success-bg)", color: "var(--success)", padding: "4px 10px", borderRadius: 6, fontWeight: 600 }}>
                Dean
              </span>
              <span style={{ color: "var(--gray-400)" }}>→</span>
              <span style={{ background: "var(--success-bg)", color: "var(--success)", padding: "4px 10px", borderRadius: 6, fontWeight: 600 }}>
                Supply Branch
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Modal */}
      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>{editing ? "Edit Item Type Routing" : "Add Item Type Routing"}</h4>

            <div className="adm-row">
              <label>ITEM TYPE *</label>
              <input
                value={form.item_type}
                onChange={(e) => setForm({ ...form, item_type: e.target.value.toUpperCase().replace(/\s/g, "_") })}
                placeholder="e.g. IT, NON_IT, LAB_EQUIPMENT"
                disabled={!!editing}
              />
              <small style={{ color: "var(--gray-400)", fontSize: 11 }}>
                Use IT, NON_IT, or any future type you define
              </small>
            </div>

            <div className="adm-row">
              <label>APPROVER ROLE * (who reviews this item type)</label>
              <select
                value={form.approver_role}
                onChange={(e) => setForm({ ...form, approver_role: e.target.value })}
              >
                <option value="">Select role...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.role_key}>
                    {r.display_name} ({r.role_key})
                  </option>
                ))}
              </select>
            </div>

            <div className="adm-row">
              <label>DESCRIPTION (optional)</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="e.g. IT items go to ICT Director for technical review"
              />
            </div>

            {editing && (
              <div className="adm-row">
                <label>STATUS</label>
                <select
                  value={form.is_active ? "active" : "inactive"}
                  onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}

            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setModal(false)}>Cancel</button>
              <button
                className="adm-btn adm-btn-primary"
                onClick={save}
                disabled={saving || !form.item_type.trim() || !form.approver_role}
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div style={{
          position: "fixed", bottom: 24, right: 24,
          background: "var(--gray-900)", color: "var(--white)",
          padding: "10px 20px", borderRadius: 8,
          fontSize: 13, fontWeight: 600,
          boxShadow: "0 4px 20px rgba(0,0,0,0.25)",
          zIndex: 9999,
        }}>
          {toast}
        </div>
      )}
    </div>
  );
}