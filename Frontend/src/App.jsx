import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { useState, useEffect } from "react";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import RequestSubmission from "./pages/RequestSubmission";
import RequestModify from "./pages/RequestModify";
import SpecificationReview from "./pages/SpecificationReview";
import ApprovalDashboard from "./pages/ApprovalDashboard";
import SupplyBranchDashboard from "./pages/SupplyBranchDashboard";
import RequestDetails from "./pages/RequestDetails";
import ClerkJobDashboard from "./pages/ClerkJobDashboard";
import Messages from "./pages/Messages";
import TecBoardDashboard from "./pages/TecBoardDashboard";
import TecMyWork from "./pages/TecMyWork";
import CommitteeApprovalPage from "./pages/CommitteeApprovalPage";
import CommitteeMyWork from "./pages/CommitteeMyWork";
import ProcurementOrders from "./pages/ProcurementOrders";
import ProcurementOrderDetail from "./pages/ProcurementOrderDetail";
import ProcurementOrderDelivery from "./pages/ProcurementOrderDelivery";
import DeliveryConfirmation from "./pages/DeliveryConfirmation";
import Reports from "./pages/Reports";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import "./App.css";
import "./pages/AdminLogin.css";
import "./pages/AdminDashboard.css";

const COMMITTEE_ROLES = ["MINOR_COMMITTEE_MEMBER", "MAJOR_COMMITTEE_MEMBER"];

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const userData = localStorage.getItem("user");
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
    setLoading(false);
  }, []);

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  return (
    <Router>
      <Routes>
        {/* ── Public routes ── */}
        <Route path="/login"                   element={<Login setUser={setUser} />} />
        <Route path="/register"                element={<Register setUser={setUser} />} />
        <Route path="/delivery-confirm/:token" element={<DeliveryConfirmation />} />

        {/* ── Admin routes ── */}
        <Route path="/admin/login"     element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />

        {/* ── Authenticated user routes ── */}
        {user ? (
          <Route element={<Layout user={user} setUser={setUser} />}>
            <Route
              path="/dashboard"
              element={
                user.role === "TEC_BOARD_MEMBER"
                  ? <Navigate to="/tec-my-work" replace />
                  : COMMITTEE_ROLES.includes(user.role)
                  ? <Navigate to="/committee-my-work" replace />
                  : <Dashboard user={user} />
              }
            />
            <Route path="/request/new"                        element={<RequestSubmission user={user} />} />
            <Route path="/request/:id"                        element={<RequestDetails user={user} />} />
            <Route path="/request/:id/modify"                 element={<RequestModify user={user} />} />
            <Route path="/specification-review"               element={<SpecificationReview user={user} />} />
            <Route path="/approvals"                          element={<ApprovalDashboard user={user} />} />
            <Route path="/supply-branch"                      element={<SupplyBranchDashboard user={user} />} />
            <Route path="/clerk-jobs"                         element={<ClerkJobDashboard user={user} />} />
            <Route path="/messages"                           element={<Messages user={user} />} />
            <Route path="/messages/:userId"                   element={<Messages user={user} />} />
            <Route path="/my-requests"                        element={<Dashboard user={user} forceEndpoint="/requests/mine" />} />
            <Route path="/tec-board"                          element={<TecBoardDashboard user={user} />} />
            <Route path="/tec-my-work"                        element={<TecMyWork user={user} />} />
            <Route path="/committee-my-work"                  element={<CommitteeMyWork user={user} />} />
            <Route path="/committee-approval/:approvalId"     element={<CommitteeApprovalPage user={user} />} />
            <Route path="/procurement-orders"                 element={<ProcurementOrders user={user} />} />
            <Route path="/procurement-orders/:jobId"          element={<ProcurementOrderDetail user={user} />} />
            <Route path="/procurement-orders/:jobId/delivery" element={<ProcurementOrderDelivery user={user} />} />
            <Route path="/reports"                            element={<Reports user={user} />} />
            <Route path="/"                                   element={<Navigate to="/dashboard" replace />} />
            <Route path="*"                                   element={<Navigate to="/dashboard" replace />} />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/login" replace />} />
        )}
      </Routes>
    </Router>
  );
}

export default App;