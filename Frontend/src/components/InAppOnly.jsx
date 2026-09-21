import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { dialog } from "../utils/dialog";

let warned = false;

export default function InAppOnly({ children }) {
  const location = useLocation();
  const direct = location.key === "default";

  useEffect(() => {
    if (direct && !warned) {
      warned = true;
      dialog.alert("Links to records can't be opened directly. Please open it from your dashboard or list inside the system.", {
        title: "Open this from inside the system",
        tone: "warning",
      });
    }
  }, [direct]);

  if (direct) return <Navigate to="/dashboard" replace />;
  return children;
}
