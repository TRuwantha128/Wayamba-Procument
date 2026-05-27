import { useState, useEffect } from "react";
import api from "../api/client";
import Card from "../components/Card";
import Alert from "../components/Alert";
import QuotationLetterStage from "../components/QuotationLetterStage";
import ProcurementSchedule from "./ProcurementSchedule";
import "./ClerkJobDashboard.css";

const SUPPLIER_CATEGORIES = [
  "IT Equipment",
  "Electrical Equipment",
  "Laboratory Equipment",
  "Furniture",
  "Office Equipment",
];

export default function ClerkJobDashboard({ user }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedJob, setSelectedJob] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [stage, setStage] = useState("select-category");

  useEffect(() => {
    loadJobs();
  }, []);

  const loadJobs = async () => {
    try {
      const res = await api.get("/procurement/jobs/assigned");
      const data = res.data.data || res.data;
      setJobs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError("Failed to load jobs");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectJob = async (job) => {
    if (!job) {
      setSelectedJob(null);
      setSelectedCategory("");
      setSuppliers([]);
      setSelectedSupplierIds([]);
      setSuccessMsg("");
      setError("");
      setStage("select-category");
      return;
    }

    setSelectedJob(job);
    setSelectedSupplierIds([]);
    setSuccessMsg("");
    setError("");

    if (job.status === "IN_PROCUREMENT" || job.status === "QUOTATION_EVALUATED") {
      setSelectedCategory("");
      setSuppliers([]);
      setStage("procurement-schedule");
      return;
    }

    // If category is already saved on the job, restore it and load suppliers
    if (job.status === "CATEGORY_SELECTED" && job.supplier_category) {
      setSelectedCategory(job.supplier_category);
      setCategoryLoading(true);
      try {
        const res = await api.post(`/procurement/jobs/${job.id}/select-category`, {
          category: job.supplier_category,
        });
        const data = res.data.data || res.data;
        setSuppliers(Array.isArray(data) ? data : []);
        setStage("select-suppliers");
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load suppliers");
        setStage("select-category");
      } finally {
        setCategoryLoading(false);
      }
      return;
    }

    // Default: fresh start
    setSelectedCategory("");
    setSuppliers([]);
    setStage("select-category");
  };

  const handleCategoryChange = async (category) => {
    setSelectedCategory(category);
    setSuppliers([]);
    setSelectedSupplierIds([]);
    if (!category) return;
    setCategoryLoading(true);
    try {
      const res = await api.post(`/procurement/jobs/${selectedJob.id}/select-category`, {
        category,
      });
      const data = res.data.data || res.data;
      setSuppliers(Array.isArray(data) ? data : []);
      setStage("select-suppliers");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load suppliers");
    } finally {
      setCategoryLoading(false);
    }
  };

  const toggleSupplier = (id) => {
    setSelectedSupplierIds((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleNextStage = () => {
    if (stage === "select-suppliers" && selectedSupplierIds.length > 0) {
      setStage("generate-quotation");
    }
  };

  const handleSaveSuppliers = async () => {
    if (!selectedJob || selectedSupplierIds.length === 0) return;
    setSaveLoading(true);
    setError("");
    try {
      await api.post(`/procurement/jobs/${selectedJob.id}/select-suppliers`, {
        supplierIds: selectedSupplierIds,
      });
      setSuccessMsg("Suppliers and quotation letter sent successfully");
      loadJobs();
      handleSelectJob(null);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save suppliers");
    } finally {
      setSaveLoading(false);
    }
  };

  const getStatusBadge = (status) => {
    const statuses = {
      CLERK_ASSIGNED: "badge-info",
      CATEGORY_SELECTED: "badge-info",
      IN_PROCUREMENT: "badge-warning",
      QUOTATION_EVALUATED: "badge-success",
      COMPLETED: "badge-success",
    };
    return statuses[status] || "badge-info";
  };

  if (loading) return <div className="loading-state">Loading...</div>;

  return (
    <div className="clerk-dashboard-page">

      {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}
      {successMsg && <Alert type="success" onClose={() => setSuccessMsg("")}>{successMsg}</Alert>}

      <div className="clerk-table-card">
        <div className="clerk-table-header">
          <span className="clerk-table-title">PROCUREMENT JOBS</span>
          <span className="clerk-table-count">{jobs.length} records</span>
        </div>

        <table className="clerk-jobs-table">
          <thead>
            <tr>
              <th>REQUEST ID</th>
              <th>PROCUREMENT METHOD</th>
              <th>ITEMS</th>
              <th>DEPARTMENT</th>
              <th>STATUS</th>
              <th>ACTION</th>
            </tr>
          </thead>
          <tbody>
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={6} className="clerk-empty-row">No jobs assigned</td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job.id} className={selectedJob?.id === job.id ? "active-row" : ""}>
                  <td className="clerk-job-id">{job.job_number}</td>
                  <td>{job.procurement_method}</td>
                  <td className="clerk-items-cell">
                    {job.items?.length > 0
                      ? job.items.map((item) => `• ${item.item_name}`).join("  ")
                      : "—"}
                  </td>
                  <td>{job.items?.length > 0 ? job.items[0].department : "—"}</td>
                  <td>
                    <span className={`clerk-status-badge ${getStatusBadge(job.status)}`}>
                      {job.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="clerk-action-cell">
                    {selectedJob?.id === job.id ? (
                      <button
                        className="clerk-action-btn close"
                        onClick={() => handleSelectJob(null)}
                        title="Close"
                      >
                        ✕
                      </button>
                    ) : (
                      <button
                        className="clerk-action-btn view"
                        onClick={() => handleSelectJob(job)}
                        title="Process"
                      >
                        ▶
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedJob && (
        <div className="clerk-workflow-card">
          <div className="clerk-workflow-header">
            <div>
              <div className="clerk-workflow-title">Processing: {selectedJob.job_number}</div>
              <div className="clerk-workflow-items">
                {selectedJob.items?.map((item, idx) => (
                  <span key={idx} className="clerk-item-tag">{item.item_name}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="clerk-workflow-body">
            <div className="clerk-stages">

              {stage === "procurement-schedule" ? (
                <div className="clerk-stage active">
                  <div className="clerk-stage-marker">10</div>
                  <div className="clerk-stage-content">
                    <div className="clerk-stage-title">Procurement Schedule</div>
                    <div className="clerk-stage-sub">Enter supplier quotations and select the best supplier</div>
                    <ProcurementSchedule
                      jobId={selectedJob.id}
                      jobNumber={selectedJob.job_number}
                      jobTitle={selectedJob.items?.map(i => i.item_name).join(", ")}
                      user={user}
                      onWinnerSelected={() => { loadJobs(); }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  {/* Stage 1 — Select Category */}
                  <div className={`clerk-stage ${stage !== "select-category" ? "completed" : "active"}`}>
                    <div className="clerk-stage-marker">
                      {stage !== "select-category" ? "✓" : "1"}
                    </div>
                    <div className="clerk-stage-content">
                      <div className="clerk-stage-title">Select Category</div>
                      <div className="clerk-stage-sub">Choose the supplier category for these items</div>

                      {stage === "select-category" && (
                        <select
                          className="clerk-category-select"
                          value={selectedCategory}
                          onChange={(e) => handleCategoryChange(e.target.value)}
                        >
                          <option value="">Choose a category...</option>
                          {SUPPLIER_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      )}

                      {stage !== "select-category" && (
                        <div className="clerk-stage-done">
                          <span className="clerk-done-label">CATEGORY:</span>
                          <span className="clerk-done-value">{selectedCategory}</span>
                          {stage === "select-suppliers" && (
                            <button
                              className="clerk-change-btn"
                              onClick={() => {
                                setSelectedCategory("");
                                setSuppliers([]);
                                setSelectedSupplierIds([]);
                                setStage("select-category");
                              }}
                            >
                              CHANGE
                            </button>
                          )}
                        </div>
                      )}

                      {categoryLoading && (
                        <div className="clerk-loading-text">Loading suppliers...</div>
                      )}
                    </div>
                  </div>

                  {/* Stage 2 — Select Suppliers */}
                  {selectedCategory && (
                    <div className={`clerk-stage ${stage === "generate-quotation" ? "completed" : stage === "select-suppliers" ? "active" : "disabled"}`}>
                      <div className="clerk-stage-marker">
                        {stage === "generate-quotation" ? "✓" : "2"}
                      </div>
                      <div className="clerk-stage-content">
                        <div className="clerk-stage-title">Select Suppliers</div>
                        <div className="clerk-stage-sub">Choose suppliers from the {selectedCategory} category</div>

                        {categoryLoading && (
                          <div className="clerk-loading-text">Loading suppliers...</div>
                        )}

                        {suppliers.length > 0 && stage === "select-suppliers" && (
                          <div className="clerk-suppliers-wrapper">
                            <table className="clerk-suppliers-table">
                              <thead>
                                <tr>
                                  <th>
                                    <input
                                      type="checkbox"
                                      checked={selectedSupplierIds.length === suppliers.length && suppliers.length > 0}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedSupplierIds(suppliers.map(s => s.id));
                                        } else {
                                          setSelectedSupplierIds([]);
                                        }
                                      }}
                                    />
                                  </th>
                                  <th>SUPPLIER NAME</th>
                                  <th>EMAIL</th>
                                  <th>CATEGORY</th>
                                </tr>
                              </thead>
                              <tbody>
                                {suppliers.map((sup) => (
                                  <tr key={sup.id} className={selectedSupplierIds.includes(sup.id) ? "selected" : ""}>
                                    <td>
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
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {selectedCategory && !categoryLoading && suppliers.length === 0 && stage === "select-suppliers" && (
                          <div className="clerk-empty-suppliers">No suppliers available in this category</div>
                        )}

                        {stage === "generate-quotation" && (
                          <div className="clerk-stage-done">
                            <span className="clerk-done-label">Suppliers:</span>
                            <span className="clerk-done-value">{selectedSupplierIds.length} selected</span>
                          </div>
                        )}

                        {suppliers.length > 0 && stage === "select-suppliers" && (
                          <div className="clerk-selected-count">
                            {selectedSupplierIds.length} supplier{selectedSupplierIds.length !== 1 ? "s" : ""} selected
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {stage === "select-suppliers" && selectedSupplierIds.length > 0 && (
                    <div className="clerk-workflow-actions">
                      <button className="clerk-btn-primary" onClick={handleNextStage}>
                        Continue to Letters →
                      </button>
                    </div>
                  )}

                  {/* Stage 3 — Generate Quotation Letters */}
                  {stage === "generate-quotation" && (
                    <div className="clerk-stage active">
                      <div className="clerk-stage-marker">3</div>
                      <div className="clerk-stage-content">
                        <div className="clerk-stage-title">Generate Quotation Letters</div>
                        <div className="clerk-stage-sub">Create and send quotation request letters to selected suppliers</div>
                        <QuotationLetterStage
                          selectedJob={selectedJob}
                          selectedSupplierIds={selectedSupplierIds}
                          suppliers={suppliers}
                        />
                      </div>
                    </div>
                  )}

                  {stage === "generate-quotation" && (
                    <div className="clerk-workflow-actions">
                      <button className="clerk-btn-secondary" onClick={() => setStage("select-suppliers")}>
                        ← Back to Suppliers
                      </button>
                    </div>
                  )}
                </>
              )}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}