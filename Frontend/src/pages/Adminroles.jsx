import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

const ALL_PERMISSIONS = [
  "submit_requests", "view_requests", "approve_requests",
  "manage_quotations", "view_reports", "manage_delivery",
  "manage_specifications", "view_procurement", "manage_suppliers",
  "tec_board_access", "committee_access",
];

export default function AdminRoles() {
  const [roles,   setRoles]   = useState([]);
  const [modal,   setModal]   = useState(false);
  const [editing, setEditing] = useState(null);
  const [form,    setForm]    = useState({ role_key: "", display_name: "", description: "", permissions: [], is_active: true });

  useEffect(() => { fetch_(); }, []);

  const fetch_ = async () => {
    try { const r = await adminEndpoints.getRoles(); setRoles(r.data.roles || []); } catch {}
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ role_key: "", display_name: "", description: "", permissions: [], is_active: true });
    setModal(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setForm({ role_key: r.role_key, display_name: r.display_name, description: r.description || "", permissions: r.permissions || [], is_active: r.is_active });
    setModal(true);
  };

  const togglePerm = (p) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p],
    }));
  };

  const save = async () => {
    try {
      if (editing) await adminEndpoints.updateRole(editing.id, form);
      else         await adminEndpoints.createRole(form);
      setModal(false); fetch_();
    } catch (e) { alert(e.response?.data?.message || "Error"); }
  };

  return (
    <div>
      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Roles & Permissions ({roles.length})</h3>
          <button className="adm-btn adm-btn-primary" onClick={openAdd}>+ Add Role</button>
        </div>
        {roles.length === 0 ? <div className="adm-empty">No roles</div> : (
          <table className="adm-table">
            <thead><tr><th>ROLE KEY</th><th>DISPLAY NAME</th><th>DESCRIPTION</th><th>PERMISSIONS</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <td><code style={{ background: "#f0f0f0", padding: "2px 7px", borderRadius: 4, fontSize: 12 }}>{r.role_key}</code></td>
                  <td><strong>{r.display_name}</strong></td>
                  <td style={{ color: "#888", maxWidth: 200 }}>{r.description || "—"}</td>
                  <td><span className="adm-badge-tag adm-blue">{(r.permissions || []).length} permissions</span></td>
                  <td><span className={`adm-badge-tag ${r.is_active ? "adm-green" : "adm-gray"}`}>{r.is_active ? "Active" : "Inactive"}</span></td>
                  <td><button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(r)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>{editing ? "Edit Role" : "Add New Role"}</h4>
            <div className="adm-row"><label>ROLE KEY * (e.g. ICT_DIRECTOR)</label>
              <input value={form.role_key} onChange={(e) => setForm({ ...form, role_key: e.target.value.toUpperCase().replace(/\s/g, "_") })}
                placeholder="ROLE_KEY" disabled={!!editing} />
            </div>
            <div className="adm-row"><label>DISPLAY NAME *</label>
              <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} placeholder="e.g. ICT Director" />
            </div>
            <div className="adm-row"><label>DESCRIPTION</label>
              <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Role description..." />
            </div>
            <div className="adm-row">
              <label>PERMISSIONS</label>
              <div className="adm-perm-grid">
                {ALL_PERMISSIONS.map((p) => (
                  <label key={p} className="adm-perm-item">
                    <input type="checkbox" checked={form.permissions.includes(p)} onChange={() => togglePerm(p)} />
                    {p.replace(/_/g, " ")}
                  </label>
                ))}
              </div>
            </div>
            {editing && (
              <div className="adm-row"><label>STATUS</label>
                <select value={form.is_active ? "active" : "inactive"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setModal(false)}>Cancel</button>
              <button className="adm-btn adm-btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
