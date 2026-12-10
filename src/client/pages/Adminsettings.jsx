import { useState, useEffect } from "react";
import { adminEndpoints } from "../api/adminEndpoints";

/**
 * Feature switches the administrator can flip at runtime.
 *
 * Each entry maps a system_settings key to how it is presented. Adding a new
 * switch here and seeding the key in the migration is all that is needed —
 * no new endpoint per setting.
 */
const TOGGLES = [
  {
    key: "messaging_enabled",
    label: "Internal Messaging",
    description:
      "Lets users open the message icon in the navigation bar and send messages to each other. When turned off the icon is hidden and the messaging API stops accepting requests.",
  },
];

export default function AdminSettings() {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [repeatMonths, setRepeatMonths] = useState("6");
  const [repeatMax, setRepeatMax] = useState("0");
  const [repeatSaving, setRepeatSaving] = useState(false);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      const res = await adminEndpoints.getSettings();
      const rows = res.data.settings || [];
      const map = {};
      for (const row of rows) map[row.setting_key] = row.setting_value;
      setSettings(map);
      if (map.repeat_order_months) setRepeatMonths(map.repeat_order_months);
      if (map.repeat_order_max_total !== undefined) setRepeatMax(map.repeat_order_max_total);
    } catch {
      setError("Failed to load feature settings");
    } finally {
      setLoading(false);
    }
  };

  const toggle = async (key, nextValue) => {
    setSavingKey(key);
    setError("");
    setNotice("");

    // Optimistic: flip immediately, roll back if the request fails.
    const previous = settings[key];
    setSettings((prev) => ({ ...prev, [key]: String(nextValue) }));

    try {
      await adminEndpoints.updateSetting(key, String(nextValue));
      setNotice(
        `${TOGGLES.find((t) => t.key === key)?.label || key} ${nextValue ? "enabled" : "disabled"}. Users will see the change after their next page load.`
      );
    } catch (err) {
      setSettings((prev) => ({ ...prev, [key]: previous }));
      setError(err.response?.data?.message || "Failed to save the setting");
    } finally {
      setSavingKey(null);
    }
  };

  const saveRepeat = async () => {
    const months = parseInt(repeatMonths, 10);
    const max = parseFloat(repeatMax || "0");
    setError("");
    setNotice("");
    if (!Number.isInteger(months) || months < 1 || months > 60) {
      setError("Repeat-order period must be between 1 and 60 months.");
      return;
    }
    if (!(max >= 0)) {
      setError("Repeat-order limit must be zero or more.");
      return;
    }
    setRepeatSaving(true);
    try {
      await adminEndpoints.updateSetting("repeat_order_months", String(months));
      await adminEndpoints.updateSetting("repeat_order_max_total", String(max));
      setNotice(`Repeat orders: last ${months} month${months > 1 ? "s" : ""}${max > 0 ? `, up to Rs. ${max.toLocaleString("en-LK")}` : ", no amount limit"}.`);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save repeat-order settings");
    } finally {
      setRepeatSaving(false);
    }
  };

  if (loading) return <div className="adm-card">Loading settings…</div>;

  return (
    <div className="adm-card">
      <div className="adm-panel-header">
        <h3>Optional Features</h3>
      </div>
      <p className="adm-setting-intro">
        Turn optional features on or off for everyone using the system.
      </p>

      {error && <div className="adm-setting-msg error">{error}</div>}
      {notice && <div className="adm-setting-msg success">{notice}</div>}

      <div className="adm-settings-list">
        {TOGGLES.map(({ key, label, description }) => {
          const enabled = settings[key] !== "false";
          const busy = savingKey === key;

          return (
            <div className="adm-setting-row" key={key}>
              <div className="adm-setting-info">
                <div className="adm-setting-label">
                  {label}
                  <span className={`adm-setting-state ${enabled ? "on" : "off"}`}>
                    {enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <p className="adm-setting-desc">{description}</p>
              </div>

              <button
                type="button"
                className={`adm-switch ${enabled ? "is-on" : ""}`}
                onClick={() => toggle(key, !enabled)}
                disabled={busy}
                role="switch"
                aria-checked={enabled}
                aria-label={`${enabled ? "Disable" : "Enable"} ${label}`}
              >
                <span className="adm-switch-knob" />
              </button>
            </div>
          );
        })}

        <div className="adm-setting-row adm-setting-row-stack">
          <div className="adm-setting-info">
            <div className="adm-setting-label">Repeat Orders</div>
            <p className="adm-setting-desc">
              Supply Branch can repeat a purchase order from this many months back (counted from the PO date),
              skipping quotations, TEC and committee. Set a maximum total, or 0 for no limit.
            </p>
            <div className="adm-repeat-grid">
              <label>
                Look-back period (months)
                <input type="number" min="1" max="60" value={repeatMonths} onChange={(e) => setRepeatMonths(e.target.value)} />
              </label>
              <label>
                Maximum total per repeat order (Rs.)
                <input type="number" min="0" step="0.01" value={repeatMax} onChange={(e) => setRepeatMax(e.target.value)} />
              </label>
              <button type="button" className="adm-btn adm-btn-primary" onClick={saveRepeat} disabled={repeatSaving}>
                {repeatSaving ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
