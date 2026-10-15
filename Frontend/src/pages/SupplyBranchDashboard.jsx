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
  deleteMember as deleteTecMember,
  listCommitteeRoles,
  listCommitteeAccounts,
  setCommitteeAccountActive,
  deleteCommitteeAccount,
  getCommitteeThreshold,
  setCommitteeThreshold,
  createSpecialization,
  updateSpecialization,
  deleteSpecialization,
  createSpecializationGroup,
  renameSpecializationGroup,
  deleteSpecializationGroup,
} from "../api/tecBoardEndpoints";
import useSpecializations from "../hooks/useSpecializations";
import {
  listSuppliers,
  registerSupplier,
  updateSupplier,
  deactivateSupplier,
  reactivateSupplier,
  deleteSupplier,
  createSupplierCategory,
  renameSupplierCategory,
  deleteSupplierCategory,
} from "../api/supplierEndpoints";
import useSupplierCategories from "../hooks/useSupplierCategories";
import { PERM, hasPerm } from "../utils/permissions";
import "./SupplyBranchDashboard.css";
import UrgentBadge, { UrgentReason } from "../components/UrgentBadge";
import UrgentQueue from "../components/UrgentQueue";
import ProcurementItemDetails from "../components/ProcurementItemDetails";
import { Eye, ShieldCheck, Users, UserCog, Scale } from "lucide-react";
import MemberDirectory from "../components/MemberDirectory";
import SupplierDirectory from "../components/SupplierDirectory";
import SupplierPortalPanel from "../components/SupplierPortalPanel";
import SupplierMessagesPanel from "../components/SupplierMessagesPanel";
import { GatePassesPanel } from "../components/GatePass";
import { confirmDeleteAccount } from "../utils/confirmDanger";
import { RepeatOrderPanel, RepeatOrdersBoard } from "../components/RepeatOrder";
import "../components/ProcurementPanels.css";
import { isUrgentRequest } from "../utils/urgency";
import { dialog } from "../utils/dialog";

