import { useState, useEffect } from "react";
import api from "../api/client";
import Card from "../components/Card";
import Button from "../components/Button";
import Alert from "../components/Alert";
import {
  listMembers as listTecMembers,
  registerMember as registerTecMember,
  updateMember as updateTecMember,
  deactivateMember as deactivateTecMember,
} from "../api/tecBoardEndpoints";
import {
  listSuppliers,
  registerSupplier,
  updateSupplier,
  deactivateSupplier,
} from "../api/supplierEndpoints";
import "./SupplyBranchDashboard.css";

const PROCUREMENT_METHODS = [
  { label: "SQ - Sealed Quotation", value: "SQ" },
  { label: "HQ - Hand Quotation", value: "HQ" },
  { label: "ICB - International Competitive Bidding", value: "ICB" },
  { label: "LIB - Limited International Bidding", value: "LIB" },
  { label: "LNB - Limited National Bidding", value: "LNB" },
  { label: "NCB - National Competitive Bidding", value: "NCB" },
  { label: "National Shopping", value: "NATIONAL_SHOPPING" },
];

const SPECIALIZATIONS = [
  "Information Technology",
  "Electrical Engineering",
  "Civil Engineering",
  "Mechanical Engineering",
  "Laboratory Equipment",
  "Medical Equipment",
  "Office Equipment",
  "General Procurement",
];

const SUPPLIER_CATEGORIES = [
  "IT Equipment",
  "Electrical Equipment",
  "Laboratory Equipment",
  "Furniture",
  "Office Equipment",
];

// ── TEC Board tab only uses TEC_BOARD ──
const TEC_ONLY_TYPES = [
  { value: "TEC_BOARD", label: "TEC Board Member" },
];

// ── Committee Members tab only uses Minor / Major ──
const COMMITTEE_TYPES = [
  { value: "MINOR_COMMITTEE", label: "Minor Committee Member" },
  { value: "MAJOR_COMMITTEE", label: "Major Committee Member" },
];

const MEMBER_TYPE_ROLE_MAP = {
  TEC_BOARD: "TEC_BOARD_MEMBER",
  MINOR_COMMITTEE: "MINOR_COMMITTEE_MEMBER",
  MAJOR_COMMITTEE: "MAJOR_COMMITTEE_MEMBER",
};

const EMPTY_SUPPLIER_FORM = {
  name: "",
  email: "",
  mobileNo: "",
  whatsappNo: "",
  category: "",
  address: "",
  notes: "",
};

const EMPTY_MEMBER_FORM = {
  fullName: "",
  email: "",
  password: "",
  specialization: "",
  designation: "",
  department: "",
};

