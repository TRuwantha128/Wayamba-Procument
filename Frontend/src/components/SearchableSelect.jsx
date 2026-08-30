import { useState, useRef, useEffect } from "react";

export default function SearchableSelect({
  label,
  name,
  options,
  value,
  onChange,
  required,
  disabled,
  placeholder = "Search or select...",
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen]   = useState(false);
  const wrapRef = useRef(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (opt) => {
    onChange({ target: { name, value: opt.value } });
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="form-group ss-wrap" ref={wrapRef}>
      {label && <label>{label}</label>}
      <div
        className={`ss-control ${disabled ? "ss-disabled" : ""} ${open ? "ss-open" : ""}`}
        onClick={() => !disabled && setOpen((p) => !p)}
      >
        <input
          type="text"
          className="ss-input"
          placeholder={selected ? selected.label : placeholder}
          value={open ? query : (selected ? selected.label : "")}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onFocus={() => !disabled && setOpen(true)}
          disabled={disabled}
        />
        <span className="ss-arrow">{open ? "▲" : "▼"}</span>
      </div>

      {open && (
        <div className="ss-dropdown">
          {filtered.length === 0 ? (
            <div className="ss-empty">No matches found</div>
          ) : (
            filtered.map((opt) => (
              <div
                key={opt.value}
                className={`ss-option ${opt.value === value ? "ss-option-selected" : ""}`}
                onClick={() => handleSelect(opt)}
              >
                {opt.label}
              </div>
            ))
          )}
        </div>
      )}

      {/* hidden native input to preserve HTML5 required validation */}
      {required && (
        <input
          tabIndex={-1}
          autoComplete="off"
          className="ss-hidden-required"
          value={value || ""}
          onChange={() => {}}
          required
        />
      )}
    </div>
  );
}