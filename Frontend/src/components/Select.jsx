import "./components.css";

export default function Select({ label, options, error, placeholder, ...props }) {
  return (
    <div className="form-group">
      {label && <label>{label}</label>}
      <select {...props}>
        {placeholder !== false && (
          <option value="">Select...</option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <span className="error">{error}</span>}
    </div>
  );
}