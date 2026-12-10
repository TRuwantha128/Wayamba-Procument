import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown, Search, Check, Cpu, Wrench, FlaskConical, HeartPulse, Building, Landmark, Plus, X, Tag,
} from "lucide-react";
import { SPECIALIZATION_GROUPS, specializationGroup } from "../utils/specializations";
import "./MemberDirectory.css";

const GROUP_ICONS = {
  ict: Cpu,
  eng: Wrench,
  sci: FlaskConical,
  med: HeartPulse,
  office: Building,
  admin: Landmark,
};

export default function SpecializationPicker({ value, onChange, invalid, groups = SPECIALIZATION_GROUPS }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const rootRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, items: g.items.filter((i) => !q || i.toLowerCase().includes(q) || g.label.toLowerCase().includes(q)) }))
        .filter((g) => g.items.length > 0),
    [groups, q]
  );
  const flat = useMemo(() => filtered.flatMap((g) => g.items), [filtered]);
  const exact = flat.some((i) => i.toLowerCase() === q);
  const customText = query.trim();
  const showCustom = customText.length > 1 && !exact;
  const total = flat.length + (showCustom ? 1 : 0);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    setTimeout(() => searchRef.current?.focus(), 0);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => { setCursor(0); }, [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${cursor}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const pick = (v) => {
    onChange(v);
    setOpen(false);
    setQuery("");
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, total - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (cursor < flat.length) pick(flat[cursor]);
      else if (showCustom) pick(customText);
    } else if (e.key === "Escape") { setOpen(false); }
  };

  const selectedGroup = value ? specializationGroup(value, groups) : null;
  const SelIcon = selectedGroup ? GROUP_ICONS[selectedGroup.key] || Tag : Tag;
  let idx = -1;

  return (
    <div className={`sp-root ${open ? "open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className={`sp-trigger ${invalid ? "invalid" : ""} ${value ? "has-value" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {value ? (
          <span className={`sp-selected sp-t-${selectedGroup?.tone || "slate"}`}>
            <span className="sp-selected-icon"><SelIcon size={14} /></span>
            <span className="sp-selected-text">
              <strong>{value}</strong>
              <small>{selectedGroup ? selectedGroup.label : "Custom specialization"}</small>
            </span>
          </span>
        ) : (
          <span className="sp-placeholder"><Tag size={15} /> Choose a specialization</span>
        )}
        {value && (
          <span
            className="sp-clear"
            role="button"
            tabIndex={-1}
            title="Clear"
            onClick={(e) => { e.stopPropagation(); onChange(""); }}
          >
            <X size={13} />
          </span>
        )}
        <ChevronDown size={16} className="sp-chevron" />
      </button>

      {open && (
        <div className="sp-pop" role="listbox">
          <div className="sp-search">
            <Search size={15} />
            <input
              ref={searchRef}
              placeholder="Search or type a new specialization…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
            />
            <span className="sp-count">{flat.length}</span>
          </div>

          {!q && (
            <div className="sp-groups-bar">
              {groups.map((g) => {
                const GIcon = GROUP_ICONS[g.key] || Tag;
                return (
                  <button
                    key={g.key}
                    type="button"
                    className={`sp-group-pill sp-t-${g.tone}`}
                    onClick={() => setQuery(g.label)}
                  >
                    <GIcon size={12} /> {g.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="sp-list" ref={listRef}>
            {filtered.map((g) => {
              const GIcon = GROUP_ICONS[g.key] || Tag;
              return (
                <div key={g.key} className={`sp-group sp-t-${g.tone}`}>
                  <div className="sp-group-head">
                    <span className="sp-group-icon"><GIcon size={13} /></span>
                    {g.label}
                    <span className="sp-group-count">{g.items.length}</span>
                  </div>
                  {g.items.map((item) => {
                    idx += 1;
                    const my = idx;
                    const active = value === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        data-idx={my}
                        className={`sp-option ${active ? "selected" : ""} ${cursor === my ? "cursor" : ""}`}
                        onMouseEnter={() => setCursor(my)}
                        onClick={() => pick(item)}
                      >
                        <span className="sp-dot" />
                        <span className="sp-option-text">{item}</span>
                        {active && <Check size={15} className="sp-check" />}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {showCustom && (
              <button
                type="button"
                data-idx={flat.length}
                className={`sp-option sp-custom ${cursor === flat.length ? "cursor" : ""}`}
                onMouseEnter={() => setCursor(flat.length)}
                onClick={() => pick(customText)}
              >
                <Plus size={15} /> Use “<strong>{customText}</strong>” as a new specialization
              </button>
            )}

            {flat.length === 0 && !showCustom && <div className="sp-empty">Type at least two letters to add your own.</div>}
          </div>

          <div className="sp-foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
            <span><kbd>Enter</kbd> select</span>
            <span><kbd>Esc</kbd> close</span>
          </div>
        </div>
      )}
    </div>
  );
}
