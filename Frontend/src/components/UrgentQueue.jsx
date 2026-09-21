import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Zap, Eye } from "lucide-react";
import { urgentEndpoints } from "../api/urgentEndpoints";
import "./UrgentQueue.css";

const STATUS = {
  URGENT_SUBMITTED: { label: "PO needed", cls: "uq-need" },
  URGENT_PO_GENERATED: { label: "PO generated · close request", cls: "uq-close" },
};

export default function UrgentQueue() {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    urgentEndpoints
      .queue()
      .then((res) => setRows(res.data.data || []))
      .catch(() => setRows([]))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return null;

  return (
    <div className="uq-card">
      <div className="uq-head">
        <Zap size={16} fill="currentColor" />
        <h2>Urgent Purchases</h2>
        <span className="uq-sub">Delivered by the requester's supplier · generate the PO</span>
        <span className="uq-count">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="uq-empty">No urgent purchases are waiting for a purchase order.</p>
      ) : (
        <div className="uq-scroll">
          <table className="uq-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>Items</th>
                <th>Requester</th>
                <th>Supplier</th>
                <th>Quoted</th>
                <th>Stage</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const s = STATUS[r.status] || { label: r.status, cls: "" };
                return (
                  <tr key={r.id}>
                    <td className="uq-id">{r.request_id}</td>
                    <td>{(r.items || []).map((i) => i.item_name).join(", ") || r.item_name}</td>
                    <td>{r.requester_name || "—"}<div className="uq-muted">{r.department || "No Department"}</div></td>
                    <td>{r.supplier_name || "—"}</td>
                    <td>{r.quotation_amount != null ? `Rs. ${Number(r.quotation_amount).toFixed(2)}` : "—"}</td>
                    <td><span className={`uq-pill ${s.cls}`}>{s.label}</span></td>
                    <td>
                      <Link to={`/request/${r.id}`} className="btn btn-sm btn-secondary" title="Open request">
                        <Eye size={15} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
