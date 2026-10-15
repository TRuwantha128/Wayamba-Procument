import bcrypt from "bcrypt";
import { ApiError } from "../utils/apiError.js";
import { validatePassword, generateTemporaryPassword } from "../utils/passwordPolicy.js";
import { supplierAccountRepository as repo } from "../repositories/supplierAccountRepository.js";
import { supplierRepository } from "../repositories/supplierRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { notificationService } from "./notificationService.js";
import { mailService } from "./mailService.js";
import { signSupplierToken } from "../middleware/supplierAuth.js";

const EMAIL_RE = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const SELF_REG_KEY = "supplier_self_registration";

const hasPerm = (user, p) => (user?.permissions || []).map((x) => x.toUpperCase()).includes(p);
const assertSupplyBranch = (user) => {
  if (!(hasPerm(user, "VIEW_PROCUREMENT") || hasPerm(user, "MANAGE_QUOTATIONS") || hasPerm(user, "MANAGE_SUPPLIERS"))) {
    throw new ApiError(403, "Only supply branch can manage supplier portal accounts");
  }
};

const clean = (v, max = 300) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};

const portalLink = (origin) => `${String(process.env.SUPPLIER_PORTAL_URL || process.env.PUBLIC_URL || origin || "").replace(/\/+$/, "")}/supplier/login`;

const publicAccount = (a) => ({
  id: a.id,
  email: a.email,
  status: a.status,
  must_change_password: !!a.must_change_password,
  supplier_id: a.supplier_id,
  company_name: a.supplier_name || a.company_name,
  contact_person: a.contact_person,
  last_login_at: a.last_login_at,
});

const selfRegistrationOpen = async () => (await adminRepository.getSetting(SELF_REG_KEY)) === "true";

const staffFor = async (user) => {
  const u = await userRepository.findById(user.id).catch(() => null);
  return { email: user.email, full_name: u?.full_name || null };
};

const staffSignature = (user) => (user?.full_name ? `\n\n${user.full_name}\nSupply Branch` : "\n\nSupply Branch");

const sendLoginEmail = async ({ to, supplierName, password, origin, staff, reset }) =>
  mailService.send({
    to,
    replyTo: staff?.email,
    subject: reset ? "Supplier portal - your new password" : "Supplier portal - your login",
    text:
      `Dear ${supplierName},\n\n` +
      (reset
        ? "Your supplier portal password has been reset.\n\n"
        : "A supplier portal login has been created for your company. You will receive quotation requests and messages from the university here.\n\n") +
      `Sign in: ${portalLink(origin)}\nEmail: ${to}\nTemporary password: ${password}\n\n` +
      "You will be asked to choose your own password when you sign in." +
      staffSignature(staff),
  });

