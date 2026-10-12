import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, ChevronRight, Briefcase } from "lucide-react";
import api from "../api/client";
import Alert from "../components/Alert";
import UrgentQueue from "../components/UrgentQueue";
import {
  JOB_STEPS,
  getJobStatusMeta,
  getJobDepartments,
  departmentLabel,
  formatDisplayDate,
} from "../utils/clerkJobs";
import "./ClerkjobDashboard.css";

const FILTERS = [
  { key: "ALL", label: "All Jobs", match: () => true },
  { key: "NEW", label: "New", match: (s) => s === "CLERK_ASSIGNED" || s === "METHOD_SELECTED" },
  { key: "SUPPLIERS", label: "Selecting Suppliers", match: (s) => s === "CATEGORY_SELECTED" },
  { key: "QUOTATIONS", label: "Awaiting Quotations", match: (s) => s === "IN_PROCUREMENT" },
  { key: "EVALUATED", label: "Evaluated", match: (s) => s === "QUOTATION_EVALUATED" },
];

export default function ClerkJobDashboard() {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");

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

  const counts = useMemo(() => {
    const c = {};
    FILTERS.forEach((f) => {
      c[f.key] = jobs.filter((j) => f.match(j.status)).length;
    });
    return c;
  }, [jobs]);

  const visibleJobs = useMemo(() => {
    const active = FILTERS.find((f) => f.key === filter) || FILTERS[0];
    const term = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (!active.match(job.status)) return false;
      if (!term) return true;
      const haystack = [
        job.job_number,
        job.procurement_method,
        getJobDepartments(job),
        ...(job.items || []).map((i) => i.item_name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [jobs, filter, search]);

  const openJob = (job) => {
    navigate(`/clerk-jobs/${job.id}`, { state: { job } });
  };

  if (loading) return <div className="loading-state">Loading...</div>;

  return (
    <div className="clerk-dashboard-page">
      <div className="cj-page-head">
        <h1 className="cj-page-title">Delivery Jobs</h1>
      </div>

      {error && <Alert type="error">{error}</Alert>}

      <UrgentQueue assignedOnly />

      <div className="cj-toolbar">
        <div className="cj-filter-tabs" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`cj-filter-tab ${filter === f.key ? "active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              <span className="cj-filter-count">{counts[f.key] || 0}</span>
            </button>
          ))}
        </div>
        <div className="cj-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search job no, item, department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="clerk-table-card">
        <div className="clerk-table-header">
          <span className="clerk-table-title">PROCUREMENT JOBS</span>
          <span className="clerk-table-count">{visibleJobs.length} records</span>
        </div>

        <div className="cj-table-scroll">
          <table className="clerk-jobs-table">
            <thead>
              <tr>
                <th>REQUEST ID</th>
                <th>METHOD</th>
                <th>ITEMS</th>
                <th>DEPARTMENT</th>
                <th>PROGRESS</th>
                <th>STATUS</th>
                <th>CREATED</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visibleJobs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="clerk-empty-row">
                    <Briefcase size={28} className="cj-empty-icon" />
                    <div>{jobs.length === 0 ? "No jobs assigned" : "No jobs match this filter"}</div>
                  </td>
                </tr>
              ) : (
                visibleJobs.map((job) => {
                  const meta = getJobStatusMeta(job.status);
                  const done = Math.min(meta.step, JOB_STEPS.length);
                  const current = JOB_STEPS[Math.min(meta.step, JOB_STEPS.length - 1)];
                  const evaluated = job.status === "QUOTATION_EVALUATED";
                  return (
                    <tr
                      key={job.id}
                      className="cj-row"
                      tabIndex={0}
                      onClick={() => openJob(job)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") openJob(job);
                      }}
                    >
                      <td className="clerk-job-id">{job.job_number}</td>
                      <td>
                        <span className="cj-method-chip">{job.procurement_method || "—"}</span>
                      </td>
                      <td className="clerk-items-cell">
                        {job.items?.length > 0 ? (
                          <div className="cj-item-list">
                            {job.items.slice(0, 2).map((item, idx) => (
                              <span key={idx} className="cj-item-name">{item.item_name}</span>
                            ))}
                            {job.items.length > 2 && (
                              <span className="cj-item-more">+{job.items.length - 2} more</span>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={getJobDepartments(job) ? "" : "cj-muted"}>{departmentLabel(job)}</td>
                      <td>
                        <div className="cj-progress">
                          <div className="cj-progress-bars">
                            {JOB_STEPS.map((s, i) => (
                              <span
                                key={s.key}
                                className={`cj-progress-seg ${
                                  i < done || evaluated ? "done" : i === done ? "current" : ""
                                }`}
                              />
                            ))}
                          </div>
                          <span className="cj-progress-label">
                            {evaluated ? "Evaluation done" : `Step ${done + 1} · ${current.label}`}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`cj-status cj-tone-${meta.tone}`}>{meta.label}</span>
                      </td>
                      <td className="cj-date-cell">{formatDisplayDate(job.created_at)}</td>
                      <td className="clerk-action-cell">
                        <button
                          type="button"
                          className="cj-open-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            openJob(job);
                          }}
                        >
                          {meta.action}
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