const PROCUREMENT_METHODS = [
  { label: "SQ - Sealed Quotation", value: "SQ" },
  { label: "HQ - Hand Quotation", value: "HQ" },
  { label: "ICB - International Competitive Bidding", value: "ICB" },
  { label: "LIB - Limited International Bidding", value: "LIB" },
  { label: "LNB - Limited National Bidding", value: "LNB" },
  { label: "NCB - National Competitive Bidding", value: "NCB" },
  { label: "National Shopping", value: "NATIONAL_SHOPPING" },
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

const EMPTY_MEMBER_FORM = {
  fullName: "",
  email: "",
  password: "",
  specialization: "",
  designation: "",
  department: "",
};

export default function SupplyBranchDashboard({ user }) {
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get("tab") || "jobs");
  const canSupplierPortal = hasPerm(user, PERM.SUPPLIER_PORTAL);
  const canApproveGatePass = hasPerm(user, PERM.GATE_PASS_APPROVE);

  // ── Jobs ──
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activeJobs, setActiveJobs] = useState([]);
  const [clerks, setClerks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const [detailItem, setDetailItem] = useState(null);
  const [repeatMode, setRepeatMode] = useState(false);
  const [repeatRefresh, setRepeatRefresh] = useState(0);
  useEffect(() => { if (selectedItems.length === 0) setRepeatMode(false); }, [selectedItems.length]);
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

  // ── Committee Members ──
  const [committeeMembers, setCommitteeMembers] = useState([]);
  const [committeeLoading, setCommitteeLoading] = useState(false);
  const [committeeError, setCommitteeError] = useState("");
  const [committeeSuccess, setCommitteeSuccess] = useState("");
  const [committeeRoles, setCommitteeRoles] = useState(COMMITTEE_TYPES);
  const [threshold, setThreshold] = useState(10000000);
  const [thresholdInput, setThresholdInput] = useState("10000000");
  const [thresholdSaving, setThresholdSaving] = useState(false);

  // ── Suppliers ──
  const [suppliers, setSuppliers] = useState([]);
  const supplierCategories = useSupplierCategories();
  const specializations = useSpecializations();
  const [specError, setSpecError] = useState("");
  const [specSuccess, setSpecSuccess] = useState("");

  const showSpecSuccess = (msg) => {
    setSpecSuccess(msg);
    setTimeout(() => setSpecSuccess(""), 3500);
  };

  const handleAddSpecialization = async (name, groupKey) => {
    setSpecError("");
    try {
      await createSpecialization(name, groupKey);
      showSpecSuccess(`Specialization "${name}" added`);
      specializations.reload();
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to add specialization");
      return false;
    }
  };

  const handleUpdateSpecialization = async (spec, name, groupKey) => {
    setSpecError("");
    try {
      const res = await updateSpecialization(spec.id, name, groupKey);
      const moved = res.data?.membersUpdated || 0;
      showSpecSuccess(`Specialization saved${moved ? ` — ${moved} member${moved === 1 ? "" : "s"} updated` : ""}`);
      specializations.reload();
      if (moved) { loadTecMembers(); loadCommitteeMembers(); }
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to update specialization");
      return false;
    }
  };

  const handleDeleteSpecialization = async (spec) => {
    if (!(await dialog.confirm(`"${spec.name}" will be removed from the specialization list.`, { title: "Delete specialization?", tone: "danger", confirmText: "Delete" }))) return false;
    setSpecError("");
    try {
      await deleteSpecialization(spec.id);
      showSpecSuccess(`Specialization "${spec.name}" deleted`);
      specializations.reload();
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to delete specialization");
      return false;
    }
  };

  const handleAddSpecializationGroup = async (label) => {
    setSpecError("");
    try {
      await createSpecializationGroup(label);
      showSpecSuccess(`Group "${label}" added`);
      specializations.reload();
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to add group");
      return false;
    }
  };

  const handleRenameSpecializationGroup = async (group, label) => {
    setSpecError("");
    try {
      await renameSpecializationGroup(group.id, label);
      showSpecSuccess(`Group renamed to "${label}"`);
      specializations.reload();
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to rename group");
      return false;
    }
  };

  const handleDeleteSpecializationGroup = async (group) => {
    if (!(await dialog.confirm(`The group "${group.label}" will be removed.`, { title: "Delete group?", tone: "danger", confirmText: "Delete" }))) return false;
    setSpecError("");
    try {
      await deleteSpecializationGroup(group.id);
      showSpecSuccess(`Group "${group.label}" deleted`);
      specializations.reload();
      return true;
    } catch (err) {
      setSpecError(err.response?.data?.message || "Failed to delete group");
      return false;
    }
  };

  const specializationProps = {
    specializationGroups: specializations.groups,
    specializationGroupDefs: specializations.groupDefs,
    specializationError: specializations.error,
    onAddSpecializationGroup: handleAddSpecializationGroup,
    onRenameSpecializationGroup: handleRenameSpecializationGroup,
    onDeleteSpecializationGroup: handleDeleteSpecializationGroup,
    specializationList: specializations.list,
    onAddSpecialization: handleAddSpecialization,
    onUpdateSpecialization: handleUpdateSpecialization,
    onDeleteSpecialization: handleDeleteSpecialization,
  };
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState("");
  const [supplierSuccess, setSupplierSuccess] = useState("");
  const [filterCategory, setFilterCategory] = useState("");

  // ── Manage Assistants ──
  const [assistants, setAssistants] = useState([]);
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [assistantSuccess, setAssistantSuccess] = useState("");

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
              item_index: item.item_index,
              requester_name: req.requester_name,
              items_total: req.items_total,
              items_in_jobs: req.items_in_jobs,
              existing_jobs: req.existing_jobs || [],
              procurement_method: req.procurement_method,
              urgency_justification: req.urgency_justification,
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
              procurement_method: req.procurement_method,
              urgency_justification: req.urgency_justification,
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

  const handleAddTec = async (form) => {
    setTecError("");
    try {
      await registerTecMember({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        specialization: form.specialization,
        designation: form.designation,
        department: form.department,
        memberType: "TEC_BOARD",
      });
      showTecSuccess(`${form.fullName} registered as a TEC Board member. The account becomes usable once an administrator approves it.`);
      loadTecMembers();
      return true;
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to register member");
      return false;
    }
  };

  const handleUpdateTec = async (member, form) => {
    setTecError("");
    try {
      await updateTecMember(member.id, {
        specialization: form.specialization,
        designation: form.designation,
        department: form.department,
        memberType: "TEC_BOARD",
      });
      showTecSuccess("Member updated successfully");
      loadTecMembers();
      return true;
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to update member");
      return false;
    }
  };

  const handleDeactivateTec = async (member) => {
    if (!(await dialog.confirm(`${member.name} will no longer receive TEC schedules and will be removed from open evaluation panels.`, { title: "Deactivate TEC member?", tone: "danger", confirmText: "Deactivate" }))) return;
    setTecError("");
    try {
      await deactivateTecMember(member.id);
      showTecSuccess("Member deactivated");
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to deactivate member");
    }
  };

  const handleReactivateTec = async (member) => {
    if (!(await dialog.confirm(`${member.name} will receive new TEC schedules again.`, { title: "Reactivate TEC member?", tone: "success", confirmText: "Reactivate" }))) return;
    setTecError("");
    try {
      await updateTecMember(member.id, { isActive: true });
      showTecSuccess("Member reactivated");
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to reactivate member");
    }
  };

  const handleDeleteTec = async (member) => {
    if (!(await confirmDeleteAccount(member.name, "They will be removed from any open TEC evaluation panel."))) return;
    setTecError("");
    try {
      await deleteTecMember(member.id);
      showTecSuccess(`${member.name}'s account was deleted`);
      loadTecMembers();
    } catch (err) {
      setTecError(err.response?.data?.message || "Failed to delete account");
    }
  };

  //  COMMITTEE MEMBERS ════════════

  const loadCommitteeMembers = async () => {
    setCommitteeLoading(true);
    try {
      const [res, rolesRes, thr] = await Promise.all([
        listCommitteeAccounts(),
        listCommitteeRoles().catch(() => ({ data: [] })),
        getCommitteeThreshold().catch(() => null),
      ]);
      setCommitteeMembers(Array.isArray(res.data) ? res.data : []);
      setCommitteeRoles(Array.isArray(rolesRes.data) && rolesRes.data.length > 0 ? rolesRes.data : COMMITTEE_TYPES);
      if (thr?.data?.threshold) {
        setThreshold(thr.data.threshold);
        setThresholdInput(String(thr.data.threshold));
      }
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to load committee members");
    } finally {
      setCommitteeLoading(false);
    }
  };

  const showCommitteeSuccess = (msg) => {
    setCommitteeSuccess(msg);
    setTimeout(() => setCommitteeSuccess(""), 3500);
  };

  const handleAddCommittee = async (form) => {
    setCommitteeError("");
    try {
      const role = committeeRoles.find((r) => r.value === form.memberType);
      await registerTecMember({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        specialization: form.specialization,
        designation: form.designation,
        department: form.department,
        memberType: role?.memberType || form.memberType,
        roleKey: role?.value,
      });
      showCommitteeSuccess(`${form.fullName} registered as ${role?.label || "a committee member"}. The account becomes usable once an administrator approves it.`);
      loadCommitteeMembers();
      return true;
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to register committee member");
      return false;
    }
  };

  const handleUpdateCommittee = async (member, form) => {
    setCommitteeError("");
    if (!member.memberId) {
      setCommitteeError("This account signed up on the registration page. An administrator changes its role in Roles & Permissions.");
      return false;
    }
    try {
      const role = committeeRoles.find((r) => r.value === form.memberType);
      await updateTecMember(member.memberId, {
        specialization: form.specialization,
        designation: form.designation,
        department: form.department,
        memberType: role?.memberType || form.memberType,
      });
      showCommitteeSuccess("Committee member updated");
      loadCommitteeMembers();
      return true;
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to update member");
      return false;
    }
  };

  const handleDeactivateCommittee = async (member) => {
    if (!(await dialog.confirm(`${member.name} will no longer receive committee reports and cannot sign in.`, { title: "Deactivate committee member?", tone: "danger", confirmText: "Deactivate" }))) return;
    setCommitteeError("");
    try {
      await setCommitteeAccountActive(member.id, false);
      showCommitteeSuccess("Member deactivated");
      loadCommitteeMembers();
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to deactivate member");
    }
  };

  const handleReactivateCommittee = async (member) => {
    if (!(await dialog.confirm("They will start receiving committee reports again.", { title: "Reactivate committee member?", tone: "success", confirmText: "Reactivate" }))) return;
    setCommitteeError("");
    try {
      await setCommitteeAccountActive(member.id, true);
      showCommitteeSuccess("Member reactivated");
      loadCommitteeMembers();
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to reactivate member");
    }
  };

  const handleDeleteCommittee = async (member) => {
    if (!(await confirmDeleteAccount(member.name))) return;
    setCommitteeError("");
    try {
      await deleteCommitteeAccount(member.id);
      showCommitteeSuccess(`${member.name}'s account was deleted`);
      loadCommitteeMembers();
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to delete account");
    }
  };

  const getCommitteeTypeLabel = (type) => {
    const found = COMMITTEE_TYPES.find((m) => m.value === type);
    return found ? found.label : type;
  };

  const handleSaveThreshold = async () => {
    const value = Number(String(thresholdInput).replace(/,/g, ""));
    if (!(value > 0)) {
      setCommitteeError("Enter a valid amount greater than zero");
      return;
    }
    const ok = await dialog.confirm(
      `Committee reports with a recommended total of Rs. ${value.toLocaleString("en-LK")} or more will go to the Major Procurement Committee. Reports below this go to the Minor Committee. Reports already generated are not changed.`,
      { title: "Change committee threshold?", tone: "warning", confirmText: "Save threshold" }
    );
    if (!ok) return;
    setThresholdSaving(true);
    setCommitteeError("");
    try {
      const res = await setCommitteeThreshold(value);
      setThreshold(res.data.threshold);
      setThresholdInput(String(res.data.threshold));
      showCommitteeSuccess("Committee threshold updated");
    } catch (err) {
      setCommitteeError(err.response?.data?.message || "Failed to update threshold");
    } finally {
      setThresholdSaving(false);
    }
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

  const handleAddSupplier = async (form) => {
    setSupplierError("");
    try {
      await registerSupplier(form);
      showSupplierSuccess(`${form.name} registered as a supplier`);
      loadSuppliers(filterCategory);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to register supplier");
      return false;
    }
  };

  const handleUpdateSupplier = async (supplier, form) => {
    setSupplierError("");
    try {
      await updateSupplier(supplier.id, form);
      showSupplierSuccess("Supplier updated");
      loadSuppliers(filterCategory);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to update supplier");
      return false;
    }
  };

  const handleDeactivateSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will no longer appear when selecting suppliers for a job.`, { title: "Deactivate supplier?", tone: "danger", confirmText: "Deactivate" }))) return;
    setSupplierError("");
    try {
      await deactivateSupplier(supplier.id);
      showSupplierSuccess("Supplier deactivated");
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to deactivate supplier");
    }
  };

  const handleReactivateSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will appear again when selecting suppliers for a job.`, { title: "Reactivate supplier?", tone: "success", confirmText: "Reactivate" }))) return;
    setSupplierError("");
    try {
      await reactivateSupplier(supplier.id);
      showSupplierSuccess("Supplier reactivated");
      loadSuppliers(filterCategory);
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to reactivate supplier");
    }
  };

  const handleDeleteSupplier = async (supplier) => {
    if (!(await dialog.confirm(`${supplier.name} will be permanently removed from the supplier directory. This cannot be undone.`, { title: "Delete supplier?", tone: "danger", confirmText: "Delete" }))) return;
    setSupplierError("");
    try {
      await deleteSupplier(supplier.id);
      showSupplierSuccess("Supplier deleted");
      loadSuppliers(filterCategory);
      supplierCategories.reload();
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to delete supplier");
    }
  };

  const handleAddSupplierCategory = async (name) => {
    setSupplierError("");
    try {
      await createSupplierCategory(name);
      showSupplierSuccess(`Category "${name}" added`);
      supplierCategories.reload();
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to add category");
      return false;
    }
  };

  const handleRenameSupplierCategory = async (cat, name) => {
    setSupplierError("");
    try {
      const res = await renameSupplierCategory(cat.id, name);
      const moved = res.data?.suppliersUpdated || 0;
      showSupplierSuccess(`Category renamed to "${name}"${moved ? ` — ${moved} supplier${moved === 1 ? "" : "s"} updated` : ""}`);
      supplierCategories.reload();
      const nextFilter = filterCategory === cat.name ? name : filterCategory;
      if (nextFilter !== filterCategory) setFilterCategory(nextFilter);
      loadSuppliers(nextFilter);
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to rename category");
      return false;
    }
  };

  const handleDeleteSupplierCategory = async (cat) => {
    if (!(await dialog.confirm(`"${cat.name}" will be removed from the category list.`, { title: "Delete category?", tone: "danger", confirmText: "Delete" }))) return false;
    setSupplierError("");
    try {
      await deleteSupplierCategory(cat.id);
      showSupplierSuccess(`Category "${cat.name}" deleted`);
      supplierCategories.reload();
      return true;
    } catch (err) {
      setSupplierError(err.response?.data?.message || "Failed to delete category");
      return false;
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

  const handleAddAssistant = async (form) => {
    setAssistantError("");
    try {
      await api.post("/auth/register-assistant", {
        fullName: form.fullName,
        email: form.email,
        password: form.password,
      });
      showAssistantSuccess("Manage assistant registered. Waiting for admin approval.");
      loadAssistants();
      return true;
    } catch (err) {
      setAssistantError(err.response?.data?.message || "Failed to register assistant");
      return false;
    }
  };

  const handleDeactivateAssistant = async (member) => {
    if (!(await dialog.confirm(`${member.name} will not be able to sign in. Reassign any open jobs to another assistant.`, { title: "Deactivate assistant?", tone: "danger", confirmText: "Deactivate" }))) return;
    setAssistantError("");
    try {
      await api.patch(`/auth/manage-assistants/${member.id}/status`, { isActive: false });
      showAssistantSuccess(`${member.name} deactivated`);
      loadAssistants();
    } catch (err) {
      setAssistantError(err.response?.data?.message || "Failed to deactivate assistant");
    }
  };

  const handleReactivateAssistant = async (member) => {
    if (!(await dialog.confirm(`${member.name} will be able to sign in again.`, { title: "Reactivate assistant?", tone: "success", confirmText: "Reactivate" }))) return;
    setAssistantError("");
    try {
      await api.patch(`/auth/manage-assistants/${member.id}/status`, { isActive: true });
      showAssistantSuccess(`${member.name} reactivated`);
      loadAssistants();
    } catch (err) {
      setAssistantError(err.response?.data?.message || "Failed to reactivate assistant");
    }
  };

  const handleDeleteAssistant = async (member) => {
    if (!(await confirmDeleteAccount(member.name, "Jobs already assigned to them stay on record; reassign any open jobs to another assistant."))) return;
    setAssistantError("");
    try {
      await api.delete(`/auth/manage-assistants/${member.id}`);
      showAssistantSuccess(`${member.name}'s account was deleted`);
      loadAssistants();
    } catch (err) {
      setAssistantError(err.response?.data?.message || "Failed to delete account");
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
      const itemIds = selectedItems.map((i) => i.item_id).filter(Boolean);
      const legacyRequestIds = [...new Set(selectedItems.filter((i) => !i.item_id).map((i) => i.requestDbId))];
      await api.post("/procurement/jobs/bulk", {
        itemIds,
        requestIds: legacyRequestIds,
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
        {canSupplierPortal && <button
          className={`sb-tab ${activeTab === "supplier-portal" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("supplier-portal")}
        >
          🔐 Supplier Portal
        </button>}
        {canSupplierPortal && <button
          className={`sb-tab ${activeTab === "supplier-messages" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("supplier-messages")}
        >
          ✉️ Supplier Messages
        </button>}
        {canApproveGatePass && <button
          className={`sb-tab ${activeTab === "gate-passes" ? "sb-tab-active" : ""}`}
          onClick={() => setActiveTab("gate-passes")}
        >
          🚚 Gate Passes
        </button>}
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

          <UrgentQueue />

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
                      className={`dnd-item ${draggingId === item.id ? "dnd-item--dragging" : ""} ${isUrgentRequest(item) ? "urgent-card" : ""}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item, false)}
                      onDragEnd={() => setDraggingId(null)}
                    >
                      <div className="dnd-item-main">
                        <span className="dnd-item-id">{item.request_id}</span><UrgentBadge request={item} />
                        <span className="dnd-item-name">{item.item_name}</span>
                        <span className="sb-tag-row">
                          {item.item_type && (
                            <span className={`sb-type-tag ${item.item_type === "IT" ? "it" : item.item_type === "NON_IT" ? "nonit" : "other"}`}>
                              {item.item_type === "IT" ? "IT" : item.item_type === "NON_IT" ? "Non-IT" : String(item.item_type).replace(/_/g, " ")}
                            </span>
                          )}
                          {item.items_total > 1 && (
                            <span className="sb-part-tag">
                              Item {Number(item.item_index ?? 0) + 1} of {item.items_total}
                              {item.items_in_jobs > 0 ? ` · ${item.items_in_jobs} already in ${item.existing_jobs.join(", ") || "a job"}` : ""}
                            </span>
                          )}
                        </span>
                      </div>
              <div className="dnd-item-meta">
                        <span className="dnd-item-dept">{item.department || "No Department"}</span>
                        <span className="dnd-item-qty">Qty: {item.quantity ?? "—"}</span>
                        <span className="dnd-item-cost">
                          Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                        </span>
                      </div>
                      <button className="dnd-item-info" onClick={(e) => { e.stopPropagation(); setDetailItem(item); }} title="View details"><Eye size={14} /><span>View</span></button>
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
                      className={`dnd-item dnd-item--selected ${draggingId === item.id ? "dnd-item--dragging" : ""} ${isUrgentRequest(item) ? "urgent-card" : ""}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item, true)}
                      onDragEnd={() => setDraggingId(null)}
                    >
                      <div className="dnd-item-main">
                        <span className="dnd-item-id">{item.request_id}</span><UrgentBadge request={item} />
                        <span className="dnd-item-name">{item.item_name}</span>
                        <span className="sb-tag-row">
                          {item.item_type && (
                            <span className={`sb-type-tag ${item.item_type === "IT" ? "it" : item.item_type === "NON_IT" ? "nonit" : "other"}`}>
                              {item.item_type === "IT" ? "IT" : item.item_type === "NON_IT" ? "Non-IT" : String(item.item_type).replace(/_/g, " ")}
                            </span>
                          )}
                          {item.items_total > 1 && (
                            <span className="sb-part-tag">
                              Item {Number(item.item_index ?? 0) + 1} of {item.items_total}
                              {item.items_in_jobs > 0 ? ` · ${item.items_in_jobs} already in ${item.existing_jobs.join(", ") || "a job"}` : ""}
                            </span>
                          )}
                        </span>
                      </div>
                     <div className="dnd-item-meta">
                        <span className="dnd-item-dept">{item.department || "No Department"}</span>
                        <span className="dnd-item-qty">Qty: {item.quantity ?? "—"}</span>
                        <span className="dnd-item-cost">
                          Rs. {parseFloat(item.estimated_cost || 0).toFixed(2)}
                        </span>
                      </div>
                      <button className="dnd-item-info" onClick={(e) => { e.stopPropagation(); setDetailItem(item); }} title="View details"><Eye size={14} /><span>View</span></button>
                      <button className="dnd-item-remove" onClick={() => removeFromRight(item.id)} title="Remove from job">×</button>
                    </div>
                  ))}
                </div>
              )}
              {selectedItems.length > 0 && (
                <div className="dnd-job-config">
                  <RepeatOrderPanel
                    items={selectedItems}
                    clerks={clerks}
                    clerkId={selectedClerkId}
                    setClerkId={setSelectedClerkId}
                    active={repeatMode}
                    setActive={setRepeatMode}
                    onCreated={() => {
                      setSelectedItems([]);
                      setSelectedMethod("");
                      setSelectedClerkId("");
                      setRepeatMode(false);
                      setRepeatRefresh((n) => n + 1);
                      loadData();
                    }}
                  />
                  {!repeatMode && (<>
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
                  </>)}
                </div>
              )}
            </div>
          </div>

          <RepeatOrdersBoard refreshKey={repeatRefresh} onChanged={loadData} />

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
        <MemberDirectory
          icon={ShieldCheck}
          title="TEC Board Members"
          subtitle="Technical Evaluation Committee members who evaluate procurement schedules"
          registerLabel="Register TEC member"
          formTitle="Register new TEC Board member"
          note="Every active TEC member is added to the evaluation panel of each new schedule, and all of them must agree before a committee report is generated."
          members={tecMembers.map((m) => ({
            id: m.id,
            name: m.userName,
            email: m.userEmail,
            specialization: m.specialization,
            designation: m.designation,
            department: m.department,
            isActive: m.isActive,
            canReactivate: m.accountStatus !== "pending",
            statusLabel: m.isActive ? "Active" : m.accountStatus === "pending" ? "Awaiting admin approval" : "Inactive",
            statusTone: m.isActive ? "green" : m.accountStatus === "pending" ? "amber" : "gray",
          }))}
          loading={tecLoading}
          error={tecError || specError}
          success={tecSuccess || specSuccess}
          onDismissError={() => { setTecError(""); setSpecError(""); }}
          onDismissSuccess={() => { setTecSuccess(""); setSpecSuccess(""); }}
          {...specializationProps}
          emptyText="No TEC Board members registered yet"
          onCreate={handleAddTec}
          onUpdate={handleUpdateTec}
          onDeactivate={handleDeactivateTec}
          onReactivate={handleReactivateTec}
          onDelete={handleDeleteTec}
        />
      )}

      {/* ════════════════════ COMMITTEE MEMBERS TAB ════════════════════ */}
      {activeTab === "committee-members" && (
        <MemberDirectory
          icon={Users}
          title="Committee Members"
          subtitle="Minor and Major Procurement Committee members who approve committee reports"
          registerLabel="Register committee member"
          formTitle="Register new committee member"
          types={committeeRoles}
          defaultType={committeeRoles[0]?.value || ""}
          members={committeeMembers.map((m) => ({
            id: m.id,
            memberId: m.memberId,
            name: m.userName,
            email: m.userEmail,
            specialization: m.specialization,
            designation: m.designation,
            department: m.department,
            type: m.role,
            typeLabel: m.roleLabel || getCommitteeTypeLabel(m.memberType),
            isActive: m.isActive,
            canReactivate: m.accountStatus !== "pending",
            note: m.registeredBySupplyBranch ? null : "Signed up on the registration page",
            statusLabel: m.accountStatus === "pending" ? "Awaiting admin approval" : m.isActive ? "Active" : "Inactive",
            statusTone: m.accountStatus === "pending" ? "amber" : m.isActive ? "green" : "gray",
          }))}
          loading={committeeLoading}
          error={committeeError || specError}
          success={committeeSuccess || specSuccess}
          onDismissError={() => { setCommitteeError(""); setSpecError(""); }}
          onDismissSuccess={() => { setCommitteeSuccess(""); setSpecSuccess(""); }}
          {...specializationProps}
          emptyText="No committee members registered yet"
          extra={
            <div className="md-threshold">
              <div>
                <h4><Scale size={17} /> Committee routing</h4>
                <p>
                  Recommended total of Rs. {Number(threshold).toLocaleString("en-LK")} or more goes to the <strong>Major</strong> Committee; below that goes to the <strong>Minor</strong> Committee.
                </p>
              </div>
              <div className="md-threshold-form">
                <span style={{ fontSize: "var(--fs-sm)", color: "var(--gray-600)", fontWeight: 600 }}>Rs.</span>
                <input
                  className="md-input no-icon"
                  style={{ width: 170 }}
                  inputMode="numeric"
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value.replace(/[^\d.,]/g, ""))}
                />
                <button
                  type="button"
                  className="md-btn md-btn-primary"
                  onClick={handleSaveThreshold}
                  disabled={thresholdSaving || Number(String(thresholdInput).replace(/,/g, "")) === Number(threshold)}
                >
                  {thresholdSaving ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          }
          onCreate={handleAddCommittee}
          onUpdate={handleUpdateCommittee}
          onDeactivate={handleDeactivateCommittee}
          onReactivate={handleReactivateCommittee}
          onDelete={handleDeleteCommittee}
        />
      )}

      {/* ════════════════════ SUPPLIERS TAB ════════════════════ */}
      {activeTab === "suppliers" && (
        <SupplierDirectory
          suppliers={suppliers}
          categories={supplierCategories.names}
          categoryList={supplierCategories.categories}
          onAddCategory={handleAddSupplierCategory}
          onRenameCategory={handleRenameSupplierCategory}
          onDeleteCategory={handleDeleteSupplierCategory}
          loading={supplierLoading}
          error={supplierError}
          success={supplierSuccess}
          onDismissError={() => setSupplierError("")}
          onDismissSuccess={() => setSupplierSuccess("")}
          onCreate={handleAddSupplier}
          onUpdate={handleUpdateSupplier}
          onDeactivate={handleDeactivateSupplier}
          onReactivate={handleReactivateSupplier}
          onDelete={handleDeleteSupplier}
          onFilterCategory={handleFilterCategory}
        />
      )}

      {activeTab === "supplier-portal" && canSupplierPortal && (
        <SupplierPortalPanel categories={supplierCategories.names} />
      )}

      {activeTab === "supplier-messages" && canSupplierPortal && (
        <SupplierMessagesPanel categories={supplierCategories.names} />
      )}

      {activeTab === "gate-passes" && canApproveGatePass && <GatePassesPanel />}

      {/* ════════════════════ MANAGE ASSISTANTS TAB ════════════════════ */}
      {activeTab === "assistants" && (
        <MemberDirectory
          icon={UserCog}
          title="Manage Assistants"
          subtitle="Supply branch clerks who handle procurement jobs and TEC resubmissions"
          registerLabel="Register assistant"
          formTitle="Register new manage assistant"
          note="New assistant accounts need administrator approval before they can sign in."
          showProfile={false}
          allowEdit={false}
          members={assistants.map((a) => ({
            id: a.id,
            name: a.full_name,
            email: a.email,
            isActive: a.status === "active",
            canReactivate: a.status === "inactive",
            statusLabel: a.status === "active" ? "Active" : a.status === "pending" ? "Awaiting admin approval" : a.status === "inactive" ? "Inactive" : a.status,
            statusTone: a.status === "active" ? "green" : a.status === "pending" ? "amber" : "gray",
          }))}
          loading={assistantLoading}
          error={assistantError}
          success={assistantSuccess}
          onDismissError={() => setAssistantError("")}
          onDismissSuccess={() => setAssistantSuccess("")}
          emptyText="No manage assistants registered yet"
          onCreate={handleAddAssistant}
          onDeactivate={handleDeactivateAssistant}
          onReactivate={handleReactivateAssistant}
          onDelete={handleDeleteAssistant}
        />
      )}

{detailItem && (
        <ProcurementItemDetails
          item={detailItem}
          availableItems={pendingRequests}
          bundledIds={selectedItems.map((s) => s.id)}
          onClose={() => setDetailItem(null)}
          onAdd={(it) => { moveToRight(it); setDetailItem(null); }}
          onAddMany={(list) => {
            setSelectedItems((prev) => [...prev, ...list.filter((it) => !prev.find((s) => s.id === it.id))]);
            setDetailItem(null);
          }}
        />
      )}
    </div>
  );
}