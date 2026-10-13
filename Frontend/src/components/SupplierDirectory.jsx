import { useMemo, useState } from "react";
import {
  Building2, Plus, X, Search, Pencil, Ban, RotateCcw, Mail, Phone,
  MessageCircle, MapPin, StickyNote, Loader2, Tag, Layers, CheckCircle2, CircleSlash, Trash2, Check,
} from "lucide-react";
import Alert from "./Alert";
import "./MemberDirectory.css";
import "./SupplierDirectory.css";

const EMPTY = {
  name: "",
  email: "",
  mobileNo: "",
  whatsappNo: "",
  category: "",
  address: "",
  notes: "",
};

const CATEGORY_TONES = {
  "IT Equipment": "blue",
  "Electrical Equipment": "amber",
  "Laboratory Equipment": "teal",
  "Furniture": "violet",
  "Office Equipment": "indigo",
};

const AVATAR_TONES = ["blue", "violet", "teal", "amber", "rose", "indigo", "green"];
const avatarTone = (name) => {
  let h = 0;
  for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
};

const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

export default function SupplierDirectory({
  suppliers,
  categories,
  loading,
  error,
  success,
  onDismissError,
  onDismissSuccess,
  onCreate,
  onUpdate,
  onDeactivate,
  onReactivate,
  onDelete,
  onFilterCategory,
  categoryList = [],
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
}) {
  const [panel, setPanel] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("");
  const [catOpen, setCatOpen] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [catEditId, setCatEditId] = useState(null);
  const [catEditName, setCatEditName] = useState("");
  const [catBusy, setCatBusy] = useState(false);

  const addCategory = async (e) => {
    e.preventDefault();
    if (!newCat.trim()) return;
    setCatBusy(true);
    const ok = await onAddCategory(newCat.trim());
    setCatBusy(false);
    if (ok) setNewCat("");
  };

  const saveCategory = async (c) => {
    if (!catEditName.trim()) return;
    setCatBusy(true);
    const ok = await onRenameCategory(c, catEditName.trim());
    setCatBusy(false);
    if (ok) {
      if (category === c.name) setCategory(catEditName.trim());
      setCatEditId(null);
    }
  };

  const removeCategory = async (c) => {
    setCatBusy(true);
    const ok = await onDeleteCategory(c);
    setCatBusy(false);
    if (ok && category === c.name) pickCategory("");
  };

  const isActive = (s) => s.is_active !== false;

  const stats = useMemo(() => ({
    total: suppliers.length,
    active: suppliers.filter(isActive).length,
    inactive: suppliers.filter((s) => !isActive(s)).length,
    categories: new Set(suppliers.filter(isActive).map((s) => s.category).filter(Boolean)).size,
  }), [suppliers]);

  const visible = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [s.name, s.email, s.mobile_no, s.whatsapp_no, s.address, s.category]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    const matchesStatus = status === "all" || (status === "active" ? isActive(s) : !isActive(s));
    return matchesSearch && matchesStatus;
  });

  const pickCategory = (value) => {
    setCategory(value);
    onFilterCategory(value);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setTouched(false);
    setPanel("create");
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name || "",
      email: s.email || "",
      mobileNo: s.mobile_no || "",
      whatsappNo: s.whatsapp_no || "",
      category: s.category || "",
      address: s.address || "",
      notes: s.notes || "",
    });
    setTouched(false);
    setPanel("edit");
  };

  const close = () => {
    setPanel(null);
    setEditing(null);
    setForm(EMPTY);
  };

  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const valid = form.name.trim() && emailOk && form.category;

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    const payload = { ...form, name: form.name.trim(), email: form.email.trim() };
    const ok = panel === "create" ? await onCreate(payload) : await onUpdate(editing, payload);
    setSaving(false);
    if (ok) close();
  };

  return (
    <div className="md-wrap">
      {error && <Alert type="error" onClose={onDismissError}>{error}</Alert>}
      {success && <Alert type="success" onClose={onDismissSuccess}>{success}</Alert>}

      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><Building2 size={22} /></div>
          <div>
            <h2>Suppliers</h2>
            <p>Registered suppliers invited to quote for procurement jobs</p>
          </div>
        </div>
        {!panel && (
          <div style={{ display: "flex", gap: 8 }}>
            {onAddCategory && (
              <button type="button" className="md-btn md-btn-ghost" onClick={() => setCatOpen((v) => !v)}>
                <Layers size={16} /> Categories
              </button>
            )}
            <button type="button" className="md-btn md-btn-primary" onClick={openCreate}>
              <Plus size={16} /> Register supplier
            </button>
          </div>
        )}
      </div>

      <div className="md-stats">
        <button type="button" className={`md-stat accent-blue ${status === "all" ? "active" : ""}`} onClick={() => setStatus("all")}>
          <span className="md-stat-icon"><Building2 size={19} /></span>
          <span><strong>{stats.total}</strong><small>Total</small></span>
        </button>
        <button type="button" className={`md-stat accent-green ${status === "active" ? "active" : ""}`} onClick={() => setStatus("active")}>
          <span className="md-stat-icon"><CheckCircle2 size={19} /></span>
          <span><strong>{stats.active}</strong><small>Active</small></span>
        </button>
        <button type="button" className={`md-stat accent-slate ${status === "inactive" ? "active" : ""}`} onClick={() => setStatus("inactive")}>
          <span className="md-stat-icon"><CircleSlash size={19} /></span>
          <span><strong>{stats.inactive}</strong><small>Inactive</small></span>
        </button>
        <div className="md-stat accent-violet">
          <span className="md-stat-icon"><Layers size={19} /></span>
          <span><strong>{stats.categories}</strong><small>Categories covered</small></span>
        </div>
      </div>

      {catOpen && !panel && (
        <div className="md-panel">
          <div className="md-panel-head">
            <div>
              <h3>Supplier categories</h3>
              <p>New categories appear in every supplier and job category list</p>
            </div>
            <button type="button" className="md-close" onClick={() => { setCatOpen(false); setCatEditId(null); }} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="md-form">
            <form onSubmit={addCategory} style={{ display: "flex", gap: 8 }}>
              <div className="md-input-wrap" style={{ flex: 1 }}>
                <Tag size={15} className="md-input-icon" />
                <input
                  className="md-input"
                  placeholder="New category name e.g. Medical Equipment"
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                />
              </div>
              <button type="submit" className="md-btn md-btn-primary" disabled={catBusy || !newCat.trim()}>
                <Plus size={15} /> Add
              </button>
            </form>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Suppliers</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryList.map((c) => (
                    <tr key={c.id} className="md-row is-active">
                      <td>
                        {catEditId === c.id ? (
                          <input
                            className="md-input no-icon"
                            value={catEditName}
                            onChange={(e) => setCatEditName(e.target.value)}
                            autoFocus
                          />
                        ) : (
                          <span className={`md-tag md-t-${CATEGORY_TONES[c.name] || "slate"}`}><Tag size={12} /> {c.name}</span>
                        )}
                      </td>
                      <td>{c.supplier_count ?? 0}</td>
                      <td>
                        <div className="md-actions">
                          {catEditId === c.id ? (
                            <>
                              <button type="button" className="md-icon-btn ok" title="Save" disabled={catBusy} onClick={() => saveCategory(c)}><Check size={15} /></button>
                              <button type="button" className="md-icon-btn" title="Cancel" onClick={() => setCatEditId(null)}><X size={15} /></button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="md-icon-btn edit" title="Rename" onClick={() => { setCatEditId(c.id); setCatEditName(c.name); }}><Pencil size={15} /></button>
                              <button type="button" className="md-icon-btn danger" title="Delete" disabled={catBusy} onClick={() => removeCategory(c)}><Trash2 size={15} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {panel && (
        <form className="md-panel" onSubmit={submit} noValidate>
          <div className="md-panel-head">
            <div>
              <h3>{panel === "create" ? "Register new supplier" : `Edit — ${editing?.name}`}</h3>
              <p>{panel === "create" ? "Fields marked * are required" : editing?.email}</p>
            </div>
            <button type="button" className="md-close" onClick={close} aria-label="Close"><X size={16} /></button>
          </div>

          <div className="md-form">
            <div>
              <div className="md-section-title"><Building2 size={13} /> Supplier</div>
              <div className="md-grid">
                <div className="md-field">
                  <label>Supplier name <em>*</em></label>
                  <div className="md-input-wrap">
                    <Building2 size={15} className="md-input-icon" />
                    <input
                      className={`md-input ${touched && !form.name.trim() ? "invalid" : ""}`}
                      placeholder="e.g. Digital Matrix Ltd"
                      value={form.name}
                      onChange={set("name")}
                      autoComplete="off"
                    />
                  </div>
                  {touched && !form.name.trim() && <span className="md-error-text">Supplier name is required</span>}
                </div>
                <div className="md-field">
                  <label>Email <em>*</em></label>
                  <div className="md-input-wrap">
                    <Mail size={15} className="md-input-icon" />
                    <input
                      type="email"
                      className={`md-input ${touched && !emailOk ? "invalid" : ""}`}
                      placeholder="sales@supplier.com"
                      value={form.email}
                      onChange={set("email")}
                      autoComplete="off"
                    />
                  </div>
                  {touched && !emailOk && <span className="md-error-text">Enter a valid email address</span>}
                </div>
                <div className="md-field">
                  <label>Category <em>*</em></label>
                  <select
                    className="md-select"
                    value={form.category}
                    onChange={set("category")}
                  >
                    <option value="">Select category…</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  {touched && !form.category && <span className="md-error-text">Choose a category</span>}
                </div>
              </div>
            </div>

            <div>
              <div className="md-section-title"><Phone size={13} /> Contact</div>
              <div className="md-grid">
                <div className="md-field">
                  <label>Mobile</label>
                  <div className="md-input-wrap">
                    <Phone size={15} className="md-input-icon" />
                    <input className="md-input" placeholder="+94 77 123 4567" value={form.mobileNo} onChange={set("mobileNo")} />
                  </div>
                </div>
                <div className="md-field">
                  <label>WhatsApp</label>
                  <div className="md-input-wrap">
                    <MessageCircle size={15} className="md-input-icon" />
                    <input className="md-input" placeholder="+94 77 123 4567" value={form.whatsappNo} onChange={set("whatsappNo")} />
                  </div>
                </div>
                <div className="md-field">
                  <label>Address</label>
                  <div className="md-input-wrap">
                    <MapPin size={15} className="md-input-icon" />
                    <input className="md-input" placeholder="No. 12, Main Street, Colombo" value={form.address} onChange={set("address")} />
                  </div>
                </div>
                <div className="md-field" style={{ gridColumn: "1 / -1" }}>
                  <label>Notes</label>
                  <div className="md-input-wrap">
                    <StickyNote size={15} className="md-input-icon" />
                    <input className="md-input" placeholder="Anything worth remembering about this supplier" value={form.notes} onChange={set("notes")} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="md-form-actions">
            <button type="button" className="md-btn md-btn-ghost" onClick={close} disabled={saving}>Cancel</button>
            <button type="submit" className="md-btn md-btn-primary" disabled={saving}>
              {saving ? <Loader2 size={15} className="md-spin" /> : panel === "create" ? <Plus size={15} /> : <Pencil size={15} />}
              {saving ? "Saving…" : panel === "create" ? "Register supplier" : "Save changes"}
            </button>
          </div>
        </form>
      )}

      <div className="md-card">
        <div className="md-toolbar">
          <div className="md-search">
            <Search size={15} className="md-input-icon" />
            <input
              className="md-input"
              placeholder="Search name, email, phone, address…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="md-chips">
            {[["all", "All"], ["active", "Active"], ["inactive", "Inactive"]].map(([k, l]) => (
              <button key={k} type="button" className={`md-chip ${status === k ? "active" : ""}`} onClick={() => setStatus(k)}>{l}</button>
            ))}
            <span style={{ width: 8 }} />
            <button type="button" className={`md-chip ${!category ? "active" : ""}`} onClick={() => pickCategory("")}>All categories</button>
            {categories.map((c) => (
              <button key={c} type="button" className={`md-chip ${category === c ? "active" : ""}`} onClick={() => pickCategory(c)}>{c}</button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div>
        ) : visible.length === 0 ? (
          <div className="md-empty">
            <Building2 size={30} color="var(--gray-400)" />
            <strong>{suppliers.length === 0 ? "No suppliers registered yet" : "No matches"}</strong>
            {suppliers.length === 0 && <span>Use “Register supplier” to add the first one.</span>}
          </div>
        ) : (
          <div className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Category</th>
                  <th>Contact</th>
                  <th>Address</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => (
                  <tr key={s.id} className={`md-row ${isActive(s) ? "is-active" : "is-gray"}`}>
                    <td>
                      <div className="md-person">
                        <div className={`md-avatar md-t-${avatarTone(s.name)}`}>{initials(s.name)}</div>
                        <div>
                          <strong>{s.name}</strong>
                          <span>{s.email}</span>
                          {s.notes && <span className="md-person-note">{s.notes}</span>}
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`md-tag md-t-${CATEGORY_TONES[s.category] || "slate"}`}>
                        <Tag size={12} /> {s.category || "—"}
                      </span>
                    </td>
                    <td>
                      <div className="sd-contact">
                        <span><Phone size={12} /> {s.mobile_no || "—"}</span>
                        <span className={s.whatsapp_no ? "sd-wa" : ""}>
                          <MessageCircle size={12} /> {s.whatsapp_no || "No WhatsApp"}
                        </span>
                      </div>
                    </td>
                    <td className="sd-address">{s.address || <span className="md-muted">—</span>}</td>
                    <td>
                      <span className={`md-status ${isActive(s) ? "green" : "gray"}`}>
                        {isActive(s) ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="md-actions">
                        <button type="button" className="md-icon-btn edit" title="Edit" onClick={() => openEdit(s)}>
                          <Pencil size={15} />
                        </button>
                        {isActive(s) ? (
                          <button type="button" className="md-icon-btn warn" title="Deactivate" onClick={() => onDeactivate(s)}>
                            <Ban size={15} />
                          </button>
                        ) : (
                          <button type="button" className="md-icon-btn ok" title="Reactivate" onClick={() => onReactivate(s)}>
                            <RotateCcw size={15} />
                          </button>
                        )}
                        {onDelete && (
                          <button type="button" className="md-icon-btn danger" title="Delete" onClick={() => onDelete(s)}>
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
