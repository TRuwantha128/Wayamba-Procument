import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "../api/client";
import Input from "../components/Input";
import Select from "../components/Select";
import Button from "../components/Button";
import Alert from "../components/Alert";
import "./Auth.css";

export default function Register({ setUser }) {
  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    role: "REQUESTING_OFFICER",
    faculty: "",
    department: "",
  });
  const [error, setError]     = useState("");
  const [loading, setLoading] = useState(false);
  const [faculties, setFaculties] = useState([]);
  const [roles, setRoles]         = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get("/admin/faculties/public")
      .then((r) => setFaculties(r.data.faculties || []))
      .catch(() => {});

    api.get("/admin/roles/public")
      .then((r) => setRoles(r.data.roles || []))
      .catch(() => {});
  }, []);

  const selectedRole = roles.find((r) => r.role_key === formData.role);
  const rolePerms = (selectedRole?.permissions || []).map((p) => String(p).toUpperCase());
  const showFaculty    = !!selectedRole?.requires_faculty;
  const showDepartment = showFaculty && rolePerms.includes("SUBMIT_REQUESTS") && !rolePerms.includes("APPROVE_REQUESTS") && !!formData.faculty;

  const selectedFaculty = faculties.find(
    (f) => String(f.id) === String(formData.faculty)
  );
  const availableDepartments = Array.isArray(selectedFaculty?.departments)
    ? selectedFaculty.departments
    : [];

  const facultyOptions = faculties.map((f) => ({
    value: String(f.id),
    label: f.location ? `${f.name} (${f.location})` : f.name,
  }));

  const roleOptions = roles.length > 0
  ? roles
      .filter((r) => {
        const perms = (r.permissions || []).map((p) => p.toUpperCase());
        const isSupplyBranch = ["VIEW_PROCUREMENT", "MANAGE_QUOTATIONS", "MANAGE_SUPPLIERS"].some((p) => perms.includes(p));
        return isSupplyBranch || !perms.includes("MANAGE_ASSISTANT");
      })
      .map((r) => ({
        value: r.role_key,
        label: r.location_name ? `${r.display_name} (${r.location_name})` : r.display_name,
      }))
    : [
        { value: "REQUESTING_OFFICER",        label: "Requesting Officer" },
        { value: "DIRECTOR_ICT_KULIYAPITIYA", label: "Director ICT (Kuliyapitiya)" },
        { value: "DIRECTOR_ICT_MAKANDURA",    label: "Director ICT (Makandura)" },
        { value: "MAINTENANCE_ENGINEER",      label: "Maintenance Engineer" },
        { value: "SPECIFICATION_CHECKER",     label: "Specification Checker" },
        { value: "DEAN",                      label: "Dean" },
        { value: "REGISTRAR",                 label: "Registrar" },
        { value: "BURSAR",                    label: "Bursar" },
        { value: "VICE_CHANCELLOR",           label: "Vice Chancellor" },
        { value: "SUPPLY_BRANCH",             label: "Supply Branch" },
        { value: "SUBJECT_CLERK",             label: "Subject Clerk" },
        { value: "TEC_BOARD_MEMBER",          label: "TEC Board Member" },
        { value: "MINOR_COMMITTEE_MEMBER",    label: "Minor Committee Member" },
        { value: "MAJOR_COMMITTEE_MEMBER",    label: "Major Committee Member" },
      ];

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === "faculty" ? { department: "" } : {}),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!formData.fullName.trim()) return setError("Full name is required");
    if (!formData.email.trim())    return setError("Email is required");
    if (formData.password.length < 6) return setError("Password must be at least 6 characters");
    if (formData.password !== formData.confirmPassword) return setError("Passwords do not match");
    if (showFaculty && !formData.faculty)   return setError("Faculty is required");
    if (showDepartment && !formData.department) return setError("Department is required");

    setLoading(true);
    try {
      await api.post("/auth/register", {
        fullName:   formData.fullName,
        email:      formData.email,
        password:   formData.password,
        role:       formData.role,
        faculty:    selectedFaculty?.name || null,
        department: formData.department || null,
      });
      navigate("/login", {
        state: { message: "Registration successful! Please wait for admin approval before logging in." }
      });
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-background"></div>
      <div className="auth-content">
        <div className="auth-card auth-card-register">
          <div className="auth-header">
            <div className="header-icon">📝</div>
            <h1>Create Account</h1>
            <p>Join the Procurement Portal</p>
          </div>

          {error && <Alert type="error">{error}</Alert>}

          <form onSubmit={handleSubmit}>
            <Input type="text" label="Full Name" name="fullName" value={formData.fullName} onChange={handleChange} required placeholder="John Doe" />
            <Input type="email" label="Email Address" name="email" value={formData.email} onChange={handleChange} required placeholder="your.email@university.edu" />

            <Select label="Role" name="role" value={formData.role} onChange={handleChange} options={roleOptions} />

            {showFaculty && (
              <div className="form-highlight">
                <Select
                  label="Faculty"
                  name="faculty"
                  value={formData.faculty}
                  onChange={handleChange}
                  options={[{ value: "", label: "Select Faculty..." }, ...facultyOptions]}
                  required
                />
              </div>
            )}

            {showDepartment && (
              <div className="form-highlight">
                <Select
                  label="Department"
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  options={[
                    { value: "", label: "Select Department..." },
                    ...availableDepartments.map((d) => ({ value: d.name, label: d.name })),
                  ]}
                  required
                />
              </div>
            )}

            <div className="form-row-double">
              <Input type="password" label="Password" name="password" value={formData.password} onChange={handleChange} required placeholder="••••••••" />
              <Input type="password" label="Confirm Password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} required placeholder="••••••••" />
            </div>

            <Button type="submit" disabled={loading} className="full-width">
              {loading ? "Creating Account..." : "Create Account"}
            </Button>
          </form>

          <div className="auth-footer">
            <p>Already have an account? <Link to="/login">Sign in here</Link></p>
          </div>
        </div>
      </div>
    </div>
  );
}