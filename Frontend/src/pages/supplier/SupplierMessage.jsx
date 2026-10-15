import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, Eye, FileText, Loader2, Paperclip, Send, X } from "lucide-react";
import SupplierShell from "./SupplierShell";
import { supplierPortal, supplierSession, openBlobFile, blobErrorMessage } from "../../api/supplierPortalEndpoints";

const when = (d) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const size = (b) => (!b ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const MAX_FILES = 5;

function Files({ files, onError }) {
  const open = (f, download) =>
    openBlobFile(supplierPortal.file(f.id, download), f.original_name, download)
      .catch(async (err) => onError(await blobErrorMessage(err, "The file could not be opened.")));
  return (
    <ul className="spl-files">
      {files.map((f) => (
        <li key={f.id}>
          <FileText size={18} />
          <span>{f.original_name}</span>
          <small>{size(Number(f.file_size))}</small>
          <button type="button" className="spl-icon-btn" aria-label={`View ${f.original_name}`} onClick={() => open(f, false)}><Eye size={17} /></button>
          <button type="button" className="spl-icon-btn" aria-label={`Download ${f.original_name}`} onClick={() => open(f, true)}><Download size={17} /></button>
        </li>
      ))}
    </ul>
  );
}

export default function SupplierMessage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [m, setM] = useState(null);
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const fileInput = useRef(null);

  const load = () =>
    supplierPortal.message(id)
      .then((r) => {
        setM(r.data);
        window.dispatchEvent(new Event("supplier-messages-read"));
      })
      .catch((err) => {
        if (err.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") navigate("/supplier", { replace: true });
        else setError(err.response?.data?.message || "Could not open this message.");
      });

  useEffect(() => {
    if (!supplierSession.token()) {
      navigate("/supplier/login", { replace: true });
      return;
    }
    load();
  }, [id]);

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    const big = incoming.find((f) => f.size > 20 * 1024 * 1024);
    if (big) {
      setError(`${big.name} is larger than 20 MB.`);
      return;
    }
    setError("");
    setFiles((prev) => [...prev, ...incoming].slice(0, MAX_FILES));
    if (fileInput.current) fileInput.current.value = "";
  };

  const send = async (e) => {
    e.preventDefault();
    setError("");
    setSent(false);
    if (!reply.trim() && !files.length) {
      setError("Write a reply or attach a document.");
      return;
    }
    const fd = new FormData();
    fd.append("body", reply.trim());
    files.forEach((f) => fd.append("files", f));
    setSending(true);
    try {
      await supplierPortal.reply(id, fd);
      setReply("");
      setFiles([]);
      setSent(true);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Your reply could not be sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <SupplierShell signedIn>
      <Link to="/supplier/messages" className="spl-back"><ArrowLeft size={16} /> Messages</Link>
      {error && !m && <div className="spl-alert error">{error}</div>}
      {!m && !error && <p className="spl-loading"><Loader2 size={18} className="spl-spin" /> Loading…</p>}
      {m && (
        <div className="spl-stack">
          <article className="spl-card">
            <h1 className="spl-letter-title">{m.subject}</h1>
            <p className="spl-letter-meta">From {m.sent_by_name || "Supply Branch"}, {when(m.created_at)}</p>
            <div className="spl-letter-body">{m.body}</div>
            {m.files.length > 0 && <Files files={m.files} onError={setError} />}
          </article>

          {m.replies.length > 0 && (
            <section className="spl-card">
              <h2 className="spl-h2">Your replies</h2>
              <ul className="spl-thread">
                {m.replies.map((r) => (
                  <li key={r.id}>
                    <div className="spl-thread-meta">{when(r.created_at)}{r.seen ? ", seen by the supply branch" : ""}</div>
                    <div className="spl-thread-body">{r.body}</div>
                    {r.files.length > 0 && <Files files={r.files} onError={setError} />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="spl-card">
            <h2 className="spl-h2">Reply to the supply branch</h2>
            <form className="spl-form" onSubmit={send}>
              {error && <div className="spl-alert error" role="alert">{error}</div>}
              {sent && <div className="spl-alert success">Reply sent.</div>}
              <textarea className="spl-textarea" value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Your reply" placeholder="Write your reply" />
              <div className="spl-attach">
                <button type="button" className="spl-btn ghost" onClick={() => fileInput.current?.click()} disabled={files.length >= MAX_FILES}>
                  <Paperclip size={16} /> Attach documents
                </button>
                <small>Up to {MAX_FILES} files, 20 MB each</small>
                <input ref={fileInput} type="file" multiple hidden onChange={(e) => addFiles(e.target.files)} />
              </div>
              {files.length > 0 && (
                <ul className="spl-files">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`}>
                      <FileText size={18} />
                      <span>{f.name}</span>
                      <small>{size(f.size)}</small>
                      <button type="button" className="spl-icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={17} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <button type="submit" className="spl-btn primary block" disabled={sending}>
                {sending ? <Loader2 size={18} className="spl-spin" /> : <Send size={18} />} {sending ? "Sending…" : "Send reply"}
              </button>
            </form>
          </section>
        </div>
      )}
    </SupplierShell>
  );
}
