import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { useState, useEffect } from "react";
import Layout from "./components/Layout";
import InAppOnly from "./components/InAppOnly";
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
import ClerkJobWorkspace from "./pages/ClerkJobWorkspace";
import ClerkMyWork from "./pages/ClerkMyWork";
import Messages from "./pages/Messages";
import TecBoardDashboard from "./pages/Tecboarddashboard";
import TecMyWork from "./pages/TecMyWork";
import TecHistory from "./pages/TecHistory";
import CommitteeApprovalPage from "./pages/CommitteeApprovalPage";
import CommitteeMyWork from "./pages/CommitteeMyWork";
import ProcurementOrders from "./pages/ProcurementOrders";
import ProcurementOrderDetail from "./pages/ProcurementOrderDetail";
import ProcurementOrderDelivery from "./pages/ProcurementOrderDelivery";
import MyDeliveries from "./pages/MyDeliveries";
import Notifications from "./pages/Notifications";
import Reports from "./pages/Reports";
import AdminLogin from "./pages/AdminLogin";
import AdminDashboard from "./pages/AdminDashboard";
import VCMonitor from './pages/Vcmonitor';
import ChangePassword from "./pages/ChangePassword";

import "./App.css";
import "./pages/AdminLogin.css";
import "./pages/AdminDashboard.css";
import Budgets from "./pages/Budgets";
import MyBudget from "./pages/MyBudget";
import { PERM, hasPerm } from "./utils/permissions";
import ApprovalHistory from "./pages/ApprovalHistory";
import { hasWorkQueuePerm, hasMonitorAccess } from "./utils/permissions";
import api from "./api/client";
import CommitteeHistory from "./pages/CommitteeHistory";
import FirstRunSetup from "./pages/FirstRunSetup";
import SupplierLogin from "./pages/supplier/SupplierLogin";
import SupplierRegister from "./pages/supplier/SupplierRegister";
import SupplierHome from "./pages/supplier/SupplierHome";
import SupplierMessages from "./pages/supplier/SupplierMessages";
import SupplierMessage from "./pages/supplier/SupplierMessage";
import SupplierQuotations from "./pages/supplier/SupplierQuotations";
import SupplierQuotation from "./pages/supplier/SupplierQuotation";
import SupplierDeliveries from "./pages/supplier/SupplierDeliveries";
import SupplierDelivery from "./pages/supplier/SupplierDelivery";
import SupplierWork from "./pages/SupplierWork";
import SupplierAccount from "./pages/supplier/SupplierAccount";
import SupplierNotifications from "./pages/supplier/SupplierNotifications";
import SecurityLogin from "./pages/security/SecurityLogin";
import SecurityScan from "./pages/security/SecurityScan";
import SecurityToday from "./pages/security/SecurityToday";


