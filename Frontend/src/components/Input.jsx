import "./components.css";

export default function Input({ label, error, ...props }) {
  return (
    <div className={`form-group${error ? " has-error" : ""}`}>
      {label && <label>{label}</label>}
      <input {...props} />
      {error && <span className="error">{error}</span>}
    </div>
  );
}