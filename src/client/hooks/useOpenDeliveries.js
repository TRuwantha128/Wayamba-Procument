import { useEffect, useState } from "react";
import api from "../api/client";
import { PERM, hasPerm } from "../utils/permissions";

export default function useOpenDeliveries(user) {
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