function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
useEffect(() => {
  const token = sessionStorage.getItem("token");
  const userData = sessionStorage.getItem("user");
  if (token && userData) {
    const cachedUser = JSON.parse(userData);
    setUser(cachedUser); // show cached user immediately, no blank screen

    // Refresh permissions from server so admin's role/permission
    // changes take effect on next load without needing re-login.
    api.get("/auth/me")
      .then((res) => {
        const fresh = { ...cachedUser, ...res.data };
        setUser(fresh);
        sessionStorage.setItem("user", JSON.stringify(fresh));
      })
      .catch(() => {
        // token invalid/expired — force logout
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        setUser(null);
      });
  }
  setLoading(false);
}, []);

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  // Decide what "/dashboard" should actually show for the logged-in user.
  // - TEC / Committee roles get their dedicated work pages.
  // - Roles with a real work queue (approver, spec checker, delivery clerk,
  //   supply branch, TEC, committee) see the Dashboard "My Work" view.
  // - Plain requesters (SUBMIT_REQUESTS only, no queue) get redirected to
  //   "My Requests" instead — there's nothing for them to see on "My Work".
  const getDashboardElement = () => {
    if (!hasWorkQueuePerm(user)) {
      if (hasPerm(user, PERM.TEC_BOARD_ACCESS)) return <Navigate to="/tec-my-work" replace />;
      if (hasPerm(user, PERM.COMMITTEE_ACCESS)) return <Navigate to="/committee-my-work" replace />;
      if (hasPerm(user, PERM.SUBMIT_REQUESTS)) return <Navigate to="/my-requests" replace />;
      if (hasPerm(user, PERM.MANAGE_PURCHASE_ORDERS)) return <Navigate to="/procurement-orders" replace />;
      if (hasPerm(user, PERM.MANAGE_BUDGETS)) return <Navigate to="/budgets" replace />;
      if (hasPerm(user, PERM.VIEW_REPORTS)) return <Navigate to="/reports" replace />;
      if (hasMonitorAccess(user)) return <Navigate to="/vc/monitor" replace />;
      if (hasPerm(user, PERM.VIEW_APPROVAL_HISTORY)) return <Navigate to="/approval-history" replace />;
      return <Navigate to="/my-requests" replace />;
    }
    if (user.work_queue_type === "DELIVERY") {
      return <ClerkMyWork user={user} />;
    }
    return <Dashboard user={user} />;
  };

  return (
    <Router>
      <Routes>
        {/* ── Public routes ── */}
        <Route path="/login"                   element={<Login setUser={setUser} />} />
        <Route path="/register"                element={<Register setUser={setUser} />} />
        <Route path="/delivery-confirm/:token" element={<Navigate to="/deliveries" replace />} />

        {/* ── Admin routes ── */}
        <Route path="/admin/login"     element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/setup"           element={<FirstRunSetup />} />

        {/* ── Supplier portal ── */}
        <Route path="/supplier"          element={<SupplierHome />} />
        <Route path="/supplier/login"    element={<SupplierLogin />} />
        <Route path="/supplier/register" element={<SupplierRegister />} />
        <Route path="/supplier/messages" element={<SupplierMessages />} />
        <Route path="/supplier/messages/:id" element={<SupplierMessage />} />
        <Route path="/supplier/quotations" element={<SupplierQuotations />} />
        <Route path="/supplier/quotations/:jobId" element={<SupplierQuotation />} />
        <Route path="/supplier/deliveries" element={<SupplierDeliveries />} />
        <Route path="/supplier/deliveries/:id" element={<SupplierDelivery />} />
        <Route path="/supplier/account" element={<SupplierAccount />} />
        <Route path="/supplier/notifications" element={<SupplierNotifications />} />

        {/* ── Gate security app ── */}
        <Route path="/security"       element={<SecurityScan />} />
        <Route path="/security/login" element={<SecurityLogin />} />
        <Route path="/security/today" element={<SecurityToday />} />

        {/* ── Authenticated user routes ── */}
        {user && user.must_change_password ? (
          <>
            <Route path="/change-password" element={<ChangePassword user={user} setUser={setUser} forced />} />
            <Route path="*" element={<Navigate to="/change-password" replace />} />
          </>
        ) : user ? (
          <Route element={<Layout user={user} setUser={setUser} />}>
            <Route path="/dashboard" element={getDashboardElement()} />
            <Route path="/request/new"                        element={<RequestSubmission user={user} />} />
            <Route path="/request/:id"                        element={<InAppOnly><RequestDetails user={user} /></InAppOnly>} />
            <Route path="/request/:id/modify"                 element={<InAppOnly><RequestModify user={user} /></InAppOnly>} />
            <Route path="/specification-review"               element={<SpecificationReview user={user} />} />
            <Route path="/approvals"                          element={<ApprovalDashboard user={user} />} />
            <Route path="/supply-branch"                      element={<SupplyBranchDashboard user={user} />} />
            <Route path="/supplier-work"                      element={<SupplierWork user={user} />} />
            <Route path="/clerk-jobs"                         element={<ClerkJobDashboard user={user} />} />
            <Route path="/clerk-jobs/:jobId"                  element={<InAppOnly><ClerkJobWorkspace user={user} /></InAppOnly>} />
            <Route path="/messages"                           element={<Messages user={user} />} />
            <Route path="/messages/:userId"                   element={<InAppOnly><Messages user={user} /></InAppOnly>} />
            <Route path="/my-requests"                        element={<Dashboard user={user} forceEndpoint="/requests/mine" />} />
            <Route path="/deliveries"                         element={<MyDeliveries user={user} />} />
            <Route path="/notifications"                      element={<Notifications />} />
            <Route path="/tec-board"                          element={<TecBoardDashboard user={user} />} />
            <Route path="/tec-my-work"                        element={<TecMyWork user={user} />} />
            <Route path="/tec-history"                        element={<TecHistory user={user} />} />
            <Route path="/committee-my-work"                  element={<CommitteeMyWork user={user} />} />
            <Route path="/committee-approval/:approvalId"     element={<InAppOnly><CommitteeApprovalPage user={user} /></InAppOnly>} />
            <Route path="/committee-history" element={<CommitteeHistory user={user} />} />
            <Route path="/procurement-orders"                 element={<ProcurementOrders user={user} />} />
            <Route path="/procurement-orders/:jobId"          element={<InAppOnly><ProcurementOrderDetail user={user} /></InAppOnly>} />
            <Route path="/procurement-orders/:jobId/delivery" element={<InAppOnly><ProcurementOrderDelivery user={user} /></InAppOnly>} />
            <Route path="/reports"                            element={<Reports user={user} />} />
            <Route path="/change-password"                    element={<ChangePassword user={user} setUser={setUser} />} />
           
            <Route path="/"                                   element={<Navigate to="/dashboard" replace />} />
            <Route path="*"                                   element={<Navigate to="/dashboard" replace />} />
            <Route path="/mpp-allocation" element={<Navigate to="/my-budget" replace />} />
            <Route path="/my-budget" element={<MyBudget />} />
            <Route
              path="/budgets"
              element={hasPerm(user, PERM.MANAGE_BUDGETS) ? <Budgets /> : <Navigate to="/dashboard" replace />}
            />
            <Route path="/approval-history" element={<ApprovalHistory user={user} />} />
            <Route
              path="/vc/monitor"
              element={hasMonitorAccess(user) ? <VCMonitor user={user} /> : <Navigate to="/dashboard" replace />}
            />
          </Route>
        ) : (
          <Route path="*" element={<Navigate to="/login" replace />} />
        )}
      </Routes>
    </Router>
  );
}

export default App;