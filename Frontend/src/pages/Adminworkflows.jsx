import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";
import { dialog } from "../utils/dialog";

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
    procurement_method: "",   // "" = applies to any track
    max_cost: "",             // "" = no ceiling
  });
  const [changingSeries, setChangingSeries] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const acc = await adminEndpoints.getAccounts();
      setAccounts(acc.data.accounts || []);
      setLoadError("");
    } catch (err) {
      // Swallowing this silently just shows empty dropdowns with no
      // explanation, which is very hard to diagnose from the screen.
      setLoadError(
        err.response?.data?.message || "Could not load accounts. Check the server is running."
      );
    }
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
  // A workflow route describes how one requester's requests travel, so the
  // requester list is limited to accounts whose role can actually submit.
  const submitters = accounts.filter((u) =>
    (u.permissions || []).map((x) => String(x).toUpperCase()).includes("SUBMIT_REQUESTS")
  );
  // If no role reports the permission (roles not configured, or an older
  // server that doesn't return permissions), show every account rather
  // than an empty dropdown that looks broken.
  const requesterAccounts = submitters.length > 0 ? submitters : accounts;

  // A requester has exactly one urgent path, covering every item type,
  // so the item type selector is not used for urgent routes.
  const isUrgentRoute = form.procurement_method === "URGENT_SQ";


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
      procurement_method: "",
      max_cost: "",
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
      procurement_method: w.procurement_method || "",
      max_cost: w.max_cost ?? "",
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
    if (saving) return;
    const approver_ids = form.steps.filter((s) => s).map((s) => Number(s));
