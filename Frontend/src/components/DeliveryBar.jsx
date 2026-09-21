import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Truck, X } from "lucide-react";
import api from "../api/client";
import { PERM, hasPerm } from "../utils/permissions";
import "./DeliveryBar.css";

export function useOpenDeliveries(user) {
  const [count, setCount] = useState(0);
  const enabled = hasPerm(user, PERM.SUBMIT_REQUESTS);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return undefined;
    }
    const fetchCount = async () => {
      try {
        const res = await api.get("/deliveries/mine/count");
        setCount(Number(res.data?.count) || 0);
      } catch {}
    };
    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    window.addEventListener("deliveries:changed", fetchCount);
    return () => {
      clearInterval(interval);
      window.removeEventListener("deliveries:changed", fetchCount);
    };
  }, [enabled, user?.id]);

  return count;
}

export default function DeliveryBar({ user }) {
  const count = useOpenDeliveries(user);
  const location = useLocation();
  const navigate = useNavigate();
  const [hiddenAt, setHiddenAt] = useState(() => Number(sessionStorage.getItem("deliveryBarHidden") || 0));

  if (count === 0 || location.pathname.startsWith("/deliveries") || count <= hiddenAt) return null;

  const hide = () => {
    sessionStorage.setItem("deliveryBarHidden", String(count));
    setHiddenAt(count);
  };

  return (
    <div className="dbar" role="status">
      <div className="dbar-inner">
        <span className="dbar-icon"><Truck size={16} /></span>
        <p>
          <strong>{count} {count === 1 ? "order is" : "orders are"} coming to you.</strong>{" "}
          Record the goods when they arrive so the supplier can be paid.
        </p>
        <button type="button" className="dbar-btn" onClick={() => navigate("/deliveries")}>Open deliveries</button>
        <button type="button" className="dbar-x" onClick={hide} aria-label="Hide for now"><X size={15} /></button>
      </div>
    </div>
  );
}
