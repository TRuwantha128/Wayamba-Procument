import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import "./components.css";

export default function Input({ label, error, type, ...props }) {
  const [show, setShow] = useState(false);
  const isPassword = type === "password";
  return (
    <div className={`form-group${error ? " has-error" : ""}`}>
      {label && <label>{label}</label>}
      {isPassword ? (
        <div className="input-password">
          <input {...props} type={show ? "text" : "password"} />
          <button
            type="button"
            className="input-eye"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            title={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      ) : (
        <input {...props} type={type} />
      )}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