if (!form.requester_id || (!isUrgentRoute && !form.item_type) || (!isUrgentRoute && approver_ids.length === 0)) {
  dialog.alert(isUrgentRoute
    ? "Requester is required"
    : "Requester, item type, and at least one step are required");
  return;
}
if (new Set(approver_ids).size !== approver_ids.length) {
  dialog.alert("Each approval step must use a different account");
  return;
}

    const hasOwnSeries = existingConfigFor(form.requester_id, form.item_type);
    const alternatives = otherConfigsFor(form.requester_id, form.item_type);
    const needsSeriesInput = !hasOwnSeries || changingSeries;

    // Urgent routes reuse whatever numbering the requester already has —
    // they are not a separate series, and there is no item type to key one to.
    if (!isUrgentRoute && form.requester_id && needsSeriesInput) {
      // Must either pick a series to reuse, or type a starting number for a new one
      if (!form.reuse_config_id && !form.pr_starting_number) {
        if (alternatives.length > 0) {
          dialog.alert("Choose an existing series to reuse, or enter a new starting purchase request number (e.g. VC-001)");
        } else {
          dialog.alert("Enter a starting purchase request number for this requester (e.g. VC-001)");
        }
        return;
      }
    }

    setSaving(true);
    try {
      await adminEndpoints.saveCustomWorkflow({
        requester_id: Number(form.requester_id),
        item_type: isUrgentRoute ? null : form.item_type,
        approver_ids,
        procurement_method: form.procurement_method || null,
        max_cost: form.max_cost === "" ? null : Number(form.max_cost),
        // Every route hands over to Supply Branch, which records the
        // procurement and raises the PO. Kept as a column for future use,
        // but not a choice an administrator can get wrong here.
        terminal_stage: "SUPPLY_BRANCH",
        // A conditioned route must outrank the requester's catch-all,
        // otherwise the broader route would win on id order.
        priority: form.procurement_method ? 10 : 0,
      });

      if (!isUrgentRoute && form.requester_id && needsSeriesInput) {
        try {
          await adminEndpoints.saveRequestNumberConfig({
            starting_number: form.pr_starting_number || null,
            requester_id: Number(form.requester_id),
            item_type: form.item_type,
            reuse_config_id: form.reuse_config_id || null,
          });
        } catch (e) {
          dialog.alert("Route saved, but PR number series failed: " + (e.response?.data?.message || "Error"));
        }
      }

      setModal(false);
      fetchAll();
    } catch (e) {
      dialog.alert(e.response?.data?.message || "Error");
    } finally {
      setSaving(false);
    }
  };

  const del = async (id) => {
    if (!(await dialog.confirm("This approval route will be removed for the requester.", { title: "Delete workflow?", tone: "danger", confirmText: "Delete" }))) return;
    try {
      await adminEndpoints.deleteCustomWorkflow(id);
      fetchAll();
    } catch {}
  };

  return (
    <div>
      <div className="adm-card" style={{ marginBottom: 14, background: "var(--attention-bg)", border: "1px solid var(--info-border)" }}>
        <p style={{ fontSize: 13, color: "var(--navy-700)", margin: 0 }}>
          <strong>What is Workflow Routing?</strong> Build a custom step-by-step approval chain for a specific
          requester and item type. Any account can be picked at any step. The chain always continues into the normal
          approval flow and ends at Supply Branch — only the steps before that are customized here.
        </p>
      </div>

      {loadError && (
        <div className="adm-setting-msg error" style={{ marginBottom: 12 }}>
          {loadError}
        </div>
      )}

      <div className="adm-card">
        <div className="adm-panel-header">
          <h3>Workflow Routes ({workflows.length})</h3>
          <button className="adm-btn adm-btn-primary" onClick={openAdd}>+ Add Route</button>
        </div>
        {workflows.length === 0 ? (
          <div className="adm-empty">No custom workflow routes. Default system routing is in use.</div>
        ) : (
          <div className="wfr-list">
            {[...workflows]
              .sort((a, b) => {
                // Urgent routes are the exceptions an admin looks for, so they
                // sort to the top rather than being buried among the rest.
                const ua = a.procurement_method === "URGENT_SQ" ? 0 : 1;
                const ub = b.procurement_method === "URGENT_SQ" ? 0 : 1;
                if (ua !== ub) return ua - ub;
                return (a.requester_name || "").localeCompare(b.requester_name || "");
              })
              .map((w) => {
                const urgent = w.procurement_method === "URGENT_SQ";
                return (
                  <div className={`wfr-card${urgent ? " is-urgent" : ""}`} key={w.id}>
                    <div className="wfr-top">
                      <div className="wfr-who">
                        <span className="wfr-name">{w.requester_name}</span>
                        <span className="wfr-email">{w.requester_email}</span>
                      </div>

                      <div className="wfr-tags">
                        {urgent ? (
                          <span className="wfr-tag urgent">
                            Urgent · Single Quotation
                            {w.max_cost != null && (
                              <em> up to Rs.{Number(w.max_cost).toLocaleString()}</em>
                            )}
                          </span>
                        ) : w.procurement_method === "STANDARD" ? (
                          <span className="wfr-tag standard">Standard</span>
                        ) : (
                          <span className="wfr-tag any">Any track</span>
                        )}
                        <span className="wfr-tag type">
                          {w.item_type || "All item types"}
                        </span>
                      </div>

                      <div className="wfr-actions">
                        <button className="adm-btn adm-btn-gray adm-btn-sm" onClick={() => openEdit(w)}>Edit</button>
                        <button className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => del(w.id)}>Delete</button>
                      </div>
                    </div>

                    {/* The chain is the point of the row, so it gets its own
                        full-width line and can wrap without squeezing anything. */}
                    <div className="wfr-chain">
                      <span className="wfr-node start">Requester</span>
                      {urgent && w.steps.length === 0 && (
                        <span className="wfr-seg">
                          <span className="wfr-arrow">→</span>
                          <span className="wfr-node">No approval — approved on submit</span>
                        </span>
                      )}
                      {w.steps.map((step, i) => (
                        <span className="wfr-seg" key={step.approver_id}>
                          <span className="wfr-arrow">→</span>
                          <span className="wfr-node">
                            <span className="wfr-step-no">{i + 1}</span>
                            {step.approver_name}
                          </span>
                        </span>
                      ))}
                      <span className="wfr-seg">
                        <span className="wfr-arrow">→</span>
                        <span className="wfr-node end">Supply Branch</span>
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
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
                {requesterAccounts.map((u) => (
                  <option key={u.id} value={u.id}>{u.full_name} ({u.email})</option>
                ))}
              </select>
            </div>

            <div className="adm-row">
              <label>ITEM TYPE {isUrgentRoute ? "" : "*"}</label>
              <select
                value={isUrgentRoute ? "" : form.item_type}
                onChange={(e) => setForm({ ...form, item_type: e.target.value, reuse_config_id: "" })}
                disabled={!!editing || isUrgentRoute}
              >
                <option value="">
                  {isUrgentRoute ? "All item types" : "Select item type..."}
                </option>
                {itemTypes.map((t) => (
                  <option key={t.type_key} value={t.type_key}>{t.display_name}</option>
                ))}
              </select>
              {isUrgentRoute && (
                <p className="adm-hint">
                  An urgent route applies to every item type. Only standard
                  routes are split into IT and Non-IT.
                </p>
              )}
            </div>

            {/* Conditions. Blank means "applies to anything", so an existing
                catch-all route keeps working untouched while a narrower
                urgent route can be added alongside it. */}
            <div className="adm-row">
              <label>PROCUREMENT TRACK</label>
              <select
                value={form.procurement_method}
                onChange={(e) => setForm({ ...form, procurement_method: e.target.value })}
              >
                <option value="">Any track (default route)</option>
                <option value="STANDARD">Standard only</option>
                <option value="URGENT_SQ">Urgent — Single Quotation</option>
              </select>
              {isUrgentRoute && (
                <p className="adm-hint">
                  One urgent route per requester, used for every item type
                  and taking priority over their standard route.
                </p>
              )}
            </div>

            {form.procurement_method === "URGENT_SQ" && (
              <div className="adm-row">
                <label>MAXIMUM TOTAL COST (LKR)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 200000 — leave blank for no limit"
                  value={form.max_cost}
                  onChange={(e) => setForm({ ...form, max_cost: e.target.value })}
                />
                <p className="adm-hint">
                  This route is only used when the request total is at or below
                  this amount. Above it, the requester’s other route applies.
                </p>
              </div>
            )}


            {form.requester_id && form.item_type && (
              <div className="adm-row">
                <label>PURCHASE REQUEST NUMBER SERIES *</label>

                {existingConfigFor(form.requester_id, form.item_type) && !changingSeries ? (
                  <>
                    <p style={{ fontSize: 13, color: "var(--gray-800)" }}>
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
                    <p style={{ fontSize: 12, color: "var(--gray-600)", marginBottom: 6 }}>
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
              <label>APPROVAL STEPS {isUrgentRoute ? "" : "*"} (in order)</label>
              {isUrgentRoute && (
                <p className="adm-hint">
                  Leave the steps empty if this requester needs no approval for urgent
                  requests: the request is approved as soon as it is submitted.
                </p>
              )}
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
              <button className="adm-btn adm-btn-primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save Route"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}