import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

export default function AdminWorkflows() {
  const [workflows, setWorkflows] = useState([]);
  const [accounts,  setAccounts]  = useState([]);
  const [itemTypes, setItemTypes] = useState([]);
  const [configs,   setConfigs]   = useState([]);
  const [modal,     setModal]     = useState(false);
  const [editing,   setEditing]   = useState(null);
  const [form, setForm] = useState({
    requester_id: "",
    item_type: "",
    steps: [""], // array of approver_id, one per step
    pr_starting_number: "",
    reuse_config_id: "",
  });
  const [changingSeries, setChangingSeries] = useState(false);

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const acc = await adminEndpoints.getAccounts();
      setAccounts(acc.data.accounts || []);
    } catch {}
    try {
      const wf = await adminEndpoints.getCustomWorkflows();
      setWorkflows(wf.data.workflows || []);
    } catch {}
    try {
      const it = await adminEndpoints.getItemTypes();
      setItemTypes((it.data.types || []).filter((t) => t.is_active));
    } catch {}
    try {
      const cfg = await adminEndpoints.getRequestNumberConfigs();
      setConfigs(cfg.data.configs || []);
    } catch {}
  };

  // Series that already exists for this exact requester + item type
  const existingConfigFor = (requesterId, itemType) =>
    configs.find(
      (c) => String(c.requester_id) === String(requesterId) && c.item_type === itemType
    );

  // Other series this requester already has under a different item type —
  // offered as "reuse this series" options instead of forcing a shared one
  const otherConfigsFor = (requesterId, itemType) =>
    configs.filter(
      (c) => String(c.requester_id) === String(requesterId) && c.item_type !== itemType
    );

  const openAdd = () => {
    setEditing(null);
    setForm({
      requester_id: "",
      item_type: "",
      steps: [""],
      pr_starting_number: "",
      reuse_config_id: "",
    });
    setChangingSeries(false);
    setModal(true);
  };

  const openEdit = (w) => {
    setEditing(w);
    setForm({
      requester_id: String(w.requester_id),
      item_type: w.item_type,
      steps: w.steps.map((s) => String(s.approver_id)),
      pr_starting_number: "",
      reuse_config_id: "",
    });
    setChangingSeries(false);
    setModal(true);
  };

  const setStep = (index, value) => {
    setForm((f) => {
      const steps = [...f.steps];
      steps[index] = value;
      return { ...f, steps };
    });
  };

  const addStep = () => {
    setForm((f) => ({ ...f, steps: [...f.steps, ""] }));
  };

  const removeStep = (index) => {
    setForm((f) => ({ ...f, steps: f.steps.filter((_, i) => i !== index) }));
  };

  const save = async () => {
    const approver_ids = form.steps.filter((s) => s).map((s) => Number(s));
if (!form.requester_id || !form.item_type || approver_ids.length === 0) {
  alert("Requester, item type, and at least one step are required");
  return;
}
if (new Set(approver_ids).size !== approver_ids.length) {
  alert("Each approval step must use a different account");
  return;
}

    const hasOwnSeries = existingConfigFor(form.requester_id, form.item_type);
    const alternatives = otherConfigsFor(form.requester_id, form.item_type);
    const needsSeriesInput = !hasOwnSeries || changingSeries;

    if (form.requester_id && needsSeriesInput) {
      // Must either pick a series to reuse, or type a starting number for a new one
      if (!form.reuse_config_id && !form.pr_starting_number) {
        if (alternatives.length > 0) {
          alert("Choose an existing series to reuse, or enter a new starting purchase request number (e.g. VC-001)");
        } else {
          alert("Enter a starting purchase request number for this requester (e.g. VC-001)");
        }
        return;
      }
    }

    try {
      await adminEndpoints.saveCustomWorkflow({
        requester_id: Number(form.requester_id),
        item_type: form.item_type,
        approver_ids,
      });

      if (form.requester_id && needsSeriesInput) {
        try {
          await adminEndpoints.saveRequestNumberConfig({
            starting_number: form.pr_starting_number || null,
            requester_id: Number(form.requester_id),
            item_type: form.item_type,
            reuse_config_id: form.reuse_config_id || null,
          });
        } catch (e) {
          alert("Route saved, but PR number series failed: " + (e.response?.data?.message || "Error"));
        }
      }

      setModal(false);
      fetchAll();
    } catch (e) {
      alert(e.response?.data?.message || "Error");
    }
  };

  const del = async (id) => {
    if (!window.confirm("Delete this workflow?")) return;
    try {
      await adminEndpoints.deleteCustomWorkflow(id);
      fetchAll();
    } catch {}
  };

  return (
    <div>
      <div className="adm-card" style={{ marginBottom: 14, background: "#eef2ff", border: "1px solid #c5d0f0" }}>
        <p style={{ fontSize: 13, color: "#0f3460", margin: 0 }}>
          <strong>What is Workflow Routing?</strong> Build a custom step-by-step approval chain for a specific
          requester and item type. Any account can be picked at any step. The chain always continues into the normal
          approval flow and ends at Supply Branch — only the steps before that are customized here.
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
            <thead>
              <tr>
                <th>REQUESTER</th>
                <th>ITEM TYPE</th>
                <th>APPROVAL CHAIN</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {workflows.map((w) => (
                <tr key={w.id}>
                  <td>
                    <strong>{w.requester_name}</strong><br />
                    <span style={{ color: "#888", fontSize: 11 }}>{w.requester_email}</span>
                  </td>
                  <td><span className="adm-badge-tag adm-yellow">{w.item_type}</span></td>
                  <td>
                    {w.steps.map((s, i) => (
                      <span key={s.approver_id} style={{ marginRight: 6 }}>
                        <span className="adm-badge-tag adm-blue">
                          {i + 1}. {s.approver_name}
                        </span>
                        {i < w.steps.length - 1 ? " →" : ""}
                      </span>
                    ))}
                    <span style={{ color: "#888" }}> → Supply Branch</span>
                  </td>
                  <td>
                    <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(w)}>Edit</button>{" "}
                    <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => del(w.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <div className="adm-overlay" onClick={() => setModal(false)}>
          <div className="adm-modal" onClick={(e) => e.stopPropagation()}>
            <h4>{editing ? "Edit Workflow Route" : "Add Workflow Route"}</h4>

            <div className="adm-row">
              <label>REQUESTER *</label>
              <select
                value={form.requester_id}
                onChange={(e) => setForm({ ...form, requester_id: e.target.value, reuse_config_id: "" })}
                disabled={!!editing}
              >
                <option value="">Select requester...</option>
                {accounts.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>
                ))}
              </select>
            </div>

            <div className="adm-row">
              <label>ITEM TYPE *</label>
              <select
                value={form.item_type}
                onChange={(e) => setForm({ ...form, item_type: e.target.value, reuse_config_id: "" })}
                disabled={!!editing}
              >
                <option value="">Select item type...</option>
                {itemTypes.map((t) => (
                  <option key={t.type_key} value={t.type_key}>{t.display_name}</option>
                ))}
              </select>
            </div>

            {form.requester_id && form.item_type && (
              <div className="adm-row">
                <label>PURCHASE REQUEST NUMBER SERIES *</label>

                {existingConfigFor(form.requester_id, form.item_type) && !changingSeries ? (
                  <>
                    <p style={{ fontSize: 13, color: "#333" }}>
                      This requester already has a series for <strong>{form.item_type}</strong>:{" "}
                      <strong>{existingConfigFor(form.requester_id, form.item_type).faculty_code}-XXX</strong>.
                      It will keep incrementing automatically — no need to set it again.
                    </p>
                    <button
                      type="button"
                      className="adm-btn adm-btn-gray adm-btn-sm"
                      onClick={() => setChangingSeries(true)}
                    >
                      Change Series
                    </button>
                  </>
                ) : otherConfigsFor(form.requester_id, form.item_type).length > 0 ? (
                  <>
                    <p style={{ fontSize: 12, color: "#666", marginBottom: 6 }}>
                      {changingSeries
                        ? <>Set a new series for <strong>{form.item_type}</strong>, or reuse one of this requester's other series.</>
                        : <>This requester already has other series. Reuse one, or create a brand new series for {form.item_type}.</>}
                    </p>
                    <select
                      value={form.reuse_config_id}
                      onChange={(e) => setForm({ ...form, reuse_config_id: e.target.value, pr_starting_number: "" })}
                      style={{ marginBottom: 8 }}
                    >
                      <option value="">-- Create a new series instead --</option>
                      {otherConfigsFor(form.requester_id, form.item_type).map((c) => (
                        <option key={c.id} value={c.id}>
                          Reuse {c.faculty_code}-XXX (currently used for {c.item_type})
                        </option>
                      ))}
                    </select>
                    {!form.reuse_config_id && (
                      <input
                        placeholder="e.g. VC-001, REGISTRAR-001, FAS-CMIS-001"
                        value={form.pr_starting_number}
                        onChange={(e) => setForm({ ...form, pr_starting_number: e.target.value })}
                      />
                    )}
                    {changingSeries && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-gray adm-btn-sm"
                          onClick={() => {
                            setChangingSeries(false);
                            setForm({ ...form, pr_starting_number: "", reuse_config_id: "" });
                          }}
                        >
                          Cancel Change
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <input
                      placeholder="e.g. VC-001, REGISTRAR-001, FAS-CMIS-001"
                      value={form.pr_starting_number}
                      onChange={(e) => setForm({ ...form, pr_starting_number: e.target.value })}
                    />
                    {changingSeries && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-gray adm-btn-sm"
                          onClick={() => {
                            setChangingSeries(false);
                            setForm({ ...form, pr_starting_number: "", reuse_config_id: "" });
                          }}
                        >
                          Cancel Change
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="adm-row">
              <label>APPROVAL STEPS * (in order)</label>
              {form.steps.map((stepValue, index) => (
                <div key={index} style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "center" }}>
                  <span style={{ minWidth: 20 }}>{index + 1}.</span>
                  <select
                    value={stepValue}
                    onChange={(e) => setStep(index, e.target.value)}
                    style={{ flex: 1 }}
                  >
                    <option value="">Select account...</option>
                    {accounts.map((u) => (
                      <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>
                    ))}
                  </select>
                  {form.steps.length > 1 && (
                    <button
                      type="button"
                      className="adm-btn adm-btn-danger adm-btn-sm"
                      onClick={() => removeStep(index)}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <button type="button" className="adm-btn adm-btn-gray adm-btn-sm" onClick={addStep}>
                + Add Step
              </button>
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