import { useEffect, useState } from "react";
import { Paperclip, ChevronDown, ChevronRight } from "lucide-react";
import api from "../api/client";
import AttachmentList from "./AttachmentList";
import "./ProcurementPanels.css";

const detailCache = new Map();

export const loadRequestDetail = async (requestId, force = false) => {
  if (!force && detailCache.has(requestId)) return detailCache.get(requestId);
  const promise = api.get(`/requests/${requestId}`).then((r) => r.data?.data || r.data);
  detailCache.set(requestId, promise);
  promise.catch(() => detailCache.delete(requestId));
  return promise;
};

export function RequestDocuments({ requestId, itemIds = null, request: given = null, emptyText }) {
  const [request, setRequest] = useState(given);
  const [error, setError] = useState("");

  useEffect(() => {
    if (given) { setRequest(given); return; }
    if (!requestId) return;
    let alive = true;
    setError("");
    loadRequestDetail(requestId)
      .then((r) => alive && setRequest(r))
      .catch(() => alive && setError("Could not load the supporting documents."));
    return () => { alive = false; };
  }, [requestId, given]);

  if (error) return <p className="pd-muted">{error}</p>;
  if (!request) return <p className="pd-muted">Loading documents…</p>;

  const items = request.items || [];
  let attachments = request.attachment_files || request.attachments_files || [];
  if (Array.isArray(itemIds)) {
    const allowed = new Set(itemIds.map(Number));
    attachments = attachments.filter((a) => {
      if (a.item_index === null || a.item_index === undefined) return true;
      const item = items[a.item_index];
      return item && allowed.has(Number(item.id));
    });
  }

  return (
    <AttachmentList
      attachments={attachments}
      items={items}
      emptyText={emptyText || "No supporting documents were attached."}
    />
  );
}

export function JobDocuments({ items = [], defaultOpen = false }) {
  const groups = [];
  const seen = new Map();
  items.forEach((it) => {
    const rid = Number(it.purchase_request_id);
    if (!rid) return;
    if (!seen.has(rid)) {
      seen.set(rid, { requestId: rid, label: it.request_id || `Request #${rid}`, itemIds: [], names: [] });
      groups.push(seen.get(rid));
    }
    const g = seen.get(rid);
    const itemId = Number(it.request_item_id ?? it.id);
    if (itemId && !g.itemIds.includes(itemId)) {
      g.itemIds.push(itemId);
      g.names.push(it.item_name);
    }
  });
  const [open, setOpen] = useState(() => new Set(defaultOpen ? groups.map((g) => g.requestId) : []));

  if (!groups.length) return null;

  const toggle = (id) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="pd-docs">
      <div className="pd-docs-title"><Paperclip size={15} /> Supporting documents</div>
      {groups.map((g) => (
        <div key={g.requestId} className={`pd-docs-group ${open.has(g.requestId) ? "open" : ""}`}>
          <button type="button" className="pd-docs-head" onClick={() => toggle(g.requestId)}>
            {open.has(g.requestId) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            <strong>{g.label}</strong>
            <span className="pd-muted">{g.names.join(", ")}</span>
          </button>
          {open.has(g.requestId) && (
            <div className="pd-docs-body">
              <RequestDocuments requestId={g.requestId} itemIds={g.itemIds} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
