import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";

const ALL_PERMISSIONS = [
  { key: "SUBMIT_REQUESTS",         label: "Submit Requests"          },
  { key: "VIEW_REQUESTS",           label: "View Requests"            },
  { key: "APPROVE_REQUESTS",        label: "Approve Requests"         },
  { key: "MPP_VERIFICATION_CHECKS", label: "MPP Verification Checks"  },
  { key: "MANAGE_QUOTATIONS",       label: "Manage Quotations"        },
  { key: "VIEW_REPORTS",            label: "View Reports"             },
  { key: "MANAGE_DELIVERY",         label: "Manage Delivery"          },
  { key: "MANAGE_SPECIFICATIONS",   label: "Manage Specifications"    },
  { key: "VIEW_PROCUREMENT",        label: "View Procurement"         },
  { key: "MANAGE_SUPPLIERS",        label: "Manage Suppliers"         },
  { key: "TEC_BOARD_ACCESS",        label: "TEC Board Access"         },
 { key: "COMMITTEE_ACCESS",        label: "Committee Access"         },
  { key: "VIEW_APPROVAL_HISTORY",   label: "View Approval History" },
  { key: "VIEW_COMMITTEE_HISTORY", label: "View Committee History" },
  { key: "VIEW_VC_MONITOR",  label: "Monitor Access — All Faculties" },
  { key: "VIEW_OWN_MONITOR", label: "Monitor Access — Own Faculty"   },
  { key: "VIEW_MY_MONITOR",  label: "Monitor Access — Own Requests Only" },
  { key: "MANAGE_ASSISTANT", label: "Manage Assistant (Supply Branch Clerk)" },
 { key: "MANAGE_TEC_BOARD", label: "Manage TEC Board" },
  { key: "MANAGE_PURCHASE_ORDERS", label: "Manage Purchase Orders" },
  { key: "VIEW_ALL_PURCHASE_ORDERS", label: "View All Purchase Orders (Supply Branch)" },
  { key: "MANAGE_BUDGETS", label: "Manage Budgets — MPP & other funds (Supply Branch)" },
  { key: "APPROVE_REPEAT_ORDERS", label: "Approve Repeat Orders (Head of Supply / Bursar)" },
  { key: "SUPPLIER_PORTAL", label: "Supplier Portal — supplier logins, messages, late quotations" },
  { key: "GATE_PASS_CREATE", label: "Gate Pass — create (waits for approval)" },
  { key: "GATE_PASS_APPROVE", label: "Gate Pass — approve and send to supplier" },
  { key: "SECURITY_ACCOUNTS", label: "Security Gates — create gate logins for the security app" },
];


const SCOPED_PERMISSIONS = {
  VIEW_OWN_MONITOR: "faculty",
};

