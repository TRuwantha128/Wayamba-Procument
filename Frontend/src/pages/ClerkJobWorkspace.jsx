import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Search,
  ClipboardList,
  Table2,
  Paperclip,
  Tag,
} from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import QuotationLetterStage from "../components/QuotationLetterStage";
import QuotationRegister from "../components/QuotationRegister";
import { JobDocuments } from "../components/RequestDocuments";
import ProcurementSchedule from "./Procurementschedule";
import useSupplierCategories from "../hooks/useSupplierCategories";
import {
  JOB_STEPS,
  getJobStatusMeta,
  getJobDepartments,
  getJobDepartmentList,
  isProcurementStage,
} from "../utils/clerkJobs";
import "./ClerkjobDashboard.css";
import "./ClerkJobWorkspace.css";

export default function ClerkJobWorkspace() {
  const { names: supplierCategories } = useSupplierCategories();
  const { jobId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [job, setJob] = useState(location.state?.job || null);
  const [loading, setLoading] = useState(!location.state?.job);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [step, setStep] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState(location.state?.job?.supplier_category || "");
  const [loadedCategory, setLoadedCategory] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [supplierSearch, setSupplierSearch] = useState("");

  const [tab, setTab] = useState("register");
  const [scheduleKey, setScheduleKey] = useState(0);
  const [focusSupplierId, setFocusSupplierId] = useState(null);

  useEffect(() => {
    loadJob(true);
  }, [jobId]);

  const fetchJob = async () => {
    const res = await api.get("/procurement/jobs/assigned");
    const data = res.data.data || res.data;
    const list = Array.isArray(data) ? data : [];
    return list.find((j) => String(j.id) === String(jobId)) || null;
  };

  const loadSuppliersFor = async (currentJob, category) => {
    setCategoryLoading(true);
    setError("");
    try {
      const res = await api.post(`/procurement/jobs/${currentJob.id}/select-category`, { category });
      const data = res.data.data || res.data;
      setSuppliers(Array.isArray(data) ? data : []);
      setLoadedCategory(category);
      return true;
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load suppliers");
      return false;
    } finally {
      setCategoryLoading(false);
    }
  };

  const loadJob = async (initWizard = false) => {
    try {
      const found = await fetchJob();
      if (!found) {
        setNotFound(true);
        return;
      }
      setJob(found);
      if (!initWizard) return;
      if (isProcurementStage(found.status)) {
        setStep(3);
        return;
      }
      if (found.status === "CATEGORY_SELECTED" && found.supplier_category) {
        setSelectedCategory(found.supplier_category);
        const ok = await loadSuppliersFor(found, found.supplier_category);
        setStep(ok ? 1 : 0);
        return;
      }
      setStep(0);
    } catch (err) {
      setError("Failed to load job");
    } finally {
      setLoading(false);
    }
  };

  const inProcurement = job ? isProcurementStage(job.status) : false;
  const statusMeta = getJobStatusMeta(job?.status);
  const selectedSuppliers = suppliers.filter((s) => selectedSupplierIds.includes(s.id));

  const filteredSuppliers = useMemo(() => {
    const term = supplierSearch.trim().toLowerCase();
    if (!term) return suppliers;
    return suppliers.filter((s) =>
      [s.name, s.email, s.category].join(" ").toLowerCase().includes(term)
    );
  }, [suppliers, supplierSearch]);

  const canReach = (index) => {
    if (inProcurement) return index === 3;
    if (index === 0) return true;
    if (index === 1) return !!selectedCategory && loadedCategory === selectedCategory;
    if (index === 2) return selectedSupplierIds.length > 0 && loadedCategory === selectedCategory;
    return false;
  };

  const stepState = (index) => {
    if (inProcurement) return index < 3 ? "done" : "current";
    if (index === step) return "current";
    if (index < step) return "done";
    return "upcoming";
  };

  const goToSuppliers = async () => {
    if (!selectedCategory) return;
    if (loadedCategory !== selectedCategory) {
      setSelectedSupplierIds([]);
      setSupplierSearch("");
      const ok = await loadSuppliersFor(job, selectedCategory);
      if (!ok) return;
    }
    setStep(1);
  };

  const toggleSupplier = (id) => {
    setSelectedSupplierIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const allVisibleSelected =
    filteredSuppliers.length > 0 && filteredSuppliers.every((s) => selectedSupplierIds.includes(s.id));

  const toggleAllVisible = (checked) => {
    const ids = filteredSuppliers.map((s) => s.id);
    setSelectedSupplierIds((prev) =>
      checked ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id))
    );
  };

  const handleLettersSent = async (count) => {
    setSuccessMsg(`Quotation requests sent to ${count} supplier${count !== 1 ? "s" : ""}. Track responses in the Quotation Register.`);
    setTab("register");
    await loadJob(false);
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openScheduleTab = (supplierId) => {
    setFocusSupplierId(supplierId || null);
    setTab("schedule");
    if (!supplierId) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loading) return <div className="loading-state">Loading...</div>;

  if (notFound || !job) {
    return (
      <div className="cjw-page">
        <button type="button" className="cjw-back" onClick={() => navigate("/clerk-jobs")}>
          <ArrowLeft size={16} /> Back to Delivery Jobs
        </button>
        <div className="cjw-empty-state">
          <h2>Job not available</h2>
          <p>This job is not assigned to you or is no longer active.</p>
        </div>
      </div>
    );
  }

  const itemCount = job.items?.length || 0;
  const departments = getJobDepartments(job);
  const departmentCount = getJobDepartmentList(job).length;

  return (
    <div className="cjw-page">
      <nav className="cjw-breadcrumb">
        <button type="button" className="cjw-back" onClick={() => navigate("/clerk-jobs")}>
          <ArrowLeft size={16} /> Delivery Jobs
        </button>
        <ChevronRight size={14} className="cjw-crumb-sep" />
        <span className="cjw-crumb-current">{job.job_number}</span>
      </nav>

      <header className="cjw-header">
        <div className="cjw-header-main">
          <div className="cjw-header-top">
            <h1 className="cjw-title">{job.job_number}</h1>
            <span className={`cj-status cj-tone-${statusMeta.tone}`}>{statusMeta.label}</span>
          </div>
          <div className="cjw-header-meta">
            <span><strong>Method</strong> {job.procurement_method || "—"}</span>
            <span><strong>{departmentCount > 1 ? "Departments" : "Department"}</strong> {departments || "No Department"}</span>
            <span><strong>Items</strong> {itemCount}</span>
            {(job.supplier_category || loadedCategory) && (
              <span><strong>Category</strong> {job.supplier_category || loadedCategory}</span>
            )}
          </div>
          <div className="cjw-header-items">
            {job.items?.map((item, idx) => (
              <span key={idx} className="cjw-item-chip">
                {item.item_name}
                {item.quantity ? <em>× {item.quantity}</em> : null}
              </span>
            ))}
          </div>
        </div>
      </header>

      <ol className="cjw-stepper">
        {JOB_STEPS.map((s, i) => {
          const state = stepState(i);
          const reachable = canReach(i) && state !== "current";
          return (
            <li key={s.key} className={`cjw-step cjw-step-${state}`}>
              <button
                type="button"
                className="cjw-step-btn"
                disabled={!reachable}
                onClick={() => reachable && setStep(i)}
              >
                <span className="cjw-step-dot">{state === "done" ? <Check size={15} /> : i + 1}</span>
                <span className="cjw-step-text">
                  <span className="cjw-step-label">{s.label}</span>
                  <span className="cjw-step-sub">{s.sub}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {error && <Alert type="error">{error}</Alert>}
      {successMsg && <Alert type="success">{successMsg}</Alert>}

      {!inProcurement && step === 0 && (
        <section className="cjw-panel">
          <div className="cjw-panel-head">
            <h2>Select Supplier Category</h2>
            <p>Choose the category that matches the items in this job. Suppliers are listed from this category in the next step.</p>
          </div>
          <div className="cjw-panel-body">
            <div className="cjw-category-grid" role="radiogroup">
              {supplierCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="radio"
                  aria-checked={selectedCategory === cat}
                  className={`cjw-category ${selectedCategory === cat ? "selected" : ""}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  <Tag size={18} />
                  <span>{cat}</span>
                  {selectedCategory === cat && <Check size={16} className="cjw-category-check" />}
                </button>
              ))}
            </div>
            <div className="cjw-docs">
              <JobDocuments items={job.items || []} />
            </div>
          </div>
          <div className="cjw-panel-foot">
            <button type="button" className="cjw-btn cjw-btn-ghost" onClick={() => navigate("/clerk-jobs")}>
              Cancel
            </button>
            <button
              type="button"
              className="cjw-btn cjw-btn-primary"
              disabled={!selectedCategory || categoryLoading}
              onClick={goToSuppliers}
            >
              {categoryLoading ? "Loading suppliers..." : "Next: Select Suppliers"}
              {!categoryLoading && <ChevronRight size={16} />}
            </button>
          </div>
        </section>
      )}

      {!inProcurement && step === 1 && (
        <section className="cjw-panel">
          <div className="cjw-panel-head">
            <h2>Select Suppliers</h2>
            <p>Choose which <strong>{selectedCategory}</strong> suppliers will receive a quotation request.</p>
          </div>
          <div className="cjw-panel-body">
            <div className="cjw-table-toolbar">
              <div className="cj-search">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search suppliers..."
                  value={supplierSearch}
                  onChange={(e) => setSupplierSearch(e.target.value)}
                />
              </div>
              <span className="cjw-selected-count">
                {selectedSupplierIds.length} of {suppliers.length} selected
              </span>
            </div>

            {suppliers.length === 0 ? (
              <div className="clerk-empty-suppliers">No suppliers available in this category</div>
            ) : (
              <div className="clerk-suppliers-wrapper">
                <table className="clerk-suppliers-table">
                  <thead>
                    <tr>
                      <th>
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={(e) => toggleAllVisible(e.target.checked)}
                        />
                      </th>
                      <th>SUPPLIER NAME</th>
                      <th>EMAIL</th>
                      <th>CATEGORY</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSuppliers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="clerk-empty-row">No suppliers match your search</td>
                      </tr>
                    ) : (
                      filteredSuppliers.map((sup) => (
                        <tr
                          key={sup.id}
                          className={`cjw-sup-row ${selectedSupplierIds.includes(sup.id) ? "selected" : ""}`}
                          onClick={() => toggleSupplier(sup.id)}
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedSupplierIds.includes(sup.id)}
                              onChange={() => toggleSupplier(sup.id)}
                            />
                          </td>
                          <td className="sup-name">{sup.name}</td>
                          <td className="sup-email">{sup.email}</td>
                          <td>{sup.category}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="cjw-panel-foot">
            <button type="button" className="cjw-btn cjw-btn-ghost" onClick={() => setStep(0)}>
              <ArrowLeft size={16} /> Back
            </button>
            <button
              type="button"
              className="cjw-btn cjw-btn-primary"
              disabled={selectedSupplierIds.length === 0}
              onClick={() => setStep(2)}
            >
              Next: Quotation Letters <ChevronRight size={16} />
            </button>
          </div>
        </section>
      )}

      {!inProcurement && step === 2 && (
        <section className="cjw-panel">
          <div className="cjw-panel-head">
            <h2>Generate Quotation Letters</h2>
            <p>Set the deadline, preview the letter, then send the quotation request to the selected suppliers.</p>
          </div>
          <div className="cjw-panel-body">
            <div className="cjw-recipients">
              <span className="cjw-recipients-label">Recipients ({selectedSuppliers.length})</span>
              <div className="cjw-recipients-list">
                {selectedSuppliers.map((s) => (
                  <span key={s.id} className="cjw-recipient">
                    {s.name}
                    <em>{s.email}</em>
                  </span>
                ))}
              </div>
            </div>
            <QuotationLetterStage
              key={selectedSupplierIds.join("-")}
              selectedJob={job}
              selectedSupplierIds={selectedSupplierIds}
              suppliers={suppliers}
              onSent={handleLettersSent}
            />
          </div>
          <div className="cjw-panel-foot">
            <button type="button" className="cjw-btn cjw-btn-ghost" onClick={() => setStep(1)}>
              <ArrowLeft size={16} /> Back to Suppliers
            </button>
          </div>
        </section>
      )}

      {inProcurement && (
        <section className="cjw-panel">
          <div className="cjw-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "register"}
              className={`cjw-tab ${tab === "register" ? "active" : ""}`}
              onClick={() => setTab("register")}
            >
              <ClipboardList size={16} /> Quotation Register
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "schedule"}
              className={`cjw-tab ${tab === "schedule" ? "active" : ""}`}
              onClick={() => openScheduleTab(null)}
            >
              <Table2 size={16} /> Price Schedule & TEC
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "documents"}
              className={`cjw-tab ${tab === "documents" ? "active" : ""}`}
              onClick={() => setTab("documents")}
            >
              <Paperclip size={16} /> Request Documents
            </button>
          </div>

          <div className="cjw-panel-body">
            {tab === "register" && (
              <QuotationRegister
                jobId={job.id}
                onOpenSchedule={openScheduleTab}
                onChanged={() => setScheduleKey((k) => k + 1)}
              />
            )}
            {tab === "schedule" && (
              <ProcurementSchedule
                key={scheduleKey}
                jobId={job.id}
                jobNumber={job.job_number}
                jobTitle={job.items?.map((i) => i.item_name).join(", ")}
                focusSupplierId={focusSupplierId}
                onWinnerSelected={() => loadJob(false)}
              />
            )}
            {tab === "documents" && <JobDocuments items={job.items || []} defaultOpen />}
          </div>
        </section>
      )}
    </div>
  );
}
