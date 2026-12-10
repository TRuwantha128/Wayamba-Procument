import { useState } from "react";
import { fetchAttachmentBlob } from "../api/attachmentEndpoints";
import { formatFileSize, fileIcon } from "./AttachmentUpload";
import "./Attachments.css";

/**
 * Read-only view of the documents already stored against a request.
 * Used by every screen that shows request details — requester, specification
 * checker, and each approving authority — so the files travel with the request.
 *
 * Deliberately view-and-download only. Once a document has been submitted it
 * forms part of the approval record, so it is not removable from the UI.
 *
 * Files are fetched as blobs rather than linked directly because the download
 * route requires the bearer token that the API client attaches.
 */
// Errors from a blob request arrive as a Blob, so read the server's message out of it.
const serverMessage = async (err) => {
  try {
    const data = err?.response?.data;
    if (data instanceof Blob) return JSON.parse(await data.text())?.message || "";
    return data?.message || "";
  } catch {
    return "";
  }
};

export default function AttachmentList({
  attachments = [],
  items = [],
  emptyText = "No supporting documents were attached to this request.",
}) {
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const open = async (attachment) => {
    setBusyId(attachment.id);
    setError("");
    try {
      const response = await fetchAttachmentBlob(attachment.id, false);
      const url = window.URL.createObjectURL(response.data);
      window.open(url, "_blank", "noopener");
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      const msg = await serverMessage(err);
      setError(msg ? `Could not open that file: ${msg}` : "Could not open that file. Please try downloading it instead.");
    } finally {
      setBusyId(null);
    }
  };

  const download = async (attachment) => {
    setBusyId(attachment.id);
    setError("");
    try {
      const response = await fetchAttachmentBlob(attachment.id, true);
      const blob = new Blob([response.data], {
        type: attachment.file_type || "application/octet-stream",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.original_name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const msg = await serverMessage(err);
      setError(msg ? `Could not download that file: ${msg}` : "Could not download that file.");
    } finally {
      setBusyId(null);
    }
  };

  if (!attachments || attachments.length === 0) {
    return <p className="attachment-empty">{emptyText}</p>;
  }

  const requestLevel = attachments.filter(
    (a) => a.item_index === null || a.item_index === undefined
  );

  const itemIndexes = [
    ...new Set(
      attachments
        .filter((a) => a.item_index !== null && a.item_index !== undefined)
        .map((a) => a.item_index)
    ),
  ].sort((a, b) => a - b);

  const itemTitle = (index) => {
    const name = items?.[index]?.item_name;
    return name ? `Item #${index + 1} — ${name}` : `Item #${index + 1}`;
  };

  const renderRows = (rows) => (
    <ul className="attachment-list">
      {rows.map((attachment) => (
        <li key={attachment.id} className="attachment-row">
          <span className="attachment-icon">{fileIcon(attachment.original_name)}</span>
          <span className="attachment-meta">
            <span className="attachment-name" title={attachment.original_name}>
              {attachment.original_name}
            </span>
            <span className="attachment-sub">
              {formatFileSize(attachment.file_size)}
              {attachment.uploaded_by_name ? ` · ${attachment.uploaded_by_name}` : ""}
              {attachment.uploaded_at
                ? ` · ${new Date(attachment.uploaded_at).toLocaleDateString()}`
                : ""}
            </span>
          </span>
          <span className="attachment-actions">
            <button
              type="button"
              className="attachment-btn"
              onClick={() => open(attachment)}
              disabled={busyId === attachment.id}
            >
              View
            </button>
            <button
              type="button"
              className="attachment-btn"
              onClick={() => download(attachment)}
              disabled={busyId === attachment.id}
            >
              Download
            </button>
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div>
      {error && <p className="attachment-error">{error}</p>}

      {requestLevel.length > 0 && (
        <div className="attachment-view-group">
          <p className="attachment-group-title">General Documents</p>
          {renderRows(requestLevel)}
        </div>
      )}

      {itemIndexes.map((index) => (
        <div className="attachment-view-group" key={index}>
          <p className="attachment-group-title">{itemTitle(index)}</p>
          {renderRows(attachments.filter((a) => a.item_index === index))}
        </div>
      ))}
    </div>
  );
}