export default function SupplyBranchDashboard({ user }) {
  const [activeTab, setActiveTab] = useState("jobs");

  // ── Jobs ──
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeJobs, setActiveJobs] = useState([]);
  const [clerks, setClerks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const [detailItem, setDetailItem] = useState(null);
  const [dragOverRight, setDragOverRight] = useState(false);
  const [dragOverLeft, setDragOverLeft] = useState(false);
  const [draggingId, setDraggingId] = useState(null);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [selectedClerkId, setSelectedClerkId] = useState("");
  const [assignModalJob, setAssignModalJob] = useState(null);
  const [assignClerkId, setAssignClerkId] = useState("");

  // ── TEC Board Members ──
  const [tecMembers, setTecMembers] = useState([]);
  const [tecLoading, setTecLoading] = useState(false);
  const [tecError, setTecError] = useState("");
  const [tecSuccess, setTecSuccess] = useState("");
  const [showAddTec, setShowAddTec] = useState(false);
  const [editTec, setEditTec] = useState(null);
  const [tecForm, setTecForm] = useState({ ...EMPTY_MEMBER_FORM });
  const [tecFormLoading, setTecFormLoading] = useState(false);

  // ── Committee Members ──
  const [committeeMembers, setCommitteeMembers] = useState([]);
  const [committeeLoading, setCommitteeLoading] = useState(false);
  const [committeeError, setCommitteeError] = useState("");
  const [committeeSuccess, setCommitteeSuccess] = useState("");
  const [showAddCommittee, setShowAddCommittee] = useState(false);
  const [editCommittee, setEditCommittee] = useState(null);
  const [committeeForm, setCommitteeForm] = useState({
    ...EMPTY_MEMBER_FORM,
    memberType: "MINOR_COMMITTEE",
  });
  const [committeeFormLoading, setCommitteeFormLoading] = useState(false);
  const [committeeFilter, setCommitteeFilter] = useState("");

  // ── Suppliers ──
  const [suppliers, setSuppliers] = useState([]);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [supplierSuccess, setSupplierSuccess] = useState("");
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [editSupplier, setEditSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState(EMPTY_SUPPLIER_FORM);
  const [supplierFormLoading, setSupplierFormLoading] = useState(false);
  const [filterCategory, setFilterCategory] = useState("");

  // ── Manage Assistants ──
  const [assistants, setAssistants] = useState([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [assistantSuccess, setAssistantSuccess] = useState("");
  const [showAddAssistant, setShowAddAssistant] = useState(false);
  const [assistantForm, setAssistantForm] = useState({ fullName: "", email: "", password: "" });
  const [assistantFormLoading, setAssistantFormLoading] = useState(false);

  // ── Load on mount ──
  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (activeTab === "tec-members") {
      loadTecMembers();
    }
    if (activeTab === "committee-members") {
      loadCommitteeMembers();
    }
    if (activeTab === "suppliers") {
      loadSuppliers();
    }
    if (activeTab === "assistants") {
      loadAssistants();
    }
  }, [activeTab]);

  // ════════════ DATA LOADERS ════════════

  const loadData = async () => {
    try {
      const [pendingRes, jobsRes, clerksRes] = await Promise.all([
        api.get("/requests/approved/without-jobs"),
        api.get("/procurement/jobs"),
        api.get("/procurement/clerks"),
      ]);
      const pending = pendingRes.data.data || pendingRes.data;
      const requestList = Array.isArray(pending) ? pending : [];
      const flatItems = requestList.flatMap((req) =>
        Array.isArray(req.items) && req.items.length > 0
          ? req.items.map((item) => ({
              id: `${req.id}-${item.id}`,
              requestDbId: req.id,
              request_id: req.request_id,
              item_name: item.item_name,
              item_description: item.item_description,
              technical_specifications: item.technical_specifications,
              specification_reference: item.specification_reference,
              drawing_reference: item.drawing_reference,
              estimated_cost: item.estimated_cost,
              quantity: item.quantity,
              item_type: item.item_type,
              department: req.department,
              item_id: item.id,
            }))
          : [{
              id: req.id,
              requestDbId: req.id,
              request_id: req.request_id,
              item_name: req.item_name,
              item_description: req.item_description,
              technical_specifications: req.technical_specifications,
              specification_reference: null,
              drawing_reference: null,
              estimated_cost: req.estimated_cost,
              quantity: req.quantity,
              item_type: req.item_type,
              department: req.department,
              item_id: null,
            }]
      );
      setPendingRequests(flatItems);
      const jobs = jobsRes.data.data || jobsRes.data;
      setActiveJobs(Array.isArray(jobs) ? jobs : []);
      const clerkList = clerksRes.data.data || clerksRes.data;
      setClerks(Array.isArray(clerkList) ? clerkList : []);
    } catch {
      setError("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  //  TEC BOARD

  const loadTecMembers = async () => {
    setTecLoading(true);
    try {
      const res = await listTecMembers({ memberType: "TEC_BOARD" });
      const data = res.data.data || res.data;
      // Filter to only TEC_BOARD in case API returns all
      const filtered = Array.isArray(data)
        ? data.filter((m) => !m.memberType || m.memberType === "TEC_BOARD")
        : [];
      setTecMembers(filtered);
    } catch {
      setTecError("Failed to load TEC members");
    } finally {
      setTecLoading(false);
    }
  };

  const showTecSuccess = (msg) => {
    setTecSuccess(msg);
    setTimeout(() => setTecSuccess(""), 3500);
  };

  const handleTecFormChange = (e) => {
    const { name, value } = e.target;
    setTecForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddTec = async (e) => {
    e.preventDefault();
    if (!tecForm.fullName || !tecForm.email || !tecForm.password || !tecForm.specialization) {
      setTecError("Full name, email, password and specialization are required");
      return;
    }
    setTecFormLoading(true);
    setTecError("");
    try {
      await registerTecMember({
        fullName: tecForm.fullName,
        email: tecForm.email,
        password: tecForm.password,
        specialization: tecForm.specialization,
        designation: tecForm.designation,
        department: tecForm.department,
        memberType: "TEC_BOARD",
      });
      showTecSuccess("TEC member registered successfully");
      setShowAddTec(false);
      setTecForm({ ...EMPTY_MEMBER_FORM });
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to register member");
    } finally {
      setTecFormLoading(false);
    }
  };

  const handleEditTec = (member) => {
    setEditTec(member);
    setTecForm({
      ...EMPTY_MEMBER_FORM,
      specialization: member.specialization || "",
      designation: member.designation || "",
      department: member.department || "",
    });
    setShowAddTec(false);
  };

  const handleUpdateTec = async (e) => {
    e.preventDefault();
    setTecFormLoading(true);
    setTecError("");
    try {
      await updateTecMember(editTec.id, {
        specialization: tecForm.specialization,
        designation: tecForm.designation,
        department: tecForm.department,
        memberType: "TEC_BOARD",
      });
      showTecSuccess("Member updated successfully");
      setEditTec(null);
      setTecForm({ ...EMPTY_MEMBER_FORM });
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to update member");
    } finally {
      setTecFormLoading(false);
    }
  };

  const handleDeactivateTec = async (memberId) => {
    if (!window.confirm("Deactivate this TEC member?")) return;
    setTecError("");
    try {
      await deactivateTecMember(memberId);
      showTecSuccess("Member deactivated");
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to deactivate member");
    }
  };

  //  COMMITTEE MEMBERS ════════════

  const loadCommitteeMembers = async () => {
    setCommitteeLoading(true);
    try {
      const res = await listTecMembers();
      const data = res.data.data || res.data;
      const filtered = Array.isArray(data)
  ? data.filter((m) => m.memberType === "MINOR_COMMITTEE" || m.memberType === "MAJOR_COMMITTEE")
  : []
      setCommitteeMembers(filtered);
    } catch {
      setCommitteeError("Failed to load committee members");
    } finally {
      setCommitteeLoading(false);
    }
  };

  const showCommitteeSuccess = (msg) => {
    setCommitteeSuccess(msg);
    setTimeout(() => setCommitteeSuccess(""), 3500);
  };

  const handleCommitteeFormChange = (e) => {
    const { name, value } = e.target;
    setCommitteeForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddCommittee = async (e) => {
    e.preventDefault();
    if (!committeeForm.fullName || !committeeForm.email || !committeeForm.password || !committeeForm.specialization) {
      setCommitteeError("Full name, email, password and specialization are required");
      return;
    }
    setCommitteeFormLoading(true);
    setCommitteeError("");
    try {
      await registerTecMember({
        fullName: committeeForm.fullName,
        email: committeeForm.email,
        password: committeeForm.password,
        specialization: committeeForm.specialization,
        designation: committeeForm.designation,
        department: committeeForm.department,
        memberType: committeeForm.memberType,
      });
      showCommitteeSuccess("Committee member registered successfully");
      setShowAddCommittee(false);
      setCommitteeForm({ ...EMPTY_MEMBER_FORM, memberType: "MINOR_COMMITTEE" });
      loadCommitteeMembers();
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to register member");
    } finally {
      setCommitteeFormLoading(false);
    }
  };

  const handleEditCommittee = (member) => {
    setEditCommittee(member);
    setCommitteeForm({
      ...EMPTY_MEMBER_FORM,
      specialization: member.specialization || "",
      designation: member.designation || "",
      department: member.department || "",
      memberType: member.memberType || "MINOR_COMMITTEE",
    });
    setShowAddCommittee(false);
  };

  const handleUpdateCommittee = async (e) => {
    e.preventDefault();
    setCommitteeFormLoading(true);
    setCommitteeError("");
    try {
      await updateTecMember(editCommittee.id, {
        specialization: committeeForm.specialization,
        designation: committeeForm.designation,
        department: committeeForm.department,
        memberType: committeeForm.memberType,
      });
      showCommitteeSuccess("Member updated successfully");
      setEditCommittee(null);
      setCommitteeForm({ ...EMPTY_MEMBER_FORM, memberType: "MINOR_COMMITTEE" });
      loadCommitteeMembers();
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to update member");
    } finally {
      setCommitteeFormLoading(false);
    }
  };

  const handleReactivateCommittee = async (memberId) => {
  if (!window.confirm("Reactivate this committee member?")) return;
  setCommitteeError("");
  try {
    await updateTecMember(memberId, { isActive: true });
    showCommitteeSuccess("Member reactivated");
    loadCommitteeMembers();
  } catch (err) {
    setCommitteeError(err.response?.data?.message || "Failed to reactivate member");
  }
};

  const getCommitteeTypeLabel = (type) => {
    const found = COMMITTEE_TYPES.find((m) => m.value === type);
    return found ? found.label : type;
  };

  // ════════════ SUPPLIERS ════════════

  const loadSuppliers = async (category) => {
    setSupplierLoading(true);
    try {
      const res = await listSuppliers(category || "");
      const data = res.data.data || res.data;
      setSuppliers(Array.isArray(data) ? data : []);
    } catch {
      setSupplierError("Failed to load suppliers");
    } finally {
      setSupplierLoading(false);
    }
  };

  const showSupplierSuccess = (msg) => {
    setSupplierSuccess(msg);
    setTimeout(() => setSupplierSuccess(""), 3500);
  };

  const handleSupplierFormChange = (e) => {
    const { name, value } = e.target;
    setSupplierForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    if (!supplierForm.name || !supplierForm.email || !supplierForm.category) {
      setSupplierError("Name, email and category are required");
      return;
    }
    setSupplierFormLoading(true);
    setSupplierError("");
    try {
      await registerSupplier(supplierForm);
      showSupplierSuccess("Supplier registered successfully");
      setShowAddSupplier(false);
      setSupplierForm(EMPTY_SUPPLIER_FORM);
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to register supplier");
    } finally {
      setSupplierFormLoading(false);
    }
  };

  const handleEditSupplier = (supplier) => {
    setEditSupplier(supplier);
    setSupplierForm({
      name: supplier.name || "",
      email: supplier.email || "",
      mobileNo: supplier.mobile_no || "",
      whatsappNo: supplier.whatsapp_no || "",
      category: supplier.category || "",
      address: supplier.address || "",
      notes: supplier.notes || "",
    });
    setShowAddSupplier(false);
    setSupplierError("");
  };

  const handleUpdateSupplier = async (e) => {
    e.preventDefault();
    setSupplierFormLoading(true);
    setSupplierError("");
    try {
      await updateSupplier(editSupplier.id, supplierForm);
      showSupplierSuccess("Supplier updated successfully");
      setEditSupplier(null);
      setSupplierForm(EMPTY_SUPPLIER_FORM);
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to update supplier");
    } finally {
      setSupplierFormLoading(false);
    }
  };

  const handleDeactivateSupplier = async (supplierId) => {
    if (!window.confirm("Deactivate this supplier? They will no longer appear in selection lists.")) return;
    setSupplierError("");
    try {
      await deactivateSupplier(supplierId);
      showSupplierSuccess("Supplier deactivated");
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to deactivate supplier");
    }
  };

  const handleFilterCategory = (cat) => {
    setFilterCategory(cat);
    loadSuppliers(cat);
  };
// ════════════ MANAGE ASSISTANTS ════════════

  const loadAssistants = async () => {
    setAssistantLoading(true);
    try {
      const res = await api.get("/auth/manage-assistants");
      const data = res.data.data || res.data;
      setAssistants(Array.isArray(data) ? data : []);
    } catch {
      setAssistantError("Failed to load assistants");
    } finally {
      setAssistantLoading(false);
    }
  };

  const showAssistantSuccess = (msg) => {
    setAssistantSuccess(msg);
    setTimeout(() => setAssistantSuccess(""), 3500);
  };

  const handleAssistantFormChange = (e) => {
    const { name, value } = e.target;
    setAssistantForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddAssistant = async (e) => {
    e.preventDefault();
    if (!assistantForm.fullName || !assistantForm.email || !assistantForm.password) {
      setAssistantError("Full name, email and password are required");
      return;
    }
    setAssistantFormLoading(true);
    setAssistantError("");
    try {
      await api.post("/auth/register-assistant", assistantForm);
      showAssistantSuccess("Manage assistant registered. Waiting for admin approval.");
      setShowAddAssistant(false);
      setAssistantForm({ fullName: "", email: "", password: "" });
      loadAssistants();
    } catch (err) {
      setAssistantError(err.response?.data?.message || "Failed to register assistant");
    } finally {
      setAssistantFormLoading(false);
    }
  };
  // ════════════ DnD JOBS ════════════

  const availableItems = pendingRequests.filter(
    (r) => !selectedItems.find((s) => s.id === r.id)
  );

  const handleDragStart = (e, item, fromRight = false) => {
    setDraggingId(item.id);
    e.dataTransfer.setData("itemId", String(item.id));
    e.dataTransfer.setData("fromRight", String(fromRight));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDropRight = (e) => {
    e.preventDefault();
    setDragOverRight(false);
    const itemId = e.dataTransfer.getData("itemId");
    const fromRight = e.dataTransfer.getData("fromRight") === "true";
    if (fromRight) return;
    const item = pendingRequests.find((r) => String(r.id) === itemId);
    if (item && !selectedItems.find((s) => s.id === item.id)) {
      setSelectedItems((prev) => [...prev, item]);
    }
    setDraggingId(null);
  };

  const handleDropLeft = (e) => {
    e.preventDefault();
    setDragOverLeft(false);
    const itemId = e.dataTransfer.getData("itemId");
    const fromRight = e.dataTransfer.getData("fromRight") === "true";
    if (!fromRight) return;
    setSelectedItems((prev) => prev.filter((s) => String(s.id) !== itemId));
    setDraggingId(null);
  };

  const moveToRight = (item) => {
    if (!selectedItems.find((s) => s.id === item.id)) {
      setSelectedItems((prev) => [...prev, item]);
    }
  };

  const removeFromRight = (itemId) => {
    setSelectedItems((prev) => prev.filter((s) => s.id !== itemId));
  };

  const handleCreateJob = async () => {
    if (!selectedMethod || !selectedClerkId || selectedItems.length === 0) return;
    setActionLoading(true);
    setError("");
    try {
      const uniqueRequestIds = [...new Set(selectedItems.map((i) => i.requestDbId))];
      await api.post("/procurement/jobs/bulk", {
        requestIds: uniqueRequestIds,
        procurementMethod: selectedMethod,
        clerkId: Number(selectedClerkId),
      });
      setSelectedItems([]);
      setSelectedMethod("");
      setSelectedClerkId("");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create job");
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssignClerk = async () => {
    if (!assignModalJob || !assignClerkId) return;
    setActionLoading(true);
    try {
      await api.post(`/procurement/jobs/${assignModalJob.id}/assign-clerk`, {
        clerkId: assignClerkId,
      });
      setAssignModalJob(null);
      setAssignClerkId("");
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to assign clerk");
    } finally {
      setActionLoading(false);
    }
  };

  const canCreate = selectedItems.length > 0 && selectedMethod && selectedClerkId;

  if (loading) return <div className="loading-state">Loading...</div>;

  // ════════════════════════════════════════════════════════
  //  RENDER
  // ════════════════════════════════════════════════════════
  return (
    <div className="supply-branch">
      <div className="page-header">
        <h1>Supply Branch Dashboard</h1>
        <p>Manage procurement processes and supplier selection</p>
      </div>

      {/* ── TABS ── */}
      <div className="sb-tabs">
        <button
          className={`sb-tab ${activeTab === "jobs" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("jobs")}
        >
          📦 Procurement Jobs
        </button>
        <button
          className={`sb-tab ${activeTab === "tec-members" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("tec-members")}
        >
          🛡️ TEC Board Members
        </button>
        <button
          className={`sb-tab ${activeTab === "committee-members" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("committee-members")}
        >
          👥 Committee Members
        </button>
        <button
          className={`sb-tab ${activeTab === "suppliers" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("suppliers")}
        >
          🏢 Suppliers
        </button>
        <button
          className={`sb-tab ${activeTab === "assistants" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("assistants")}
        >
          🧑‍💼 Manage Assistants
        </button>
      </div>

      {/* ════════════════════ JOBS TAB ════════════════════ */}
      {activeTab === "jobs" && (
        <>
          {error && <Alert type="error" onClose={() => setError("")}>{error}</Alert>}

          <div className="section-header">
            <h2>Create Procurement Job</h2>
            <p className="section-sub">
              Drag items from the left panel to the right panel to bundle them into one job
            </p>
          </div>

          <div className="dnd-workspace">
            {/* Left panel */}
            <div
              className={`dnd-panel dnd-panel--left ${dragOverLeft ? "dnd-panel--dragover" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOverLeft(true); }}
              onDragLeave={() => setDragOverLeft(false)}
              onDrop={handleDropLeft}
            >
              <div className="dnd-panel-header">
                <span className="dnd-panel-title">Approved Requests</span>
                <span className="dnd-panel-count">{availableItems.length}</span>
              </div>
              {availableItems.length === 0 ? (
                <div className="dnd-empty">
                  {pendingRequests.length === 0
                    ? "No approved requests pending"
                    : "All items added to job"}
                </div>
              ) : (
                <div className="dnd-items">
                  {availableItems.map((item) => (
                    <div
                      key={item.id}
                      className={`dnd-item ${draggingId === item.id ? "dnd-item--dragging" : ""}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item, false)}
                      onDragEnd={() => setDraggingId(null)}
                    >
                      <div className="dnd-item-main">
                        <span className="dnd-item-id">{item.request_id}</span>
                        <span className="dnd-item-name">{item.item_name}</span>
                      </div>
              <div className="dnd-item-meta">
                        <span className="dnd-item-dept">{item.department}</span>
                        <span className="dnd-item-qty">Qty: {item.quantity ?? "—"}</span>
                        <span className="dnd-item-cost">
                          Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                        </span>
                      </div>
                      <button className="dnd-item-info" onClick={(e) => { e.stopPropagation(); setDetailItem(item); }} title="View details">ⓘ</button>
                      <button className="dnd-item-add" onClick={() => moveToRight(item)} title="Add to job">→</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="dnd-divider"><div className="dnd-arrow">⇄</div></div>

            {/* Right panel */}
            <div
              className={`dnd-panel dnd-panel--right ${dragOverRight ? "dnd-panel--dragover" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOverRight(true); }}
              onDragLeave={() => setDragOverRight(false)}
              onDrop={handleDropRight}
            >
              <div className="dnd-panel-header">
                <span className="dnd-panel-title">Job Bundle</span>
                <span className="dnd-panel-count">{selectedItems.length}</span>
              </div>
              {selectedItems.length === 0 ? (
                <div className="dnd-drop-hint">
                  <div className="dnd-drop-icon">⬇</div>
                  <p>Drop items here</p>
                  <p className="dnd-drop-sub">or click → on items from the left</p>
                </div>
              ) : (
                <div className="dnd-items">
                  {selectedItems.map((item) => (
                    <div
                      key={item.id}
                      className={`dnd-item dnd-item--selected ${draggingId === item.id ? "dnd-item--dragging" : ""}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item, true)}
                      onDragEnd={() => setDraggingId(null)}
                    >
                      <div className="dnd-item-main">
                        <span className="dnd-item-id">{item.request_id}</span>
                        <span className="dnd-item-name">{item.item_name}</span>
                      </div>
                     <div className="dnd-item-meta">
                        <span className="dnd-item-dept">{item.department}</span>
                        <span className="dnd-item-qty">Qty: {item.quantity ?? "—"}</span>
                        <span className="dnd-item-cost">
                          Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                        </span>
                      </div>
                      <button className="dnd-item-info" onClick={(e) => { e.stopPropagation(); setDetailItem(item); }} title="View details">ⓘ</button>
                      <button className="dnd-item-remove" onClick={() => removeFromRight(item.id)} title="Remove from job">×</button>
                    </div>
                  ))}
                </div>
              )}
              {selectedItems.length > 0 && (
                <div className="dnd-job-config">
                  <div className="dnd-config-row">
                    <label className="dnd-config-label">Procurement Method</label>
                    <select className="dnd-config-select" value={selectedMethod} onChange={(e) => setSelectedMethod(e.target.value)}>
                      <option value="">Select method...</option>
                      {PROCUREMENT_METHODS.map((m) => (
                        <option key={m.value} value={m.value}>{m.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="dnd-config-row">
                    <label className="dnd-config-label">Manage Assistant</label>
                    <select className="dnd-config-select" value={selectedClerkId} onChange={(e) => setSelectedClerkId(e.target.value)}>
                      <option value="">Select assistant...</option>
                      {clerks.map((c) => (
                        <option key={c.id} value={c.id}>{c.full_name}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    className={`dnd-create-btn ${canCreate ? "dnd-create-btn--ready" : ""}`}
                    onClick={handleCreateJob}
                    disabled={!canCreate || actionLoading}
                  >
                    {actionLoading ? "Creating..." : `Create Job with ${selectedItems.length} item${selectedItems.length > 1 ? "s" : ""}`}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="section-header" style={{ marginTop: "2.5rem" }}>
            <h2>Active Jobs</h2>
          </div>

          {activeJobs.length === 0 ? (
            <Card className="empty-state"><p>No active procurement jobs</p></Card>
          ) : (
            <Card>
              <table className="table">
                <thead>
                  <tr>
                    <th>Job Number</th><th>Request IDs</th><th>Items</th>
                    <th>Method</th><th>Status</th><th>Assigned Clerk</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activeJobs.map((job) => {
                    const items = Array.isArray(job.items) ? job.items : [];
                    return (
                      <tr key={job.id}>
                        <td><strong>{job.job_number}</strong></td>
                        <td>
                          <div className="job-request-ids">
                            {items.length > 0
                              ? items.map((it) => <span key={it.request_id} className="request-id-tag">{it.request_id}</span>)
                              : job.request_id ? <span className="request-id-tag">{job.request_id}</span> : "—"}
                          </div>
                        </td>
                        <td>
                          <div className="job-items-list">
                            {items.length > 0
                              ? items.map((it, i) => <span key={i} className="item-name-tag">{it.item_name}</span>)
                              : job.item_name || "—"}
                          </div>
                        </td>
                        <td>{job.procurement_method}</td>
                        <td>
                          <span className={`status-badge status-${job.status?.toLowerCase().replace(/_/g, "-")}`}>
                            {job.status}
                          </span>
                        </td>
                        <td>{job.assigned_clerk_name || "Not assigned"}</td>
                        <td>
                          {!job.assigned_clerk_id && (
                            <Button size="sm" onClick={() => { setAssignModalJob(job); setAssignClerkId(""); }}>
                              Manage Assistant
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}

          {assignModalJob && (
            <div className="modal-overlay" onClick={() => setAssignModalJob(null)}>
              <div className="modal-box" onClick={(e) => e.stopPropagation()}>
                <div className="modal-box-header">
                  <h3>Manage Assistant — {assignModalJob.job_number}</h3>
                  <button className="modal-close" onClick={() => setAssignModalJob(null)}>×</button>
                </div>
                <div className="modal-box-body">
                  <label className="dnd-config-label">Select Assistant</label>
                  <select className="dnd-config-select" value={assignClerkId} onChange={(e) => setAssignClerkId(e.target.value)}>
                    <option value="">Select assistant...</option>
                    {clerks.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div className="modal-box-footer">
                  <Button onClick={handleAssignClerk} disabled={!assignClerkId || actionLoading}>
                    {actionLoading ? "Assigning..." : "Assign"}
                  </Button>
                  <Button variant="secondary" onClick={() => setAssignModalJob(null)}>Cancel</Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ════════════════════ TEC BOARD MEMBERS TAB ════════════════════ */}
      {activeTab === "tec-members" && (
        <div className="tec-management">
          {tecError && <Alert type="error" onClose={() => setTecError("")}>{tecError}</Alert>}
          {tecSuccess && <Alert type="success" onClose={() => setTecSuccess("")}>{tecSuccess}</Alert>}

          <div className="tec-mgmt-header">
            <div>
              <h2 className="tec-mgmt-title">TEC Board Members</h2>
              <p className="tec-mgmt-sub">Register and manage Technical Evaluation Committee members</p>
            </div>
            {!showAddTec && !editTec && (
              <button
                className="tec-mgmt-add-btn"
                onClick={() => {
                  setShowAddTec(true);
                  setTecForm({ ...EMPTY_MEMBER_FORM });
                  setTecError("");
                }}
              >
                + Register TEC Member
              </button>
            )}
          </div>

          {(showAddTec || editTec) && (
            <div className="tec-mgmt-form-card">
              <div className="tec-mgmt-form-title">
                {editTec ? `Edit TEC Member — ${editTec.userName}` : "Register New TEC Board Member"}
              </div>
              <form onSubmit={editTec ? handleUpdateTec : handleAddTec} className="tec-mgmt-form">
                {/* Member Type locked to TEC_BOARD — display only */}
                <div className="tec-mgmt-field">
                  <label className="tec-mgmt-label">Member Type</label>
                  <div className="tec-type-locked">🛡️ TEC Board Member</div>
                </div>

                {!editTec && (
                  <div className="tec-mgmt-row">
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Full Name *</label>
                      <input type="text" name="fullName" className="tec-mgmt-input" value={tecForm.fullName} onChange={handleTecFormChange} required />
                    </div>
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Email *</label>
                      <input type="email" name="email" className="tec-mgmt-input" value={tecForm.email} onChange={handleTecFormChange} required />
                    </div>
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Password *</label>
                      <input type="password" name="password" className="tec-mgmt-input" value={tecForm.password} onChange={handleTecFormChange} required />
                    </div>
                  </div>
                )}

                <div className="tec-mgmt-row">
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Specialization *</label>
                    <select name="specialization" className="tec-mgmt-select" value={tecForm.specialization} onChange={handleTecFormChange} required>
                      <option value="">Select specialization...</option>
                      {SPECIALIZATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Designation</label>
                    <input type="text" name="designation" className="tec-mgmt-input" placeholder="e.g. Senior Lecturer" value={tecForm.designation} onChange={handleTecFormChange} />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Department</label>
                    <input type="text" name="department" className="tec-mgmt-input" placeholder="e.g. CMIS" value={tecForm.department} onChange={handleTecFormChange} />
                  </div>
                </div>

                <div className="tec-mgmt-form-actions">
                  <button type="submit" className="tec-mgmt-save-btn" disabled={tecFormLoading}>
                    {tecFormLoading ? (editTec ? "Updating..." : "Registering...") : (editTec ? "Update Member" : "Register Member")}
                  </button>
                  <button type="button" className="tec-mgmt-cancel-btn" onClick={() => { setShowAddTec(false); setEditTec(null); setTecError(""); }}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {tecLoading ? (
            <div className="tec-mgmt-loading">Loading members...</div>
          ) : tecMembers.length === 0 ? (
            <div className="tec-mgmt-empty">
              <div className="tec-mgmt-empty-icon">🛡️</div>
              <p>No TEC Board members registered yet</p>
            </div>
          ) : (
            <div className="tec-members-table-wrap">
              <table className="tec-members-table">
                <thead>
                  <tr>
                    <th>Name</th><th>Email</th><th>Specialization</th>
                    <th>Designation</th><th>Department</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tecMembers.map((member) => (
                    <tr key={member.id} className={!member.isActive ? "tec-row-inactive" : ""}>
                      <td className="tec-member-name">{member.userName}</td>
                      <td className="tec-member-email">{member.userEmail}</td>
                      <td>{member.specialization || "—"}</td>
                      <td>{member.designation || "—"}</td>
                      <td>{member.department || "—"}</td>
                      <td>
                        <span className={`tec-status-badge ${member.isActive ? "tec-status-active" : "tec-status-inactive"}`}>
                          {member.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                 <td className="tec-member-actions">
  <button className="tec-action-edit" onClick={() => handleEditTec(member)} title="Edit">✏️</button>
  {member.isActive ? (
    <button className="tec-action-deactivate" onClick={() => handleDeactivateTec(member.id)} title="Deactivate">🚫</button>
  ) : (
    <button className="tec-action-edit" onClick={() => handleReactivateCommittee(member.id)} title="Reactivate">✅</button>
  )}
</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ COMMITTEE MEMBERS TAB ════════════════════ */}
      {activeTab === "committee-members" && (
        <div className="tec-management">
          {committeeError && <Alert type="error" onClose={() => setCommitteeError("")}>{committeeError}</Alert>}
          {committeeSuccess && <Alert type="success" onClose={() => setCommitteeSuccess("")}>{committeeSuccess}</Alert>}

          <div className="tec-mgmt-header">
            <div>
              <h2 className="tec-mgmt-title">Committee Members</h2>
              <p className="tec-mgmt-sub">Register and manage Minor and Major Committee members</p>
            </div>
            {!showAddCommittee && !editCommittee && (
              <button
                className="tec-mgmt-add-btn"
                onClick={() => {
                  setShowAddCommittee(true);
                  setCommitteeForm({ ...EMPTY_MEMBER_FORM, memberType: "MINOR_COMMITTEE" });
                  setCommitteeError("");
                }}
              >
                + Register Committee Member
              </button>
            )}
          </div>

          {(showAddCommittee || editCommittee) && (
            <div className="tec-mgmt-form-card">
              <div className="tec-mgmt-form-title">
                {editCommittee
                  ? `Edit Committee Member — ${editCommittee.userName}`
                  : "Register New Committee Member"}
              </div>
              <form onSubmit={editCommittee ? handleUpdateCommittee : handleAddCommittee} className="tec-mgmt-form">

                {/* Committee Type selector */}
                <div className="tec-mgmt-field">
                  <label className="tec-mgmt-label">Committee Type *</label>
                  <select
                    name="memberType"
                    className="tec-mgmt-select"
                    value={committeeForm.memberType}
                    onChange={handleCommitteeFormChange}
                    required
                  >
                    {COMMITTEE_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>

                {!editCommittee && (
                  <div className="tec-mgmt-row">
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Full Name *</label>
                      <input type="text" name="fullName" className="tec-mgmt-input" value={committeeForm.fullName} onChange={handleCommitteeFormChange} required />
                    </div>
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Email *</label>
                      <input type="email" name="email" className="tec-mgmt-input" value={committeeForm.email} onChange={handleCommitteeFormChange} required />
                    </div>
                    <div className="tec-mgmt-field">
                      <label className="tec-mgmt-label">Password *</label>
                      <input type="password" name="password" className="tec-mgmt-input" value={committeeForm.password} onChange={handleCommitteeFormChange} required />
                    </div>
                  </div>
                )}

                <div className="tec-mgmt-row">
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Specialization *</label>
                    <select name="specialization" className="tec-mgmt-select" value={committeeForm.specialization} onChange={handleCommitteeFormChange} required>
                      <option value="">Select specialization...</option>
                      {SPECIALIZATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Designation</label>
                    <input type="text" name="designation" className="tec-mgmt-input" placeholder="e.g. Senior Lecturer" value={committeeForm.designation} onChange={handleCommitteeFormChange} />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Department</label>
                    <input type="text" name="department" className="tec-mgmt-input" placeholder="e.g. CMIS" value={committeeForm.department} onChange={handleCommitteeFormChange} />
                  </div>
                </div>

                <div className="tec-mgmt-form-actions">
                  <button type="submit" className="tec-mgmt-save-btn" disabled={committeeFormLoading}>
                    {committeeFormLoading
                      ? (editCommittee ? "Updating..." : "Registering...")
                      : (editCommittee ? "Update Member" : "Register Member")}
                  </button>
                  <button
                    type="button"
                    className="tec-mgmt-cancel-btn"
                    onClick={() => { setShowAddCommittee(false); setEditCommittee(null); setCommitteeError(""); }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Committee type filter badges */}
          <div className="committee-type-filter">
            <span className="supplier-filter-label">Filter:</span>
            <button
              className={`supplier-filter-btn ${!committeeFilter ? "supplier-filter-btn--active" : ""}`}
              onClick={() => setCommitteeFilter("")}
            >All</button>
            {COMMITTEE_TYPES.map((t) => (
              <button
                key={t.value}
                className={`supplier-filter-btn ${committeeFilter === t.value ? "supplier-filter-btn--active" : ""}`}
                onClick={() => setCommitteeFilter(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {committeeLoading ? (
            <div className="tec-mgmt-loading">Loading members...</div>
          ) : committeeMembers.filter((m) => !committeeFilter || m.memberType === committeeFilter).length === 0 ? (
            <div className="tec-mgmt-empty">
              <div className="tec-mgmt-empty-icon">👥</div>
              <p>No committee members registered yet</p>
            </div>
          ) : (
            <div className="tec-members-table-wrap">
              <table className="tec-members-table">
                <thead>
                  <tr>
                    <th>Name</th><th>Email</th><th>Committee Type</th><th>Specialization</th>
                    <th>Designation</th><th>Department</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {committeeMembers
                    .filter((m) => !committeeFilter || m.memberType === committeeFilter)
                    .map((member) => (
                      <tr key={member.id} className={!member.isActive ? "tec-row-inactive" : ""}>
                        <td className="tec-member-name">{member.userName}</td>
                        <td className="tec-member-email">{member.userEmail}</td>
                        <td>
                          <span className={`tec-type-badge tec-type-${(member.memberType || "").toLowerCase().replace(/_/g, "-")}`}>
                            {getCommitteeTypeLabel(member.memberType)}
                          </span>
                        </td>
                        <td>{member.specialization || "—"}</td>
                        <td>{member.designation || "—"}</td>
                        <td>{member.department || "—"}</td>
                        <td>
                          <span className={`tec-status-badge ${member.isActive ? "tec-status-active" : "tec-status-inactive"}`}>
                            {member.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="tec-member-actions">
                          <button className="tec-action-edit" onClick={() => handleEditCommittee(member)} title="Edit">✏️</button>
                          {member.isActive && (
                            <button className="tec-action-deactivate" onClick={() => handleDeactivateCommittee(member.id)} title="Deactivate">🚫</button>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ SUPPLIERS TAB ════════════════════ */}
      {activeTab === "suppliers" && (
        <div className="tec-management">
          {supplierError && <Alert type="error" onClose={() => setSupplierError("")}>{supplierError}</Alert>}
          {supplierSuccess && <Alert type="success" onClose={() => setSupplierSuccess("")}>{supplierSuccess}</Alert>}

          <div className="tec-mgmt-header">
            <div>
              <h2 className="tec-mgmt-title">Suppliers</h2>
              <p className="tec-mgmt-sub">Register and manage suppliers by category</p>
            </div>
            {!showAddSupplier && !editSupplier && (
              <button
                className="tec-mgmt-add-btn"
                onClick={() => { setShowAddSupplier(true); setSupplierForm(EMPTY_SUPPLIER_FORM); setSupplierError(""); }}
              >
                + Register Supplier
              </button>
            )}
          </div>

          {(showAddSupplier || editSupplier) && (
            <div className="tec-mgmt-form-card">
              <div className="tec-mgmt-form-title">
                {editSupplier ? `Edit Supplier — ${editSupplier.name}` : "Register New Supplier"}
              </div>
              <form onSubmit={editSupplier ? handleUpdateSupplier : handleAddSupplier} className="tec-mgmt-form">
                <div className="tec-mgmt-row">
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Supplier Name *</label>
                    <input type="text" name="name" className="tec-mgmt-input" placeholder="e.g. Digital Matrix Ltd" value={supplierForm.name} onChange={handleSupplierFormChange} required />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Email Address *</label>
                    <input type="email" name="email" className="tec-mgmt-input" placeholder="e.g. sales@supplier.com" value={supplierForm.email} onChange={handleSupplierFormChange} required />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Category *</label>
                    <select name="category" className="tec-mgmt-select" value={supplierForm.category} onChange={handleSupplierFormChange} required>
                      <option value="">Select category...</option>
                      {SUPPLIER_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </div>
                <div className="tec-mgmt-row">
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Mobile No.</label>
                    <input type="tel" name="mobileNo" className="tec-mgmt-input" placeholder="e.g. +94771234567" value={supplierForm.mobileNo} onChange={handleSupplierFormChange} />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">WhatsApp No.</label>
                    <input type="tel" name="whatsappNo" className="tec-mgmt-input" placeholder="e.g. +94771234567" value={supplierForm.whatsappNo} onChange={handleSupplierFormChange} />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Address</label>
                    <input type="text" name="address" className="tec-mgmt-input" placeholder="e.g. No. 12, Main St, Colombo" value={supplierForm.address} onChange={handleSupplierFormChange} />
                  </div>
                </div>
                <div className="tec-mgmt-field">
                  <label className="tec-mgmt-label">Notes</label>
                  <input type="text" name="notes" className="tec-mgmt-input" placeholder="Any additional notes about this supplier" value={supplierForm.notes} onChange={handleSupplierFormChange} />
                </div>
                <div className="tec-mgmt-form-actions">
                  <button type="submit" className="tec-mgmt-save-btn" disabled={supplierFormLoading}>
                    {supplierFormLoading ? (editSupplier ? "Updating..." : "Registering...") : (editSupplier ? "Update Supplier" : "Register Supplier")}
                  </button>
                  <button type="button" className="tec-mgmt-cancel-btn" onClick={() => { setShowAddSupplier(false); setEditSupplier(null); setSupplierError(""); }}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="supplier-filter-row">
            <span className="supplier-filter-label">Filter by category:</span>
            <button className={`supplier-filter-btn ${filterCategory === "" ? "supplier-filter-btn--active" : ""}`} onClick={() => handleFilterCategory("")}>All</button>
            {SUPPLIER_CATEGORIES.map((cat) => (
              <button key={cat} className={`supplier-filter-btn ${filterCategory === cat ? "supplier-filter-btn--active" : ""}`} onClick={() => handleFilterCategory(cat)}>{cat}</button>
            ))}
          </div>

          {supplierLoading ? (
            <div className="tec-mgmt-loading">Loading suppliers...</div>
          ) : suppliers.length === 0 ? (
            <div className="tec-mgmt-empty">
              <div className="tec-mgmt-empty-icon">🏢</div>
              <p>No suppliers registered yet</p>
            </div>
          ) : (
            <div className="tec-members-table-wrap">
              <table className="tec-members-table">
                <thead>
                  <tr>
                    <th>Supplier Name</th><th>Email</th><th>Mobile</th>
                    <th>WhatsApp</th><th>Category</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((supplier) => (
                    <tr key={supplier.id} className={supplier.is_active === false ? "tec-row-inactive" : ""}>
                      <td className="tec-member-name">{supplier.name}</td>
                      <td className="tec-member-email">{supplier.email}</td>
                      <td>{supplier.mobile_no || "—"}</td>
                      <td>{supplier.whatsapp_no || "—"}</td>
                      <td><span className="supplier-category-badge">{supplier.category}</span></td>
                      <td>
                        <span className={`tec-status-badge ${supplier.is_active === false ? "tec-status-inactive" : "tec-status-active"}`}>
                          {supplier.is_active === false ? "Inactive" : "Active"}
                        </span>
                      </td>
                      <td className="tec-member-actions">
                        <button className="tec-action-edit" onClick={() => handleEditSupplier(supplier)} title="Edit">✏️</button>
                        {supplier.is_active !== false && (
                          <button className="tec-action-deactivate" onClick={() => handleDeactivateSupplier(supplier.id)} title="Deactivate">🚫</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════ MANAGE ASSISTANTS TAB ════════════════════ */}
      {activeTab === "assistants" && (
        <div className="tec-management">
          {assistantError && <Alert type="error" onClose={() => setAssistantError("")}>{assistantError}</Alert>}
          {assistantSuccess && <Alert type="success" onClose={() => setAssistantSuccess("")}>{assistantSuccess}</Alert>}

          <div className="tec-mgmt-header">
            <div>
              <h2 className="tec-mgmt-title">Manage Assistants</h2>
              <p className="tec-mgmt-sub">Register supply branch clerks who assist with procurement jobs</p>
            </div>
            {!showAddAssistant && (
              <button className="tec-mgmt-add-btn" onClick={() => { setShowAddAssistant(true); setAssistantError(""); }}>
                + Register Assistant
              </button>
            )}
          </div>

          {showAddAssistant && (
            <div className="tec-mgmt-form-card">
              <div className="tec-mgmt-form-title">Register New Manage Assistant</div>
              <form onSubmit={handleAddAssistant} className="tec-mgmt-form">
                <div className="tec-mgmt-row">
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Full Name *</label>
                    <input type="text" name="fullName" className="tec-mgmt-input" value={assistantForm.fullName} onChange={handleAssistantFormChange} required />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Email *</label>
                    <input type="email" name="email" className="tec-mgmt-input" value={assistantForm.email} onChange={handleAssistantFormChange} required />
                  </div>
                  <div className="tec-mgmt-field">
                    <label className="tec-mgmt-label">Password *</label>
                    <input type="password" name="password" className="tec-mgmt-input" value={assistantForm.password} onChange={handleAssistantFormChange} required />
                  </div>
                </div>
                <div className="tec-mgmt-form-actions">
                  <button type="submit" className="tec-mgmt-save-btn" disabled={assistantFormLoading}>
                    {assistantFormLoading ? "Registering..." : "Register Assistant"}
                  </button>
                  <button type="button" className="tec-mgmt-cancel-btn" onClick={() => setShowAddAssistant(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          )}

          {assistantLoading ? (
            <div className="tec-mgmt-loading">Loading assistants...</div>
          ) : assistants.length === 0 ? (
            <div className="tec-mgmt-empty">
              <div className="tec-mgmt-empty-icon">🧑‍💼</div>
              <p>No manage assistants registered yet</p>
            </div>
          ) : (
            <div className="tec-members-table-wrap">
              <table className="tec-members-table">
                <thead>
                  <tr><th>Name</th><th>Email</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {assistants.map((a) => (
                    <tr key={a.id}>
                      <td className="tec-member-name">{a.full_name}</td>
                      <td className="tec-member-email">{a.email}</td>
                      <td>
                        <span className={`tec-status-badge ${a.status === "active" ? "tec-status-active" : "tec-status-inactive"}`}>
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

{detailItem && (
        <div className="modal-overlay" onClick={() => setDetailItem(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-box-header">
              <h3>{detailItem.item_name}</h3>
              <button className="modal-close" onClick={() => setDetailItem(null)}>×</button>
            </div>
            <div className="modal-box-body">
              <div className="item-detail-row"><span className="item-detail-label">Request ID</span><span>{detailItem.request_id}</span></div>
              <div className="item-detail-row"><span className="item-detail-label">Department</span><span>{detailItem.department}</span></div>
              <div className="item-detail-row"><span className="item-detail-label">Item Type</span><span>{detailItem.item_type || "—"}</span></div>
              <div className="item-detail-row"><span className="item-detail-label">Quantity</span><span>{detailItem.quantity ?? "—"}</span></div>
              <div className="item-detail-row"><span className="item-detail-label">Estimated Cost</span><span>Rs. {parseFloat(detailItem.estimated_cost || 0).toFixed(2)}</span></div>
              <div className="item-detail-row item-detail-block">
                <span className="item-detail-label">Description</span>
                <p>{detailItem.item_description || "—"}</p>
              </div>
              <div className="item-detail-row item-detail-block">
                <span className="item-detail-label">Technical Specifications</span>
                <p>{detailItem.technical_specifications || "—"}</p>
              </div>
              {detailItem.specification_reference && (
                <div className="item-detail-row"><span className="item-detail-label">Spec Reference</span><span>{detailItem.specification_reference}</span></div>
              )}
              {detailItem.drawing_reference && (
                <div className="item-detail-row"><span className="item-detail-label">Drawing Reference</span><span>{detailItem.drawing_reference}</span></div>
              )}
            </div>
            <div className="modal-box-footer">
              <Button variant="secondary" onClick={() => setDetailItem(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}