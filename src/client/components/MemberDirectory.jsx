import { useMemo, useState } from "react";
import {
  UserPlus, X, Search, Pencil, Ban, RotateCcw, Trash2, Mail, User, KeyRound, Eye, EyeOff,
  Wand2, Briefcase, Building2, Info, Loader2, Users, UserCheck, UserX, Layers, Cpu, Wrench, FlaskConical,
  HeartPulse, Building, Landmark, Tag, CheckCircle2, Check, Plus,
} from "lucide-react";
import Alert from "./Alert";
import SpecializationPicker from "./SpecializationPicker";
import { specializationGroup, SPECIALIZATION_GROUPS, OTHER_GROUP } from "../utils/specializations";
import "./MemberDirectory.css";

const EMPTY = { fullName: "", email: "", password: "", specialization: "", designation: "", department: "", memberType: "" };

const GROUP_ICONS = { ict: Cpu, eng: Wrench, sci: FlaskConical, med: HeartPulse, office: Building, admin: Landmark };
const AVATAR_TONES = ["blue", "violet", "teal", "amber", "rose", "indigo", "green"];
const avatarTone = (name) => {
  let h = 0;
  for (const ch of String(name || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
};

function SpecTag({ value, groups }) {
  if (!value) return <span className="md-muted">—</span>;
  const g = specializationGroup(value, groups);
  const GIcon = g ? GROUP_ICONS[g.key] || Tag : Tag;
  return (
    <span className={`md-spec md-t-${g?.tone || "slate"}`} title={g ? g.label : "Custom specialization"}>
      <GIcon size={12} /> {value}
    </span>
  );
}

const initials = (name) =>
  (name || "?").split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

const generatePassword = () => {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz";
  const digits = "23456789";
  const all = letters + digits;
  const pick = (set) => set[Math.floor(Math.random() * set.length)];
  let pwd = pick(letters) + pick(digits);
  while (pwd.length < 12) pwd += pick(all);
  return pwd.split("").sort(() => Math.random() - 0.5).join("");
};

const passwordChecks = (pwd) => [
  { ok: pwd.length >= 8, label: "8+ characters" },
  { ok: /[A-Za-z]/.test(pwd), label: "a letter" },
  { ok: /[0-9]/.test(pwd), label: "a number" },
];

export default function MemberDirectory({
  icon: Icon = Users,
  title,
  subtitle,
  registerLabel = "Register member",
  formTitle,
  members,
  loading,
  error,
  success,
  onDismissError,
  onDismissSuccess,
  showProfile = true,
  types = null,
  defaultType = "",
  allowEdit = true,
  allowDeactivate = true,
  note,
  extra,
  emptyText = "No members registered yet",
  onCreate,
  onUpdate,
  onDeactivate,
  onReactivate,
  onDelete,
  specializationGroups = SPECIALIZATION_GROUPS,
  specializationGroupDefs = SPECIALIZATION_GROUPS,
  specializationList = [],
  specializationError = "",
  onAddSpecialization,
  onUpdateSpecialization,
  onDeleteSpecialization,
  onAddSpecializationGroup,
  onRenameSpecializationGroup,
  onDeleteSpecializationGroup,
}) {
  const [specOpen, setSpecOpen] = useState(false);
  const [specName, setSpecName] = useState("");
  const [specGroup, setSpecGroup] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [groupEditId, setGroupEditId] = useState(null);
  const [groupEditLabel, setGroupEditLabel] = useState("");
  const [specEditId, setSpecEditId] = useState(null);
  const [specEdit, setSpecEdit] = useState({ name: "", group: "" });
  const [specBusy, setSpecBusy] = useState(false);
  const groupChoices = [...specializationGroupDefs, OTHER_GROUP];
  const groupKeyOf = (s) => (specializationGroupDefs.some((g) => g.key === s.group_key) ? s.group_key : "other");

  const addGroup = async (e) => {
    e.preventDefault();
    if (!newGroup.trim()) return;
    setSpecBusy(true);
    const ok = await onAddSpecializationGroup(newGroup.trim());
    setSpecBusy(false);
    if (ok) setNewGroup("");
  };

  const saveGroup = async (g) => {
    if (!groupEditLabel.trim()) return;
    setSpecBusy(true);
    const ok = await onRenameSpecializationGroup(g, groupEditLabel.trim());
    setSpecBusy(false);
    if (ok) setGroupEditId(null);
  };

  const removeGroup = async (g) => {
    setSpecBusy(true);
    await onDeleteSpecializationGroup(g);
    setSpecBusy(false);
  };

  const addSpec = async (e) => {
    e.preventDefault();
    if (!specName.trim()) return;
    setSpecBusy(true);
    const ok = await onAddSpecialization(specName.trim(), specGroup || groupChoices[0]?.key || "other");
    setSpecBusy(false);
    if (ok) setSpecName("");
  };

  const saveSpec = async (s) => {
    if (!specEdit.name.trim()) return;
    setSpecBusy(true);
    const ok = await onUpdateSpecialization(s, specEdit.name.trim(), specEdit.group);
    setSpecBusy(false);
    if (ok) setSpecEditId(null);
  };

  const removeSpec = async (s) => {
    setSpecBusy(true);
    await onDeleteSpecialization(s);
    setSpecBusy(false);
  };

  const [panel, setPanel] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [typeFilter, setTypeFilter] = useState("");

  const stats = useMemo(() => ({
    total: members.length,
    active: members.filter((m) => m.isActive).length,
    inactive: members.filter((m) => !m.isActive).length,
    areas: new Set(members.filter((m) => m.isActive && m.specialization).map((m) => m.specialization)).size,
  }), [members]);

  const visible = members.filter((m) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [m.name, m.email, m.specialization, m.department, m.designation]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    const matchesStatus = status === "all" || (status === "active" ? m.isActive : !m.isActive);
    const matchesType = !typeFilter || m.type === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY, memberType: defaultType });
    setTouched(false);
    setShowPwd(false);
    setPanel("create");
  };

  const openEdit = (m) => {
    setEditing(m);
    setForm({
      ...EMPTY,
      specialization: m.specialization || "",
      designation: m.designation || "",
      department: m.department || "",
      memberType: m.type || defaultType,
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
  const pwdOk = passwordChecks(form.password).every((c) => c.ok);
  const createValid =
    form.fullName.trim() && emailOk && pwdOk && (!showProfile || form.specialization) && (!types || form.memberType);
  const editValid = (!showProfile || form.specialization) && (!types || form.memberType);

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (panel === "create" ? !createValid : !editValid) return;
    setSaving(true);
    const ok = panel === "create"
      ? await onCreate({ ...form, fullName: form.fullName.trim(), email: form.email.trim() })
      : await onUpdate(editing, form);
    setSaving(false);
    if (ok) close();
  };

  return (
    <div className="md-wrap">
      {error && <Alert type="error" onClose={onDismissError}>{error}</Alert>}
      {success && <Alert type="success" onClose={onDismissSuccess}>{success}</Alert>}

      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><Icon size={22} /></div>
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
        </div>
        {!panel && onCreate && (
          <div style={{ display: "flex", gap: 8 }}>
            {showProfile && onAddSpecialization && (
              <button type="button" className="md-btn md-btn-ghost" onClick={() => setSpecOpen((v) => !v)}>
                <Layers size={16} /> Specializations
              </button>
            )}
            <button type="button" className="md-btn md-btn-primary" onClick={openCreate}>
              <UserPlus size={16} /> {registerLabel}
            </button>
          </div>
        )}
      </div>

      {specOpen && !panel && (
        <div className="md-panel">
          <div className="md-panel-head">
            <div>
              <h3>Specializations</h3>
              <p>New specializations appear in the specialization picker for every member</p>
            </div>
            <button type="button" className="md-close" onClick={() => { setSpecOpen(false); setSpecEditId(null); }} aria-label="Close"><X size={16} /></button>
          </div>
          <div className="md-form">
            {specializationError && <Alert type="error">{specializationError}</Alert>}
            {onAddSpecializationGroup && (
              <div>
                <div className="md-section-title"><Layers size={13} /> Groups</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
                  {specializationGroupDefs.filter((g) => g.id).map((g) => (
                    <span key={g.id} className={`md-spec md-t-${g.tone || "slate"}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 6px 4px 10px" }}>
                      {groupEditId === g.id ? (
                        <>
                          <input
                            className="md-input no-icon"
                            style={{ height: 30, width: 190 }}
                            value={groupEditLabel}
                            onChange={(e) => setGroupEditLabel(e.target.value)}
                            autoFocus
                          />
                          <button type="button" className="md-icon-btn ok" style={{ width: 28, height: 28 }} title="Save" disabled={specBusy} onClick={() => saveGroup(g)}><Check size={13} /></button>
                          <button type="button" className="md-icon-btn" style={{ width: 28, height: 28 }} title="Cancel" onClick={() => setGroupEditId(null)}><X size={13} /></button>
                        </>
                      ) : (
                        <>
                          {g.label} <small style={{ opacity: 0.7 }}>({g.itemCount ?? 0})</small>
                          <button type="button" className="md-icon-btn edit" style={{ width: 28, height: 28 }} title="Rename group" onClick={() => { setGroupEditId(g.id); setGroupEditLabel(g.label); }}><Pencil size={13} /></button>
                          <button type="button" className="md-icon-btn danger" style={{ width: 28, height: 28 }} title="Delete group" disabled={specBusy} onClick={() => removeGroup(g)}><Trash2 size={13} /></button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
                <form onSubmit={addGroup} style={{ display: "flex", gap: 8 }}>
                  <div className="md-input-wrap" style={{ flex: 1 }}>
                    <Layers size={15} className="md-input-icon" />
                    <input
                      className="md-input"
                      placeholder="New group e.g. Agriculture & Plantation"
                      value={newGroup}
                      onChange={(e) => setNewGroup(e.target.value)}
                    />
                  </div>
                  <button type="submit" className="md-btn md-btn-primary" disabled={specBusy || !newGroup.trim()}>
                    <Plus size={15} /> Add group
                  </button>
                </form>
              </div>
            )}
            <div>
              <div className="md-section-title"><Tag size={13} /> Specializations</div>
            <form onSubmit={addSpec} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <div className="md-input-wrap" style={{ flex: "2 1 240px" }}>
                <Tag size={15} className="md-input-icon" />
                <input
                  className="md-input"
                  placeholder="New specialization e.g. Marine Engineering"
                  value={specName}
                  onChange={(e) => setSpecName(e.target.value)}
                />
              </div>
              <select className="md-select" style={{ flex: "1 1 180px" }} value={specGroup || groupChoices[0]?.key} onChange={(e) => setSpecGroup(e.target.value)}>
                {groupChoices.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
              </select>
              <button type="submit" className="md-btn md-btn-primary" disabled={specBusy || !specName.trim()}>
                <Plus size={15} /> Add
              </button>
            </form>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>Specialization</th>
                    <th>Group</th>
                    <th>Members</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {specializationList.map((s) => (
                    <tr key={s.id} className="md-row is-active">
                      {specEditId === s.id ? (
                        <>
                          <td>
                            <input
                              className="md-input no-icon"
                              value={specEdit.name}
                              onChange={(e) => setSpecEdit((v) => ({ ...v, name: e.target.value }))}
                              autoFocus
                            />
                          </td>
                          <td>
                            <select className="md-select" value={specEdit.group} onChange={(e) => setSpecEdit((v) => ({ ...v, group: e.target.value }))}>
                              {groupChoices.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                            </select>
                          </td>
                        </>
                      ) : (
                        <>
                          <td><SpecTag value={s.name} groups={specializationGroups} /></td>
                          <td className="md-muted">{groupChoices.find((g) => g.key === groupKeyOf(s))?.label}</td>
                        </>
                      )}
                      <td>{s.member_count ?? 0}</td>
                      <td>
                        <div className="md-actions">
                          {specEditId === s.id ? (
                            <>
                              <button type="button" className="md-icon-btn ok" title="Save" disabled={specBusy} onClick={() => saveSpec(s)}><Check size={15} /></button>
                              <button type="button" className="md-icon-btn" title="Cancel" onClick={() => setSpecEditId(null)}><X size={15} /></button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="md-icon-btn edit" title="Edit" onClick={() => { setSpecEditId(s.id); setSpecEdit({ name: s.name, group: groupKeyOf(s) }); }}><Pencil size={15} /></button>
                              <button type="button" className="md-icon-btn danger" title="Delete" disabled={specBusy} onClick={() => removeSpec(s)}><Trash2 size={15} /></button>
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
        </div>
      )}

      <div className="md-stats">
        <button type="button" className={`md-stat accent-blue ${status === "all" ? "active" : ""}`} onClick={() => setStatus("all")}>
          <span className="md-stat-icon"><Users size={19} /></span>
          <span><strong>{stats.total}</strong><small>Total</small></span>
        </button>
        <button type="button" className={`md-stat accent-green ${status === "active" ? "active" : ""}`} onClick={() => setStatus("active")}>
          <span className="md-stat-icon"><UserCheck size={19} /></span>
          <span><strong>{stats.active}</strong><small>Active</small></span>
        </button>
        <button type="button" className={`md-stat accent-slate ${status === "inactive" ? "active" : ""}`} onClick={() => setStatus("inactive")}>
          <span className="md-stat-icon"><UserX size={19} /></span>
          <span><strong>{stats.inactive}</strong><small>{allowDeactivate ? "Inactive" : "Pending / inactive"}</small></span>
        </button>
        {showProfile && (
          <div className="md-stat accent-violet">
            <span className="md-stat-icon"><Layers size={19} /></span>
            <span><strong>{stats.areas}</strong><small>Specializations covered</small></span>
          </div>
        )}
      </div>

      {extra}

      {panel && (
        <form className="md-panel" onSubmit={submit} noValidate>
          <div className="md-panel-head">
            <div>
              <h3>{panel === "create" ? formTitle || registerLabel : `Edit — ${editing?.name}`}</h3>
              <p>{panel === "create" ? "Fields marked * are required" : editing?.email}</p>
            </div>
            <button type="button" className="md-close" onClick={close} aria-label="Close"><X size={16} /></button>
          </div>

          <div className="md-form">
            {note && panel === "create" && <div className="md-note"><Info size={15} /> <span>{note}</span></div>}

            {types && (
              <div>
                <div className="md-section-title"><Users size={13} /> Membership</div>
                <div className="md-grid">
                  <div className="md-field" style={{ gridColumn: "1 / -1" }}>
                    <label>Committee type <em>*</em></label>
                    <div className="md-choice-row">
                      {types.map((t, i) => (
                        <button
                          key={t.value}
                          type="button"
                          className={`md-choice ${i === 0 ? "md-t-green" : "md-t-amber"} ${form.memberType === t.value ? "on" : ""}`}
                          onClick={() => setForm((f) => ({ ...f, memberType: t.value }))}
                        >
                          <span className="md-choice-radio">{form.memberType === t.value && <CheckCircle2 size={16} />}</span>
                          <span>
                            <strong>{t.label}</strong>
                            <small>{i === 0 ? "Approves reports below the committee threshold" : "Approves reports at or above the committee threshold"}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                    {touched && !form.memberType && <span className="md-error-text">Choose a committee type</span>}
                  </div>
                </div>
              </div>
            )}

            {panel === "create" && (
              <div>
                <div className="md-section-title"><KeyRound size={13} /> Sign-in account</div>
                <div className="md-grid">
                  <div className="md-field">
                    <label>Full name <em>*</em></label>
                    <div className="md-input-wrap">
                      <User size={15} className="md-input-icon" />
                      <input
                        className={`md-input ${touched && !form.fullName.trim() ? "invalid" : ""}`}
                        placeholder="e.g. Dr. Nimal Perera"
                        value={form.fullName}
                        onChange={set("fullName")}
                        autoComplete="off"
                      />
                    </div>
                    {touched && !form.fullName.trim() && <span className="md-error-text">Full name is required</span>}
                  </div>
                  <div className="md-field">
                    <label>Email <em>*</em></label>
                    <div className="md-input-wrap">
                      <Mail size={15} className="md-input-icon" />
                      <input
                        type="email"
                        className={`md-input ${touched && !emailOk ? "invalid" : ""}`}
                        placeholder="name@wyb.ac.lk"
                        value={form.email}
                        onChange={set("email")}
                        autoComplete="off"
                      />
                    </div>
                    {touched && !emailOk && <span className="md-error-text">Enter a valid email address</span>}
                  </div>
                  <div className="md-field">
                    <label>Temporary password <em>*</em></label>
                    <div className="md-input-wrap">
                      <KeyRound size={15} className="md-input-icon" />
                      <input
                        type={showPwd ? "text" : "password"}
                        className={`md-input ${touched && !pwdOk ? "invalid" : ""}`}
                        style={{ paddingRight: "7.5rem" }}
                        value={form.password}
                        onChange={set("password")}
                        autoComplete="new-password"
                      />
                      <div className="md-input-action">
                        <button type="button" onClick={() => setShowPwd((v) => !v)} title={showPwd ? "Hide" : "Show"}>
                          {showPwd ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button type="button" onClick={() => { setForm((f) => ({ ...f, password: generatePassword() })); setShowPwd(true); }}>
                          <Wand2 size={13} /> Generate
                        </button>
                      </div>
                    </div>
                    <div className="md-hint">
                      {passwordChecks(form.password).map((c) => (
                        <span key={c.label} className={c.ok ? "ok" : "bad"}>{c.ok ? "✓" : "○"} {c.label}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showProfile && (
              <div>
                <div className="md-section-title"><Briefcase size={13} /> Profile</div>
                <div className="md-grid">
                  <div className="md-field">
                    <label>Specialization <em>*</em></label>
                    <SpecializationPicker
                      groups={specializationGroups}
                      value={form.specialization}
                      invalid={touched && !form.specialization}
                      onChange={(v) => setForm((f) => ({ ...f, specialization: v }))}
                    />
                    {touched && !form.specialization && <span className="md-error-text">Choose a specialization</span>}
                  </div>
                  <div className="md-field">
                    <label>Designation</label>
                    <div className="md-input-wrap">
                      <Briefcase size={15} className="md-input-icon" />
                      <input className="md-input" placeholder="e.g. Senior Lecturer" value={form.designation} onChange={set("designation")} />
                    </div>
                  </div>
                  <div className="md-field">
                    <label>Department</label>
                    <div className="md-input-wrap">
                      <Building2 size={15} className="md-input-icon" />
                      <input className="md-input" placeholder="e.g. CMIS" value={form.department} onChange={set("department")} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="md-form-actions">
            <button type="button" className="md-btn md-btn-ghost" onClick={close} disabled={saving}>Cancel</button>
            <button type="submit" className="md-btn md-btn-primary" disabled={saving}>
              {saving ? <Loader2 size={15} className="md-spin" /> : panel === "create" ? <UserPlus size={15} /> : <Pencil size={15} />}
              {saving ? "Saving…" : panel === "create" ? registerLabel : "Save changes"}
            </button>
          </div>
        </form>
      )}

      <div className="md-card">
        <div className="md-toolbar">
          <div className="md-search">
            <Search size={15} className="md-input-icon" />
            <input className="md-input" placeholder="Search name, email, department…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="md-chips">
            {[["all", "All"], ["active", "Active"], ["inactive", allowDeactivate ? "Inactive" : "Pending"]].map(([k, l]) => (
              <button key={k} type="button" className={`md-chip ${status === k ? "active" : ""}`} onClick={() => setStatus(k)}>{l}</button>
            ))}
            {types && (
              <>
                <span style={{ width: 8 }} />
                <button type="button" className={`md-chip ${!typeFilter ? "active" : ""}`} onClick={() => setTypeFilter("")}>All types</button>
                {types.map((t) => (
                  <button key={t.value} type="button" className={`md-chip ${typeFilter === t.value ? "active" : ""}`} onClick={() => setTypeFilter(t.value)}>{t.label}</button>
                ))}
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div>
        ) : visible.length === 0 ? (
          <div className="md-empty">
            <Icon size={30} color="var(--gray-400)" />
            <strong>{members.length === 0 ? emptyText : "No matches"}</strong>
            {members.length === 0 && onCreate && <span>Use “{registerLabel}” to add the first one.</span>}
          </div>
        ) : (
          <div className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  <th>Member</th>
                  {types && <th>Type</th>}
                  {showProfile && <th>Specialization</th>}
                  {showProfile && <th>Designation / Department</th>}
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((m) => (
                  <tr key={m.id} className={`md-row ${m.isActive ? "is-active" : `is-${m.statusTone || "gray"}`}`}>
                    <td>
                      <div className="md-person">
                        <div className={`md-avatar md-t-${avatarTone(m.name)}`}>{initials(m.name)}</div>
                        <div>
                          <strong>{m.name}</strong>
                          <span>{m.email}</span>
                          {m.note && <span className="md-person-note">{m.note}</span>}
                        </div>
                      </div>
                    </td>
                    {types && <td><span className={`md-tag ${m.type === types[0]?.value ? "green" : "amber"}`}>{m.typeLabel}</span></td>}
                    {showProfile && <td><SpecTag value={m.specialization} groups={specializationGroups} /></td>}
                    {showProfile && (
                      <td>
                        <div>{m.designation || "—"}</div>
                        <div style={{ fontSize: "var(--fs-xs)", color: "var(--gray-500)" }}>{m.department || "No department"}</div>
                      </td>
                    )}
                    <td><span className={`md-status ${m.statusTone || (m.isActive ? "green" : "gray")}`}>{m.statusLabel || (m.isActive ? "Active" : "Inactive")}</span></td>
                    <td>
                      <div className="md-actions">
                        {allowEdit && onUpdate && (
                          <button type="button" className="md-icon-btn edit" title="Edit" onClick={() => openEdit(m)}><Pencil size={15} /></button>
                        )}
                        {allowDeactivate && m.isActive && onDeactivate && (
                          <button type="button" className="md-icon-btn warn" title="Deactivate" onClick={() => onDeactivate(m)}><Ban size={15} /></button>
                        )}
                        {allowDeactivate && !m.isActive && m.canReactivate !== false && onReactivate && (
                          <button type="button" className="md-icon-btn ok" title="Reactivate" onClick={() => onReactivate(m)}><RotateCcw size={15} /></button>
                        )}
                        {onDelete && (
                          <button type="button" className="md-icon-btn danger" title="Delete account" onClick={() => onDelete(m)}><Trash2 size={15} /></button>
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
