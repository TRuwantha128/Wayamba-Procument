import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import api from "../api/client";

export default function AdminWorkflows() {
  const [workflows, setWorkflows] = useState([]);
  const [requesters, setRequesters] = useState([]);
  const [approvers,  setApprovers]  = useState([]);
  const [modal, setModal]   = useState(false);
  const [form,  setForm]    = useState({ requester_id: "", approver_role: "", approver_id: "" });

  const APPROVER_ROLES = [
    "ICT_DIRECTOR", "VICE_CHANCELLOR", "SUPPLY_BRANCH_OFFICER",
    "MINOR_COMMITTEE_MEMBER", "MAJOR_COMMITTEE_MEMBER", "TEC_BOARD_MEMBER",
  ];

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const [wf, req] = await Promise.all([
        adminEndpoints.getWorkflows(),
        api.get("/auth/users?role=REQUESTING_OFFICER", {
          headers: { Authorization: `Bearer ${localStorage.getItem("adminToken")}` },
        }),
      ]);
      setWorkflows(wf.data.workflows || []);
      setRequesters(req.data || []);
    } catch {}
  };

  const fetchApprovers = async (role) => {
    if (!role) return;
    try {
      const token = localStorage.getItem("adminToken");
      const r = await api.get(`/auth/users?role=${role}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setApprovers(r.data || []);
    } catch { setApprovers([]); }
  };

  const openAdd = () => {
    setForm({ requester_id: "", approver_role: "", approver_id: "" });
    setApprovers([]);
    setModal(true);
  };

  const save = async () => {
    try {
      await adminEndpoints.upsertWorkflow(form);
      setModal(false); fetchAll();
    } catch (e) { alert(e.response?.data?.message || "Error"); }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this workflow route?")) return;
    try { await adminEndpoints.deleteWorkflow(id); fetchAll(); } catch {}
  };

  return (
    <div>
      <div className="adm-card" style={{ marginBottom: 14, background: "#eef2ff", border: "1px solid #c5d0f0" }}>
        <p style={{ fontSize: 13, color: "#0f3460", margin: 0 }}>
          <strong>What is Workflow Routing?</strong> When a new ICT Director or other approver joins the system,
          you can reassign which approver a specific requester's submissions go to — without changing any other logic.
          Each requester can have a custom route per approver role.
        </p>
      </div>

      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Workflow Routes ({workflows.length})</h3>
          <button className="adm-btn adm-btn-primary" onClick={openAdd}>+ Add Route</button>
        </div>
        {workflows.length === 0 ? (
          <div className="adm-empty">No custom workflow routes. Default system routing is in use.</div>
        ) : (
          <table className="adm-table">
            <thead><tr><th>REQUESTER</th><th>REQUESTER ROLE</th><th>APPROVER ROLE</th><th>ASSIGNED APPROVER</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {workflows.map((w) => (
                <tr key={w.id}>
                  <td><strong>{w.requester_name}</strong><br /><span style={{ color: "#888", fontSize: 11 }}>{w.requester_email}</span></td>
                  <td><span className="adm-badge-tag adm-blue">{w.requester_role}</span></td>
                  <td><span className="adm-badge-tag adm-yellow">{w.approver_role}</span></td>
                  <td>{w.approver_name ? <><strong>{w.approver_name}</strong><br /><span style={{ color: "#888", fontSize: 11 }}>{w.approver_email}</span></> : <span style={{ color: "#bbb" }}>No specific approver</span>}</td>
                  <td><button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => del(w.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>Add / Update Workflow Route</h4>
            <div className="adm-row"><label>REQUESTER *</label>
              <select value={form.requester_id} onChange={(e) => setForm({ ...form, requester_id: e.target.value })}>
                <option value="">Select requester...</option>
                {requesters.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>)}
              </select>
            </div>
            <div className="adm-row"><label>APPROVER ROLE *</label>
              <select value={form.approver_role} onChange={(e) => { setForm({ ...form, approver_role: e.target.value, approver_id: "" }); fetchApprovers(e.target.value); }}>
                <option value="">Select approver role...</option>
                {APPROVER_ROLES.map((r) => <option key={r} value={r}>{r.replace(/_/g, " ")}</option>)}
              </select>
            </div>
            <div className="adm-row"><label>SPECIFIC APPROVER (optional — leave blank for any)</label>
              <select value={form.approver_id} onChange={(e) => setForm({ ...form, approver_id: e.target.value })}>
                <option value="">Any available approver</option>
                {approvers.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>)}
              </select>
            </div>
            <div className="adm-modal-actions">
              <button className="adm-btn adm-btn-gray" onClick={() => setModal(false)}>Cancel</button>
              <button className="adm-btn adm-btn-primary" onClick={save}>Save Route</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
