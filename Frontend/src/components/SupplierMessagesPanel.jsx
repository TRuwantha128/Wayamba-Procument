import { useEffect, useMemo, useRef, useState } from "react";
import {
  Send, Mail, Paperclip, X, Loader2, Search, Users, Tag, ListChecks, ArrowLeft, FileText, Download,
  Eye, CheckCircle2, Circle, Reply, Inbox, KeyRound,
} from "lucide-react";
import Alert from "./Alert";
import { supplierPortalAdmin, openBlobFile, blobErrorMessage } from "../api/supplierPortalEndpoints";
import "./MemberDirectory.css";
import "./SupplierMessagesPanel.css";

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const size = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const MAX_FILES = 10;
const MAX_SIZE = 20 * 1024 * 1024;

export default function SupplierMessagesPanel({ categories = [] }) {
  const [view, setView] = useState("list");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [openId, setOpenId] = useState(null);

  const load = async () => {
    try {
      const res = await supplierPortalAdmin.messages();
      setMessages(res.data);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Could not load the messages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const unread = messages.reduce((n, m) => n + (m.unread_replies || 0), 0);

  return (
    <div className="md-wrap smg-wrap">
      {error && <Alert type="error">{error}</Alert>}
      {success && <Alert type="success">{success}</Alert>}

      <div className="md-head">
        <div className="md-title">
          <div className="md-title-icon"><Mail size={22} /></div>
          <div>
            <h2>Supplier Messages</h2>
            <p>Send notices and documents to suppliers and read their replies</p>
          </div>
        </div>
        {view === "list" && (
          <button type="button" className="md-btn md-btn-primary" onClick={() => { setView("compose"); setSuccess(""); }}>
            <Send size={16} /> New message
          </button>
        )}
      </div>

      {view === "compose" && (
        <Composer
          categories={categories}
          onCancel={() => setView("list")}
          onSent={(res) => {
            setSuccess(`Message sent to ${res.recipients} supplier${res.recipients === 1 ? "" : "s"}.`);
            setView("list");
            load();
          }}
        />
      )}

      {view === "detail" && openId && (
        <MessageDetail id={openId} onBack={() => { setView("list"); setOpenId(null); load(); }} />
      )}

      {view === "list" && (
        <div className="md-card">
          <div className="smg-list-head">
            <h3><Inbox size={16} /> Sent messages</h3>
            {unread > 0 && <span className="smg-unread">{unread} new repl{unread === 1 ? "y" : "ies"}</span>}
          </div>
          {loading ? (
            <div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div>
          ) : messages.length === 0 ? (
            <div className="md-empty">
              <Mail size={28} color="var(--gray-400)" />
              <strong>No messages sent yet</strong>
              <span>Use “New message” to send a notice or documents to suppliers.</span>
            </div>
          ) : (
            <div className="md-table-wrap">
              <table className="md-table smg-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>To</th>
                    <th>Sent</th>
                    <th>Read</th>
                    <th>Replies</th>
                  </tr>
                </thead>
                <tbody>
                  {messages.map((m) => (
                    <tr
                      key={m.id}
                      className={`md-row is-active smg-row ${m.unread_replies ? "has-new" : ""}`}
                      tabIndex={0}
                      onClick={() => { setOpenId(m.id); setView("detail"); setSuccess(""); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { setOpenId(m.id); setView("detail"); } }}
                    >
                      <td>
                        <strong className="smg-subject">{m.subject}</strong>
                        {m.files > 0 && <span className="smg-clip"><Paperclip size={12} /> {m.files}</span>}
                      </td>
                      <td>{m.audience_label}</td>
                      <td>
                        <div>{fmt(m.created_at)}</div>
                        <div className="md-muted">{m.sent_by_name || "—"}</div>
                      </td>
                      <td>
                        <div className="smg-read">
                          <div className="smg-bar"><span style={{ width: `${m.recipients ? (m.read_count / m.recipients) * 100 : 0}%` }} /></div>
                          <span>{m.read_count}/{m.recipients}</span>
                        </div>
                      </td>
                      <td>
                        {m.replies > 0 ? (
                          <span className={`md-status ${m.unread_replies ? "amber" : "gray"}`}>
                            {m.replies}{m.unread_replies ? ` (${m.unread_replies} new)` : ""}
                          </span>
                        ) : <span className="md-muted">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Composer({ categories, onCancel, onSent }) {
  const [suppliers, setSuppliers] = useState([]);
  const [logins, setLogins] = useState(new Set());
  const [audience, setAudience] = useState("all");
  const [category, setCategory] = useState("");
  const [picked, setPicked] = useState(new Set());
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    Promise.all([supplierPortalAdmin.suppliers(), supplierPortalAdmin.overview()])
      .then(([s, o]) => {
        setSuppliers((Array.isArray(s.data) ? s.data : []).filter((x) => x.is_active !== false));
        setLogins(new Set((o.data.logins || []).filter((l) => l.account_id && l.status === "active").map((l) => String(l.supplier_id))));
      })
      .catch(() => setError("Could not load the supplier list."));
  }, []);

  const recipients = useMemo(() => {
    if (audience === "all") return suppliers;
    if (audience === "category") return suppliers.filter((s) => s.category === category);
    return suppliers.filter((s) => picked.has(String(s.id)));
  }, [audience, category, picked, suppliers]);

  const withLogin = recipients.filter((s) => logins.has(String(s.id))).length;

  const visible = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    return !q || [s.name, s.email, s.category].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
  });

  const toggle = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      const k = String(id);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const addFiles = (list) => {
    setError("");
    const incoming = Array.from(list || []);
    const tooBig = incoming.find((f) => f.size > MAX_SIZE);
    if (tooBig) {
      setError(`${tooBig.name} is larger than 20 MB.`);
      return;
    }
    setFiles((prev) => [...prev, ...incoming].slice(0, MAX_FILES));
    if (fileInput.current) fileInput.current.value = "";
  };

  const send = async (e) => {
    e.preventDefault();
    setError("");
    if (!recipients.length) {
      setError(audience === "selected" ? "Select at least one supplier." : "No active suppliers match. Choose other recipients.");
      return;
    }
    const fd = new FormData();
    fd.append("subject", subject.trim());
    fd.append("body", body.trim());
    fd.append("audience_type", audience);
    if (audience === "category") fd.append("category", category);
    if (audience === "selected") fd.append("supplier_ids", JSON.stringify([...picked].map(Number)));
    files.forEach((f) => fd.append("files", f));
    setSending(true);
    try {
      const res = await supplierPortalAdmin.sendMessage(fd);
      onSent(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "The message could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const choices = [
    { key: "all", icon: Users, title: "All active suppliers", sub: `${suppliers.length} suppliers` },
    { key: "category", icon: Tag, title: "One category", sub: "Everyone who supplies it" },
    { key: "selected", icon: ListChecks, title: "Choose suppliers", sub: picked.size ? `${picked.size} selected` : "Pick from the list" },
  ];

  return (
    <form className="md-panel smg-compose" onSubmit={send}>
      <div className="md-panel-head">
        <div>
          <h3>New message</h3>
          <p>Each supplier gets it on the supplier portal, and by email when email is set up</p>
        </div>
        <button type="button" className="md-close" onClick={onCancel} aria-label="Close"><X size={16} /></button>
      </div>

      <div className="smg-body">
        {error && <Alert type="error">{error}</Alert>}

        <div className="smg-step">
          <div className="smg-label">To</div>
          <div className="smg-choices">
            {choices.map(({ key, icon: Icon, title, sub }) => (
              <button
                type="button"
                key={key}
                className={`smg-choice ${audience === key ? "on" : ""}`}
                onClick={() => setAudience(key)}
                aria-pressed={audience === key}
              >
                <Icon size={18} />
                <span><strong>{title}</strong><small>{sub}</small></span>
              </button>
            ))}
          </div>

          {audience === "category" && (
            <select className="md-select smg-cat" value={category} onChange={(e) => setCategory(e.target.value)} required>
              <option value="">Choose a category…</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}

          {audience === "selected" && (
            <div className="smg-picker">
              <div className="smg-picker-bar">
                <div className="md-search">
                  <Search size={15} className="md-input-icon" />
                  <input className="md-input" placeholder="Search suppliers…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <button type="button" className="md-btn md-btn-ghost smg-mini" onClick={() => setPicked(new Set(visible.map((s) => String(s.id))))}>Select shown</button>
                <button type="button" className="md-btn md-btn-ghost smg-mini" onClick={() => setPicked(new Set())} disabled={!picked.size}>Clear</button>
              </div>
              <ul className="smg-pick-list">
                {visible.map((s) => {
                  const on = picked.has(String(s.id));
                  return (
                    <li key={s.id}>
                      <label className={on ? "on" : ""}>
                        <input type="checkbox" checked={on} onChange={() => toggle(s.id)} />
                        <span className="smg-pick-name">
                          <strong>{s.name}</strong>
                          <small>{s.category} · {s.email}</small>
                        </span>
                        {logins.has(String(s.id)) && <span className="smg-login" title="Has a supplier portal login"><KeyRound size={12} /> Portal</span>}
                      </label>
                    </li>
                  );
                })}
                {visible.length === 0 && <li className="md-muted smg-none">No suppliers match.</li>}
              </ul>
            </div>
          )}

          <p className="smg-reach">
            {recipients.length === 0
              ? "No suppliers selected yet."
              : `${recipients.length} supplier${recipients.length === 1 ? "" : "s"} will receive this. ${withLogin} can read it on the portal now${recipients.length - withLogin ? `; ${recipients.length - withLogin} without a login get the email only` : ""}.`}
          </p>
        </div>

        <div className="smg-step">
          <label className="smg-label" htmlFor="smg-subject">Subject</label>
          <input id="smg-subject" className="md-input no-icon" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required placeholder="e.g. Updated delivery schedule for December" />
        </div>

        <div className="smg-step">
          <label className="smg-label" htmlFor="smg-body">Message</label>
          <textarea id="smg-body" className="md-input no-icon smg-text" rows={7} value={body} onChange={(e) => setBody(e.target.value)} required />
        </div>

        <div className="smg-step">
          <div className="smg-label">Documents</div>
          <div
            className="smg-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
          >
            <Paperclip size={16} />
            <span>Drop files here or</span>
            <button type="button" className="md-btn md-btn-ghost smg-mini" onClick={() => fileInput.current?.click()} disabled={files.length >= MAX_FILES}>Choose files</button>
            <small>Up to {MAX_FILES} files, 20 MB each</small>
            <input ref={fileInput} type="file" multiple hidden onChange={(e) => addFiles(e.target.files)} />
          </div>
          {files.length > 0 && (
            <ul className="smg-files">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <FileText size={14} /> <span>{f.name}</span> <small>{size(f.size)}</small>
                  <button type="button" className="md-icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="md-form-actions">
        <button type="button" className="md-btn md-btn-ghost" onClick={onCancel} disabled={sending}>Cancel</button>
        <button type="submit" className="md-btn md-btn-primary" disabled={sending || !recipients.length}>
          {sending ? <Loader2 size={15} className="md-spin" /> : <Send size={15} />} {sending ? "Sending…" : "Send message"}
        </button>
      </div>
    </form>
  );
}

function FileChip({ file, onError }) {
  const open = (download) =>
    openBlobFile(supplierPortalAdmin.file(file.id, download), file.original_name, download)
      .catch(async (err) => onError(await blobErrorMessage(err, "The file could not be opened.")));
  return (
    <div className="smg-file">
      <FileText size={15} />
      <span className="smg-file-name">{file.original_name}</span>
      <small>{size(Number(file.file_size))}</small>
      <button type="button" className="md-icon-btn" title="View" onClick={() => open(false)}><Eye size={14} /></button>
      <button type="button" className="md-icon-btn" title="Download" onClick={() => open(true)}><Download size={14} /></button>
    </div>
  );
}

function MessageDetail({ id, onBack }) {
  const [m, setM] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    supplierPortalAdmin.message(id).then((r) => setM(r.data)).catch((err) => setError(err.response?.data?.message || "Could not open the message."));
  }, [id]);

  const read = m ? m.recipients.filter((r) => r.read_at).length : 0;

  return (
    <div className="smg-detail">
      <button type="button" className="md-btn md-btn-ghost smg-back" onClick={onBack}><ArrowLeft size={15} /> All messages</button>
      {error && <Alert type="error">{error}</Alert>}
      {!m ? (
        !error && <div className="md-card"><div className="md-empty"><Loader2 size={20} className="md-spin" /> Loading…</div></div>
      ) : (
        <>
          <article className="md-card smg-letter">
            <h3>{m.subject}</h3>
            <p className="md-muted">{m.audience_label} · sent {fmt(m.created_at)} by {m.sent_by_name || "—"}</p>
            <div className="smg-letter-body">{m.body}</div>
            {m.files.length > 0 && (
              <div className="smg-file-list">
                {m.files.map((f) => <FileChip key={f.id} file={f} onError={setError} />)}
              </div>
            )}
          </article>

          <div className="md-card">
            <div className="smg-list-head">
              <h3><Reply size={16} /> Replies</h3>
              <span className="md-muted">{m.replies.length}</span>
            </div>
            {m.replies.length === 0 ? (
              <div className="md-empty"><span>No replies yet.</span></div>
            ) : (
              <ul className="smg-replies">
                {m.replies.map((r) => (
                  <li key={r.id}>
                    <div className="smg-reply-head">
                      <strong>{r.supplier_name}</strong>
                      <span className="md-muted">{fmt(r.created_at)}</span>
                    </div>
                    <div className="smg-reply-body">{r.body}</div>
                    {r.files.length > 0 && (
                      <div className="smg-file-list">{r.files.map((f) => <FileChip key={f.id} file={f} onError={setError} />)}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="md-card">
            <div className="smg-list-head">
              <h3><Users size={16} /> Recipients</h3>
              <span className="md-muted">{read} of {m.recipients.length} read</span>
            </div>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead><tr><th>Supplier</th><th>Portal</th><th>Email</th><th>Read</th></tr></thead>
                <tbody>
                  {m.recipients.map((r) => (
                    <tr key={r.supplier_id} className="md-row is-active">
                      <td><strong>{r.name}</strong><div className="md-muted">{r.email}</div></td>
                      <td>{r.has_login ? <span className="md-status green">Has login</span> : <span className="md-status gray">No login</span>}</td>
                      <td>
                        {r.emailed_at ? <span className="smg-ok"><CheckCircle2 size={14} /> Sent</span>
                          : r.email_error ? <span className="smg-bad" title={r.email_error}>Failed</span>
                          : <span className="md-muted">Not sent</span>}
                      </td>
                      <td>{r.read_at ? <span className="smg-ok"><CheckCircle2 size={14} /> {fmt(r.read_at)}</span> : <span className="md-muted"><Circle size={12} /> Not yet</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