export const supplierPortalService = {
  // ── Public ──────────────────────────────────────────────────────────────
  async registrationStatus() {
    const open = await selfRegistrationOpen();
    const categories = open ? (await supplierRepository.listCategories()).filter((c) => c.is_active !== false).map((c) => c.name) : [];
    return { open, categories };
  },

  async register(body = {}) {
    if (!(await selfRegistrationOpen())) {
      throw new ApiError(403, "Supplier registration is closed. Please contact the university supply branch.");
    }
    const companyName = clean(body.company_name, 200);
    const email = clean(body.email, 200)?.toLowerCase();
    const category = clean(body.category, 120);
    const contactPerson = clean(body.contact_person, 120);
    const mobileNo = clean(body.mobile_no, 40);
    if (!companyName) throw new ApiError(400, "Enter the company name.");
    if (!email || !EMAIL_RE.test(email)) throw new ApiError(400, "Enter a valid email address.");
    if (!contactPerson) throw new ApiError(400, "Enter the contact person's name.");
    if (!mobileNo) throw new ApiError(400, "Enter a mobile number.");
    if (!category || !(await supplierRepository.findCategoryByName(category))) throw new ApiError(400, "Choose what you supply.");
    const pwError = validatePassword(body.password);
    if (pwError) throw new ApiError(400, pwError);

    if (await repo.findOpenByEmail(email)) {
      throw new ApiError(409, "This email is already registered. Sign in, or wait for the supply branch to approve it.");
    }

    const created = await repo.createRegistration({
      email,
      passwordHash: await bcrypt.hash(body.password, 10),
      companyName,
      businessRegNo: clean(body.business_reg_no, 60),
      category,
      contactPerson,
      mobileNo,
      address: clean(body.address, 300),
    });

    const staff = await userRepository.findByPermission("MANAGE_SUPPLIERS");
    await notificationService.notifyUsers(staff.map((u) => u.id), {
      eventType: "SUPPLIER_REGISTRATION_SUBMITTED",
      subject: `New supplier registration: ${companyName}`,
      message: `${companyName} (${category}) registered on the supplier portal and is waiting for approval.`,
    });

    return { id: created.id, status: "pending" };
  },

  async login(body = {}) {
    const email = clean(body.email, 200)?.toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) throw new ApiError(400, "Enter your email and password.");

    const account = await repo.findOpenByEmail(email);
    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      const rejected = !account && (await repo.findLatestRejectedByEmail(email));
      if (rejected && (await bcrypt.compare(password, rejected.password_hash))) {
        throw new ApiError(403, `Your registration was not approved.${rejected.rejection_reason ? ` Reason: ${rejected.rejection_reason}` : ""}`);
      }
      throw new ApiError(401, "Incorrect email or password.");
    }
    if (account.status === "pending") throw new ApiError(403, "Your registration is waiting for approval by the supply branch.");
    if (account.status === "disabled") throw new ApiError(403, "This account has been disabled. Please contact the supply branch.");
    if (account.supplier_active === false) throw new ApiError(403, "This supplier is deactivated. Please contact the supply branch.");

    await repo.touchLogin(account.id);
    return { token: signSupplierToken(account), account: publicAccount(account) };
  },

  // ── Signed-in supplier ──────────────────────────────────────────────────
  async me(account) {
    const supplier = account.supplier_id ? await supplierRepository.findById(account.supplier_id) : null;
    return {
      account: publicAccount(account),
      supplier: supplier && {
        id: supplier.id,
        name: supplier.name,
        email: supplier.email,
        category: supplier.category,
        mobile_no: supplier.mobile_no,
        whatsapp_no: supplier.whatsapp_no,
        address: supplier.address,
      },
    };
  },

  async changePassword(account, body = {}) {
    const fresh = await repo.findById(account.id);
    if (!(await bcrypt.compare(String(body.current_password || ""), fresh.password_hash))) {
      throw new ApiError(400, "Your current password is not correct.");
    }
    const pwError = validatePassword(body.new_password);
    if (pwError) throw new ApiError(400, pwError);
    if (await bcrypt.compare(body.new_password, fresh.password_hash)) {
      throw new ApiError(400, "Choose a password different from the current one.");
    }
    await repo.setPassword(account.id, await bcrypt.hash(body.new_password, 10), false);
    const updated = await repo.findById(account.id);
    return { token: signSupplierToken(updated), account: publicAccount(updated) };
  },

  async updateContact(account, body = {}) {
    const mobileNo = clean(body.mobile_no, 40);
    const whatsappNo = clean(body.whatsapp_no, 40);
    const address = clean(body.address, 300);
    const contactPerson = clean(body.contact_person, 120);
    if (!mobileNo) throw new ApiError(400, "Enter a mobile number.");
    await repo.updateContact(account.id, { contactPerson, mobileNo, address });
    if (account.supplier_id) {
      await supplierRepository.update(account.supplier_id, { mobileNo, whatsappNo, address });
    }
    return this.me(await repo.findById(account.id));
  },

  // ── Supply branch ───────────────────────────────────────────────────────
  async overview(user) {
    assertSupplyBranch(user);
    const [selfRegistration, logins, registrations] = await Promise.all([
      selfRegistrationOpen(),
      repo.listSupplierLogins(),
      repo.listRegistrations(null),
    ]);
    return { selfRegistration, logins, registrations };
  },

  async setSelfRegistration(user, enabled) {
    assertSupplyBranch(user);
    await adminRepository.updateSetting(SELF_REG_KEY, enabled ? "true" : "false", user.id);
    await adminRepository.logAction(user.id, "SUPPLIER_SELF_REGISTRATION_SET", "system_setting", null, { enabled: !!enabled });
    return { selfRegistration: !!enabled };
  },

  async createLogin(user, supplierId, origin) {
    assertSupplyBranch(user);
    const supplier = await supplierRepository.findById(supplierId);
    if (!supplier) throw new ApiError(404, "Supplier not found");
    if (supplier.is_active === false) throw new ApiError(400, "Reactivate this supplier before creating a login.");
    if (!EMAIL_RE.test(String(supplier.email || ""))) throw new ApiError(400, "This supplier has no valid email address. Edit the supplier first.");
    if (await repo.findBySupplierId(supplier.id)) throw new ApiError(409, `${supplier.name} already has a portal login.`);
    const other = await repo.findOpenByEmail(supplier.email);
    if (other) {
      throw new ApiError(409, other.status === "pending"
        ? `${supplier.email} has a registration waiting for approval. Approve it and link it to ${supplier.name} instead.`
        : `${supplier.email} is already used by another portal login.`);
    }

    const password = generateTemporaryPassword();
    await repo.createLogin({ supplierId: supplier.id, email: supplier.email, passwordHash: await bcrypt.hash(password, 10), createdBy: user.id });
    await adminRepository.logAction(user.id, "SUPPLIER_LOGIN_CREATED", "supplier", supplier.id, { email: supplier.email });
    const mail = await sendLoginEmail({ to: supplier.email, supplierName: supplier.name, password, origin, staff: await staffFor(user) });
    return { email: supplier.email, temporary_password: password, emailed: mail.sent, portal_link: portalLink(origin) };
  },

  async resetPassword(user, accountId, origin) {
    assertSupplyBranch(user);
    const account = await repo.findById(accountId);
    if (!account || !account.supplier_id) throw new ApiError(404, "Login not found");
    const password = generateTemporaryPassword();
    await repo.setPassword(account.id, await bcrypt.hash(password, 10), true);
    await adminRepository.logAction(user.id, "SUPPLIER_LOGIN_PASSWORD_RESET", "supplier", account.supplier_id, { email: account.email });
    const mail = await sendLoginEmail({ to: account.email, supplierName: account.supplier_name, password, origin, staff: await staffFor(user), reset: true });
    return { email: account.email, temporary_password: password, emailed: mail.sent, portal_link: portalLink(origin) };
  },

  async setLoginEnabled(user, accountId, enabled) {
    assertSupplyBranch(user);
    const account = await repo.findById(accountId);
    if (!account || !account.supplier_id) throw new ApiError(404, "Login not found");
    if (!["active", "disabled"].includes(account.status)) throw new ApiError(400, "This login cannot be changed.");
    await repo.setStatus(account.id, enabled ? "active" : "disabled", user.id);
    await adminRepository.logAction(user.id, enabled ? "SUPPLIER_LOGIN_ENABLED" : "SUPPLIER_LOGIN_DISABLED", "supplier", account.supplier_id, {});
    return { id: account.id, status: enabled ? "active" : "disabled" };
  },

  async approve(user, accountId, body = {}, origin) {
    assertSupplyBranch(user);
    const mode = body.mode === "link" ? "link" : "new";
    let supplierId = null;
    let category = null;
    if (mode === "link") {
      supplierId = Number(body.supplier_id);
      const supplier = supplierId && (await supplierRepository.findById(supplierId));
      if (!supplier) throw new ApiError(400, "Choose the existing supplier to link.");
    } else {
      category = clean(body.category, 120);
      if (!category || !(await supplierRepository.findCategoryByName(category))) throw new ApiError(400, "Choose a supplier category.");
    }

    const reg = await repo.approveRegistration(accountId, user.id, { mode, supplierId, category });
    const supplier = await supplierRepository.findById(reg.supplier_id);
    await adminRepository.logAction(user.id, "SUPPLIER_REGISTRATION_APPROVED", "supplier", reg.supplier_id, { email: reg.email, mode });
    const staff = await staffFor(user);
    await mailService.send({
      to: reg.email,
      replyTo: user.email,
      subject: "Supplier portal - registration approved",
      text:
        `Dear ${reg.contact_person || supplier?.name || "Supplier"},\n\n` +
        `Your supplier portal registration for ${supplier?.name || reg.company_name} has been approved. ` +
        `You can now sign in with the email and password you registered with.\n\n${portalLink(origin)}` +
        staffSignature(staff),
    });
    return { id: reg.id, supplier_id: reg.supplier_id, status: "active" };
  },

  async reject(user, accountId, reason) {
    assertSupplyBranch(user);
    const why = clean(reason, 500);
    if (!why) throw new ApiError(400, "Enter the reason so the supplier knows why.");
    const reg = await repo.reject(accountId, user.id, why);
    if (!reg) throw new ApiError(409, "This registration has already been handled");
    await adminRepository.logAction(user.id, "SUPPLIER_REGISTRATION_REJECTED", "supplier_account", reg.id, { email: reg.email, reason: why });
    const staff = await staffFor(user);
    await mailService.send({
      to: reg.email,
      replyTo: user.email,
      subject: "Supplier portal - registration not approved",
      text: `Dear ${reg.company_name},\n\nYour supplier portal registration was not approved.\nReason: ${why}` + staffSignature(staff),
    });
    return { id: reg.id, status: "rejected" };
  },
};
