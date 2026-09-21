import { useRef, useState } from "react";
import "./Attachments.css";

const MAX_FILE_SIZE = 15 * 1024 * 1024; // keep in sync with the backend limit
const MAX_FILES = 10;

const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".doc", ".docx", ".odt", ".rtf", ".txt",
  ".xls", ".xlsx", ".ods", ".csv",
  ".ppt", ".pptx", ".odp",
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff",
  ".dwg", ".dxf",
  ".zip", ".rar", ".7z",
];

export const formatFileSize = (bytes) => {
  const size = Number(bytes) || 0;
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export const fileIcon = (name = "") => {
  const ext = name.slice(name.lastIndexOf(".")).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff"].includes(ext)) return "🖼️";
  if (ext === ".pdf") return "📕";
  if ([".doc", ".docx", ".odt", ".rtf", ".txt"].includes(ext)) return "📄";
  if ([".xls", ".xlsx", ".ods", ".csv"].includes(ext)) return "📊";
  if ([".ppt", ".pptx", ".odp"].includes(ext)) return "📑";
  if ([".dwg", ".dxf"].includes(ext)) return "📐";
  if ([".zip", ".rar", ".7z"].includes(ext)) return "🗜️";
  return "📎";
};

const extensionOf = (name = "") => name.slice(name.lastIndexOf(".")).toLowerCase();

/**
 * Stages supporting documents in local state. Files are only sent to the
 * server after the request itself has been created, so this component never
 * talks to the API directly — the parent owns the file list.
 */
export default function AttachmentUpload({
  files = [],
  onChange,
  label = "Supporting Documents",
  hint = "Attach the approved specification, drawing, quotation or any other document that supports this request.",
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const acceptList = (incoming) => {
    const accepted = [];
    const problems = [];

    incoming.forEach((file) => {
      const ext = extensionOf(file.name);

      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        problems.push(`${file.name} — file type not allowed`);
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        problems.push(`${file.name} — larger than 15 MB`);
        return;
      }
      const duplicate = files.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (duplicate) {
        problems.push(`${file.name} — already added`);
        return;
      }
      accepted.push(file);
    });

    let next = [...files, ...accepted];
    if (next.length > MAX_FILES) {
      next = next.slice(0, MAX_FILES);
      problems.push(`Only ${MAX_FILES} files can be attached here`);
    }

    setError(problems.join(" · "));
    if (accepted.length > 0) onChange(next);
  };

  const handleSelect = (event) => {
    acceptList(Array.from(event.target.files || []));
    event.target.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    acceptList(Array.from(event.dataTransfer.files || []));
  };

  const removeAt = (index) => {
    setError("");
    onChange(files.filter((_, i) => i !== index));
  };

  return (
    <div className="attachment-field">
      <span className="attachment-field-label">{label}</span>
      {hint && <p className="attachment-field-hint">{hint}</p>}

      <div
        className={`attachment-dropzone${dragging ? " is-dragging" : ""}${disabled ? " is-disabled" : ""}`}
        onClick={() => !disabled && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !disabled) inputRef.current?.click();
        }}
      >
        <span>📎</span>
        <span>Click to choose files or drag them here</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        className="attachment-hidden-input"
        accept={ALLOWED_EXTENSIONS.join(",")}
        onChange={handleSelect}
        disabled={disabled}
      />

      {error && <p className="attachment-error">{error}</p>}

      {files.length > 0 && (
        <ul className="attachment-list">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`} className="attachment-row">
              <span className="attachment-icon">{fileIcon(file.name)}</span>
              <span className="attachment-meta">
                <span className="attachment-name">{file.name}</span>
                <span className="attachment-sub">{formatFileSize(file.size)}</span>
              </span>
              <span className="attachment-actions">
                <button
                  type="button"
                  className="attachment-btn danger"
                  onClick={() => removeAt(index)}
                  disabled={disabled}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