export default function AdminRoles() {
  const [roles,     setRoles]     = useState([]);
  const [trash,      setTrash]     = useState([]);
  const [showTrash,  setShowTrash] = useState(false);
  const [locations, setLocations] = useState([]);
  const [faculties, setFaculties] = useState([]);
  const [modal,      setModal]    = useState(false);
  const [editing,    setEditing]  = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmPurge,  setConfirmPurge]  = useState(null);
  const [form, setForm] = useState({
  role_key: "", display_name: "", description: "", permissions: [], is_active: true, location_id: "",
  department_ids: [],
});

  useEffect(() => { fetch_(); fetchLocations_(); fetchFaculties_(); fetchTrash_(); }, []);

  const fetchFaculties_ = async () => {
    try {
      const r = await adminEndpoints.getFaculties();
      setFaculties(r.data.faculties || []);
    } catch {}
  };

  const fetch_ = async () => {
    try {
      const r = await adminEndpoints.getRoles();
      setRoles(r.data.roles || []);
    } catch {}
  };

  const fetchTrash_ = async () => {
    try {
      const r = await adminEndpoints.getDeletedRoles();
      setTrash(r.data.roles || []);
    } catch {}
  };

  const fetchLocations_ = async () => {
    try {
      const r = await adminEndpoints.getLocations();
      setLocations(r.data.locations || []);
    } catch {}
  };

  const openAdd = () => {
  setEditing(null);
  setForm({ role_key: "", display_name: "", description: "", permissions: [], is_active: true, location_id: "", work_queue_type: "", faculty_id: "", requires_faculty: false });
  setModal(true);
};

  const openEdit = (r) => {
  setEditing(r);
  const perms = (r.permissions || []).map((p) => p.toUpperCase());
  setForm({
    role_key:     r.role_key,
    display_name: r.display_name,
    description:  r.description || "",
    permissions:  perms,
    is_active:    r.is_active,
    location_id:  r.location_id || "",
    work_queue_type: r.work_queue_type || "",
    faculty_id:   r.faculty_id || "",
    department_ids: Array.isArray(r.department_ids) ? r.department_ids : [],
    requires_faculty: !!r.requires_faculty,
  });
  setModal(true);
};

  const togglePerm = (key) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((x) => x !== key)
        : [...f.permissions, key],
    }));
  };

  const doDelete = async (id) => {
    try {
      await adminEndpoints.deleteRole(id);
      setConfirmDelete(null);
      fetch_();
      fetchTrash_();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Delete failed");
    }
  };

  const doRestore = async (id) => {
    try {
      await adminEndpoints.restoreRole(id);
      fetch_();
      fetchTrash_();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Restore failed");
    }
  };

  const doPurge = async (id) => {
    try {
      await adminEndpoints.permanentlyDeleteRole(id);
      setConfirmPurge(null);
      fetchTrash_();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Delete failed");
    }
  };

  const save = async () => {
    try {
      let payload = { ...form };

      if (!editing && form.location_id) {
        const loc = locations.find((l) => String(l.id) === String(form.location_id));
        if (loc) {
          const locSuffix = loc.name.toUpperCase().replace(/\s/g, "_");
          if (!payload.role_key.endsWith(`_${locSuffix}`)) {
            payload.role_key = `${payload.role_key}_${locSuffix}`;
          }
        }
      }

      if (editing) await adminEndpoints.updateRole(editing.id, payload);
      else         await adminEndpoints.createRole(payload);
      setModal(false);
      fetch_();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Error");
    }
  };

  const countPerms = (perms) =>
    (perms || []).filter((p) =>
      ALL_PERMISSIONS.some((a) => a.key === p.toUpperCase())
    ).length;

  return (
    <div>
      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Roles & Permissions ({roles.length})</h3>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="adm-btn adm-btn-gray" onClick={() => setShowTrash((v) => !v)}>
              🗑 Trash ({trash.length}){showTrash ? " — hide" : ""}
            </button>
            <button className="adm-btn adm-btn-primary" onClick={openAdd}>+ Add Role</button>
          </div>
        </div>

        {roles.length === 0 ? (
          <div className="adm-empty">No roles</div>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>ROLE KEY</th>
                <th>DISPLAY NAME</th>
                <th>DESCRIPTION</th>
                <th>PERMISSIONS</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <td>
                    <code style={{ background: "var(--gray-100)", padding: "2px 7px", borderRadius: 4, fontSize: 12 }}>
                      {r.role_key}
                    </code>
                  </td>
                  <td>
                    <strong>
                      {r.display_name}
                      {r.location_name ? ` (${r.location_name})` : ""}
                    </strong>
                  </td>
                  <td style={{ color: "var(--gray-400)", maxWidth: 200 }}>{r.description || "—"}</td>
                  <td>
                    <span className={`adm-badge-tag ${countPerms(r.permissions) > 0 ? "adm-blue" : "adm-gray"}`}>
                      {countPerms(r.permissions)} permissions
                    </span>
                  </td>
                  <td>
                    <span className={`adm-badge-tag ${r.is_active ? "adm-green" : "adm-gray"}`}>
                      {r.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(r)}>
                      Edit
                    </button>{" "}
                    <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => setConfirmDelete(r)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showTrash && (
        <div className="adm-card">
          <div className="adm-panel-header"><h3>🗑 Trash — Deleted Roles ({trash.length})</h3></div>
          {trash.length === 0 ? (
            <div className="adm-empty">Trash is empty</div>
          ) : (
            <table className="adm-table">
              <thead>
                <tr>
                  <th>ROLE KEY</th>
                  <th>DISPLAY NAME</th>
                  <th>DELETED</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {trash.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <code style={{ background: "var(--gray-100)", padding: "2px 7px", borderRadius: 4, fontSize: 12 }}>
                        {r.role_key}
                      </code>
                    </td>
                    <td><strong>{r.display_name}</strong></td>
                    <td style={{ color: "var(--gray-400)" }}>{new Date(r.deleted_at).toLocaleString()}</td>
                    <td>
                      <button className="adm-btn adm-btn-success adm-btn-sm" onClick={() => doRestore(r.id)}>
                        Restore
                      </button>{" "}
                      <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => setConfirmPurge(r)}>
                        Delete Permanently
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="adm-hint" style={{ padding: "10px 16px", fontSize: 12, color: "var(--gray-400)" }}>
            Restore brings a role back exactly as it was. "Delete Permanently" cannot be undone.
          </p>
        </div>
      )}

      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>{editing ? "Edit Role" : "Add New Role"}</h4>

            <div className="adm-row">
              <label>ROLE KEY * (e.g. ICT_DIRECTOR)</label>
              <input
                value={form.role_key}
                onChange={(e) =>
                  setForm({ ...form, role_key: e.target.value.toUpperCase().replace(/\s/g, "_") })
                }
                placeholder="ROLE_KEY"
                disabled={!!editing}
              />
            </div>

            <div className="adm-row">
              <label>DISPLAY NAME *</label>
              <input
                value={form.display_name}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                placeholder="e.g. ICT Director"
              />
            </div>

            <div className="adm-row">
              <label>DESCRIPTION</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Role description..."
              />
            </div>

            <div className="adm-row">
              <label>LOCATION (optional)</label>
              <select
                value={form.location_id}
                onChange={(e) => setForm({ ...form, location_id: e.target.value })}
              >
                <option value="">No location (global role)</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>

            <div className="adm-row">
              <label>FACULTY AT REGISTRATION</label>
              <select
                value={form.requires_faculty ? "yes" : "no"}
                onChange={(e) => setForm({ ...form, requires_faculty: e.target.value === "yes" })}
              >
                <option value="no">No faculty (this role does not belong to a faculty)</option>
                <option value="yes">Has a faculty (ask for faculty when registering)</option>
              </select>
            </div>

            <div className="adm-row">
              <label>PERMISSIONS</label>
              <div className="adm-perm-grid">
                {ALL_PERMISSIONS.map(({ key, label }) => (
                  <label key={key} className="adm-perm-item">
                    <input
                      type="checkbox"
                      checked={form.permissions.includes(key)}
                      onChange={() => togglePerm(key)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>


            <div className="adm-row">
              <label>MY WORK TYPE (what this role sees on "My Work")</label>
              <select
                value={form.work_queue_type}
                onChange={(e) => setForm({ ...form, work_queue_type: e.target.value })}
              >
                <option value="">None (requester only)</option>
                <option value="APPROVALS">Approvals</option>
                <option value="SPEC_REVIEW">Specification Review</option>
                <option value="PROCUREMENT">Procurement / Supply Branch</option>
                <option value="DELIVERY">Delivery Jobs</option>
                <option value="TEC_BOARD">TEC Board</option>
                <option value="COMMITTEE">Committee Reports</option>
              </select>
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
              <button className="adm-btn adm-btn-primary" onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="adm-overlay" onClick={() => setConfirmDelete(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h4>⚠️ Confirm Delete</h4>
            <p style={{ fontSize: 13, color: "var(--gray-600)", marginBottom: 20 }}>
              Are you sure you want to delete role <strong>{confirmDelete.display_name}</strong>? It will move to
              Trash and can be restored from there.
            </p>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="adm-btn adm-btn-danger" onClick={() => doDelete(confirmDelete.id)}>Yes, Delete</button>
            </div>
          </div>
        </div>
      )}

      {confirmPurge && (
        <div className="adm-overlay" onClick={() => setConfirmPurge(null)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h4>⚠️ Delete Permanently</h4>
            <p style={{ fontSize: 13, color: "var(--gray-600)", marginBottom: 20 }}>
              Permanently delete role <strong>{confirmPurge.display_name}</strong>? This removes it for good —
              it cannot be restored after this.
            </p>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setConfirmPurge(null)}>Cancel</button>
              <button className="adm-btn adm-btn-danger" onClick={() => doPurge(confirmPurge.id)}>Yes, Delete Forever</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}