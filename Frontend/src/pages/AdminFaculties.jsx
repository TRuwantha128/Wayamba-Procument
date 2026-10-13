import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";

export default function AdminFaculties() {
  const [faculties, setFaculties]       = useState([]);
  const [modal, setModal]               = useState(false);
  const [deptModal, setDeptModal]       = useState(false);
  const [editing, setEditing]           = useState(null);
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [editingDept, setEditingDept]   = useState(null);
  const [deptName, setDeptName]         = useState("");
  const [form, setForm] = useState({ name: "", location: "", is_active: true });
  const [customLocation, setCustomLocation] = useState(false);

  // ── Locations (managed list) ──────────────────────────────────────
  const [locations, setLocations]           = useState([]);
  const [locModal, setLocModal]             = useState(false);
  const [editingLoc, setEditingLoc]         = useState(null);
  const [locName, setLocName]               = useState("");

  useEffect(() => { fetch_(); fetchLocations(); }, []);

  const fetch_ = async () => {
    try {
      const r = await adminEndpoints.getFaculties();
      setFaculties(r.data.faculties || []);
    } catch (e) { dialog.alert(e.response?.data?.message || "Error loading faculties"); }
  };

  const fetchLocations = async () => {
    try {
      const r = await adminEndpoints.getLocations();
      setLocations(r.data.locations || []);
    } catch {}
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ name: "", location: "", is_active: true });
    setCustomLocation(false);
    setModal(true);
  };

  const openEdit = (f) => {
    setEditing(f);
    setForm({ name: f.name, location: f.location || "", is_active: f.is_active });
    setCustomLocation(false);
    setModal(true);
  };

  const openDepts = (f) => {
    setSelectedFaculty(f);
    setEditingDept(null);
    setDeptName("");
    setDeptModal(true);
  };

  const saveFaculty = async () => {
    if (!form.name.trim()) return dialog.alert("Faculty name required");
    try {
      if (editing) await adminEndpoints.updateFaculty(editing.id, form);
      else         await adminEndpoints.createFaculty(form);
      setModal(false);
      fetch_();
      fetchLocations(); // in case a brand-new location was typed inline
    } catch (e) { dialog.alert(e.response?.data?.message || "Error"); }
  };

  const deleteFaculty = async (f) => {
    if (!(await dialog.confirm(`"${f.name}" and all of its departments will be removed.`, { title: "Delete faculty?", tone: "danger", confirmText: "Delete" }))) return;
    try {
      await adminEndpoints.deleteFaculty(f.id);
      fetch_();
    } catch (e) { dialog.alert(e.response?.data?.message || "Error deleting faculty"); }
  };

  const addDept = async () => {
    if (!deptName.trim()) return;
    try {
      await adminEndpoints.addDepartment(selectedFaculty.id, { name: deptName });
      setDeptName("");
      const r = await adminEndpoints.getFaculties();
      const updated = (r.data.faculties || []).find(f => f.id === selectedFaculty.id);
      setSelectedFaculty(updated);
      setFaculties(r.data.faculties || []);
    } catch (e) { dialog.alert(e.response?.data?.message || "Error"); }
  };

  const saveDept = async () => {
    if (!deptName.trim()) return;
    try {
      await adminEndpoints.updateDepartment(selectedFaculty.id, editingDept.id, { name: deptName });
      setEditingDept(null);
      setDeptName("");
      const r = await adminEndpoints.getFaculties();
      const updated = (r.data.faculties || []).find(f => f.id === selectedFaculty.id);
      setSelectedFaculty(updated);
      setFaculties(r.data.faculties || []);
    } catch (e) { dialog.alert(e.response?.data?.message || "Error"); }
  };

  const deleteDept = async (deptId) => {
    if (!(await dialog.confirm("This department will be removed.", { title: "Delete department?", tone: "danger", confirmText: "Delete" }))) return;
    try {
      await adminEndpoints.deleteDepartment(selectedFaculty.id, deptId);
      const r = await adminEndpoints.getFaculties();
      const updated = (r.data.faculties || []).find(f => f.id === selectedFaculty.id);
      setSelectedFaculty(updated);
      setFaculties(r.data.faculties || []);
    } catch (e) { dialog.alert(e.response?.data?.message || "Error"); }
  };

  const startEditDept = (dept) => {
    setEditingDept(dept);
    setDeptName(dept.name);
  };

  // ── Locations handlers ─────────────────────────────────────────────

  const openLocations = () => {
    setEditingLoc(null);
    setLocName("");
    setLocModal(true);
  };

  const addLocation = async () => {
  if (!locName.trim()) return;
  try {
    await adminEndpoints.createLocation({ name: locName });
    setLocName("");
    fetchLocations();
  } catch (e) { dialog.alert(e.response?.data?.message || "Error adding location"); }
};

  const startEditLoc = (loc) => {
    setEditingLoc(loc);
    setLocName(loc.name);
  };

  const saveLocation = async () => {
    if (!locName.trim()) return;
    try {
      await adminEndpoints.updateLocation(editingLoc.id, { name: locName, is_active: editingLoc.is_active });
      setEditingLoc(null);
      setLocName("");
      fetchLocations();
    } catch (e) { dialog.alert(e.response?.data?.message || "Error updating location"); }
  };

  const deleteLocation = async (loc) => {
    if (!(await dialog.confirm(`"${loc.name}" will be removed.`, { title: "Delete location?", tone: "danger", confirmText: "Delete" }))) return;
    try {
      await adminEndpoints.deleteLocation(loc.id);
      fetchLocations();
    } catch (e) { dialog.alert(e.response?.data?.message || "Error deleting location"); }
  };

  return (
    <div>
      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Faculties ({faculties.length})</h3>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="adm-btn adm-btn-gray" onClick={openLocations}>📍 Manage Locations</button>
            <button className="adm-btn adm-btn-primary" onClick={openAdd}>+ Add Faculty</button>
          </div>
        </div>
        {faculties.length === 0 ? <div className="adm-empty">No faculties</div> : (
          <table className="adm-table">
            <thead>
              <tr><th>FACULTY NAME</th><th>LOCATION</th><th>DEPARTMENTS</th><th>STATUS</th><th>ACTIONS</th></tr>
            </thead>
            <tbody>
              {faculties.map((f) => (
                <tr key={f.id}>
                  <td><strong>{f.name}</strong></td>
                  <td>{f.location || "—"}</td>
                  <td style={{ fontSize: 12, color: "var(--gray-600)" }}>
                    {Array.isArray(f.departments) && f.departments.length > 0
                      ? f.departments.map(d => d.name).join(", ")
                      : "—"}
                  </td>
                  <td>
                    <span className={`adm-badge-tag ${f.is_active ? "adm-green" : "adm-gray"}`}>
                      {f.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <div className="adm-actions-row">
                      <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(f)}>Edit</button>
                      <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => openDepts(f)}>
                        Departments ({Array.isArray(f.departments) ? f.departments.length : 0})
                      </button>
                      <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteFaculty(f)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Faculty Add/Edit Modal */}
      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>{editing ? "Edit Faculty" : "Add New Faculty"}</h4>
            <div className="adm-row">
              <label>FACULTY NAME *</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Faculty of Engineering" />
            </div>
            <div className="adm-row">
  <label>LOCATION / PREMISES</label>
  <select
    value={form.location}
    onChange={(e) => setForm({ ...form, location: e.target.value })}
  >
    <option value="">— Select Location —</option>
    {locations.filter(l => l.is_active).map((loc) => (
      <option key={loc.id} value={loc.name}>{loc.name}</option>
    ))}
  </select>
</div>
            {editing && (
              <div className="adm-row">
                <label>STATUS</label>
                <select value={form.is_active ? "active" : "inactive"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "active" })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setModal(false)}>Cancel</button>
              <button className="adm-btn adm-btn-primary" onClick={saveFaculty}>Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Departments Modal */}
      {deptModal && selectedFaculty && (
        <div className="adm-overlay" onClick={() => { setDeptModal(false); setEditingDept(null); }}>
          <div className="adm-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <h4>Departments — {selectedFaculty.name}</h4>

            {/* Add / Edit department input */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <input
                style={{ flex: 1, padding: "8px 12px", border: "1.5px solid var(--gray-200)", borderRadius: 7, fontSize: 13 }}
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="Department code e.g. ICT"
                onKeyDown={(e) => e.key === "Enter" && (editingDept ? saveDept() : addDept())}
              />
              {editingDept ? (
                <>
                  <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={saveDept}>Update</button>
                  <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => { setEditingDept(null); setDeptName(""); }}>Cancel</button>
                </>
              ) : (
                <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={addDept}>+ Add</button>
              )}
            </div>

            {/* Department list */}
            {Array.isArray(selectedFaculty.departments) && selectedFaculty.departments.length > 0 ? (
              <table className="adm-table">
                <thead><tr><th>DEPARTMENT</th><th>ACTIONS</th></tr></thead>
                <tbody>
                  {selectedFaculty.departments.map((d) => (
                    <tr key={d.id} style={{ background: editingDept?.id === d.id ? "var(--attention-bg)" : "transparent" }}>
                      <td><strong>{d.name}</strong></td>
                      <td>
                        <div className="adm-actions-row">
                          <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => startEditDept(d)}>Edit</button>
                          <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteDept(d.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="adm-empty">No departments yet. Add one above.</div>
            )}

            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => { setDeptModal(false); setEditingDept(null); }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Locations Modal */}
      {locModal && (
        <div className="adm-overlay" onClick={() => { setLocModal(false); setEditingLoc(null); }}>
          <div className="adm-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <h4>Manage Locations</h4>

            {/* Add / Edit location input */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              <input
                style={{ flex: 1, padding: "8px 12px", border: "1.5px solid var(--gray-200)", borderRadius: 7, fontSize: 13 }}
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Location name e.g. Kuliyapitiya"
                onKeyDown={(e) => e.key === "Enter" && (editingLoc ? saveLocation() : addLocation())}
              />
              {editingLoc ? (
                <>
                  <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={saveLocation}>Update</button>
                  <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => { setEditingLoc(null); setLocName(""); }}>Cancel</button>
                </>
              ) : (
                <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={addLocation}>+ Add</button>
              )}
            </div>

            {/* Location list */}
            {locations.length > 0 ? (
              <table className="adm-table">
                <thead><tr><th>LOCATION</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
                <tbody>
                  {locations.map((loc) => (
                    <tr key={loc.id} style={{ background: editingLoc?.id === loc.id ? "var(--attention-bg)" : "transparent" }}>
                      <td><strong>{loc.name}</strong></td>
                      <td>
                        <span className={`adm-badge-tag ${loc.is_active ? "adm-green" : "adm-gray"}`}>
                          {loc.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="adm-actions-row">
                          <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => startEditLoc(loc)}>Edit</button>
                          <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => deleteLocation(loc)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="adm-empty">No locations yet. Add one above.</div>
            )}

            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => { setLocModal(false); setEditingLoc(null); }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}