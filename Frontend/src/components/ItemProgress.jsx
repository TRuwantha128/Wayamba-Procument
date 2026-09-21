import { useEffect, useState } from "react";
import { Package, CheckCircle2 } from "lucide-react";
import api from "../api/client";
import { formatRs } from "../api/budgetEndpoints";
import "./ProcurementPanels.css";

const STAGES = [
  { key: "WAITING", label: "Waiting for job" },
  { key: "JOB_CREATED", label: "Job created" },
  { key: "QUOTATIONS", label: "Quotations" },
  { key: "TEC", label: "TEC evaluation" },
  { key: "COMMITTEE", label: "Committee" },
  { key: "PO_GENERATED", label: "Purchase order" },
  { key: "DELIVERED", label: "Delivered" },
];

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function ItemProgress({ requestId, status }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!requestId) return;
    api.get(`/requests/${requestId}/item-progress`)
      .then((r) => setData(r.data?.data || null))
      .catch(() => setData(null));
  }, [requestId, status]);

  if (!data || !data.items?.length) return null;
  if (data.in_jobs === 0 && !["APPROVED", "PROCUREMENT_STARTED", "COMPLETED"].includes(data.request_status)) return null;

  const pct = Math.round((data.delivered / data.total) * 100);

  return (
    <div className="ip-card">
      <div className="ip-head">
        <div>
          <h3>Item progress</h3>
          <p>
            {data.delivered === data.total
              ? "Every item has been delivered."
              : `${data.delivered} of ${data.total} item${data.total > 1 ? "s" : ""} delivered`}
            {data.jobs.length > 1 ? ` · handled in ${data.jobs.length} separate jobs` : ""}
          </p>
        </div>
        <div className="ip-ring" style={{ "--pct": `${pct}%` }}><span>{pct}%</span></div>
      </div>

      <div className="ip-list">
        {data.items.map((it) => {
          const halted = it.stage === "HALTED";
          const idx = STAGES.findIndex((s) => s.key === it.stage);
          return (
            <div key={it.item_id} className={`ip-item ${it.stage === "DELIVERED" ? "done" : ""} ${halted ? "halted" : ""}`}>
              <div className="ip-item-top">
                <span className="ip-item-icon">{it.stage === "DELIVERED" ? <CheckCircle2 size={18} /> : <Package size={18} />}</span>
                <div className="ip-item-name">
                  <strong>{it.item_name}</strong>
                  <span>Qty {it.quantity} · {formatRs(it.estimated_cost)}</span>
                </div>
                {it.job && <span className="ip-job">{it.job.job_number}</span>}
              </div>

              {halted ? (
                <div className="ip-halted">Stopped at evaluation — Supply Branch will advise the next step.</div>
              ) : (
                <div className="ip-steps">
                  {STAGES.map((s, i) => (
                    <div key={s.key} className={`ip-step ${i < idx ? "past" : ""} ${i === idx ? "now" : ""}`}>
                      <span className="ip-dot" />
                      <span className="ip-label">{s.label}</span>
                    </div>
                  ))}
                </div>
              )}

              {(it.po || it.job) && (
                <div className="ip-meta">
                  {it.job?.method === "RO" && <span className="ip-repeat">Repeat of an earlier purchase — no quotations or committee needed</span>}
                  {it.job?.clerk_name && <span>Handled by {it.job.clerk_name}</span>}
                  {it.job && it.stage === "QUOTATIONS" && <span>{it.job.quotes_received} of {it.job.suppliers_invited} quotations received</span>}
                  {it.po && <span>PO {it.po.number} · {it.po.supplier}{it.po.amount ? ` · ${formatRs(it.po.amount)}` : ""}{it.po.date ? ` · ${fmtDate(it.po.date)}` : ""}</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
