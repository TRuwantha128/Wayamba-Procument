import crypto from "crypto";
import bcrypt from "bcrypt";
import { ApiError } from "../utils/apiError.js";
import { generateTemporaryPassword } from "../utils/passwordPolicy.js";
import { securityRepository as repo } from "../repositories/securityRepository.js";
import { gatePassRepository } from "../repositories/gatePassRepository.js";
import { adminRepository } from "../repositories/adminRepository.js";
import { signSecurityToken } from "../middleware/securityAuth.js";
import { todayColombo } from "./supplierQuotationService.js";

const QR_PREFIX = "WUGP1:";
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,39}$/;

const hasPerm = (user, p) => (user?.permissions || []).map((x) => x.toUpperCase()).includes(p);
const assertManager = (user) => {
  if (!hasPerm(user, "SECURITY_ACCOUNTS")) throw new ApiError(403, "You don't have permission to manage security gate logins");
};

const text = (v, max) => {
  const s = String(v ?? "").trim().replace(/\s+/g, " ");
  return s ? s.slice(0, max) : null;
};
const nice = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const sameCode = (a, b) => {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const startOfTodayColombo = () => new Date(`${todayColombo()}T00:00:00+05:30`).toISOString();

const readGateName = (v) => {
  const name = text(v, 80);
  if (!name || name.length < 2) throw new ApiError(400, "Enter the gate name, for example Main Gate - Kuliyapitiya.");
  return name;
};

const readGuardName = (v) => {
  const name = text(v, 80);
  if (!name || name.length < 2 || !/[A-Za-z඀-෿஀-௿]/.test(name)) {
    throw new ApiError(400, "Enter your name (the security officer on duty now).");
  }
  return name;
};

// Pass number typed by the guard: "GP/2026/0007", "gp 2026 7", "2026/7".
const normalisePassNumber = (v) => {
  const s = String(v || "").toUpperCase().replace(/\s+/g, "/").replace(/\/+/g, "/");
  const m = s.match(/^(?:GP\/?)?(\d{4})\/(\d{1,6})$/);
  return m ? `GP/${m[1]}/${m[2].padStart(4, "0")}` : null;
};

// What the guard is told about a pass.
const verdict = (pass, today = todayColombo()) => {
  if (pass.status === "CANCELLED") return { result: "CANCELLED", message: "This gate pass was cancelled. Do not let the vehicle in. Call the supply branch." };
  if (pass.status !== "CONFIRMED") return { result: "NOT_APPROVED", message: "This gate pass is not approved yet. Do not let the vehicle in. Call the supply branch." };
  if (pass.delivery_date > today) return { result: "NOT_YET", message: `This pass is for ${nice(pass.delivery_date)}. It cannot be used before that day.` };
  if (pass.valid_until < today) return { result: "EXPIRED", message: `This pass expired on ${nice(pass.valid_until)}. Do not let the vehicle in.` };
  return { result: "VALID", message: "Check the vehicle number and the driver before letting them in." };
};

const guardView = async (pass) => {
  const po = await gatePassRepository.findPo(pass.po_id);
  const items = (Array.isArray(po?.items) ? po.items : []).map((i) => ({ name: i.itemName || i.item_name, quantity: i.quantity }));
  return {
    id: pass.id,
    pass_number: pass.pass_number,
    supplier_name: pass.supplier_name,
    po_number: pass.po_number,
    delivery_date: pass.delivery_date,
    valid_until: pass.valid_until,
    time_window: pass.time_window,
    delivery_location: pass.delivery_location,
    notes: pass.notes,
    confirmed_by_name: pass.confirmed_by_name,
    vehicles: pass.vehicles.map((v) => ({
      id: v.id,
      vehicle_number: v.vehicle_number,
      vehicle_type: v.vehicle_type,
      driver_name: v.driver_name,
      driver_nic: v.driver_nic,
      driver_mobile: v.driver_mobile,
      entered_at: v.entered_at,
      entered_gate: v.entered_gate,
      entered_guard: v.entered_guard,
      exited_at: v.exited_at,
      exited_gate: v.exited_gate,
      exited_guard: v.exited_guard,
      inside: !!v.entered_at && !v.exited_at,
    })),
    items,
  };
};

const scanBase = ({ account, session }) => ({
  accountId: account.id,
  sessionId: session.id,
  gateName: account.gate_name,
  guardName: session.guard_name,
});

const publicAccount = (a) => ({
  id: a.id,
  gate_name: a.gate_name,
  username: a.username,
  is_active: a.is_active,
  last_login_at: a.last_login_at,
  created_at: a.created_at,
  created_by_name: a.created_by_name,
  last_guard_name: a.last_guard_name,
  last_session_started_at: a.last_session_started_at,
  last_session_ended_at: a.last_session_ended_at,
  scans_today: a.scans_today,
});

export const securityGateService = {
  // ── Gate app ────────────────────────────────────────────────────────────
  async login(body = {}, { ip, device } = {}) {
    const username = String(body.username || "").trim().toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!username || !password) throw new ApiError(400, "Enter the gate username and password.");
    const guardName = readGuardName(body.guard_name);

    const account = await repo.findByUsername(username);
    if (!account || !(await bcrypt.compare(password, account.password_hash))) {
      throw new ApiError(401, "Incorrect username or password.");
    }
    if (!account.is_active) throw new ApiError(403, "This gate login is turned off. Please contact the supply branch.");

    const session = await repo.startSession(account.id, guardName, { ip, device: text(device, 200) });
    return {
      token: signSecurityToken(account, session),
      account: { gate_name: account.gate_name, username: account.username },
      guard_name: session.guard_name,
      started_at: session.started_at,
    };
  },

  me({ account, session }) {
    return {
      account: { gate_name: account.gate_name, username: account.username },
      guard_name: session.guard_name,
      started_at: session.started_at,
    };
  },

  async logout({ session }) {
    await repo.endSession(session.id);
    return { ok: true };
  },

  // Scan of the QR code, or the pass number and 6-digit code typed by the guard.
  async check(sec, body = {}) {
    const base = scanBase(sec);
    let passId = null;
    let entered = null;
    const qr = String(body.code || "").trim();

    if (qr) {
      entered = "QR";
      if (qr.startsWith(QR_PREFIX)) passId = await repo.findPassIdByToken(qr.slice(QR_PREFIX.length));
      if (!passId) {
        await repo.logScan({ ...base, action: "CHECK", result: "NOT_FOUND", enteredCode: "QR" });
        throw new ApiError(404, qr.startsWith(QR_PREFIX)
          ? "This QR code is not a valid gate pass. Do not let the vehicle in."
          : "This is not a university gate pass QR code.");
      }
    } else {
      const number = normalisePassNumber(body.pass_number);
      const code = String(body.verify_code || "").replace(/\s+/g, "");
      if (!number) throw new ApiError(400, "Enter the pass number, for example GP/2026/0012.");
      if (!/^\d{6}$/.test(code)) throw new ApiError(400, "Enter the 6-digit gate code shown on the pass.");
      entered = number;
      const row = await repo.findPassByNumber(number);
      if (!row || !sameCode(row.verify_code, code)) {
        await repo.logScan({ ...base, action: "CHECK", result: "NOT_FOUND", enteredCode: number });
        throw new ApiError(404, "No gate pass matches that number and code. Check them again.");
      }
      passId = row.id;
    }

    const pass = await gatePassRepository.findById(passId);
    const v = verdict(pass);
    await repo.logScan({ ...base, passId, action: "CHECK", result: v.result, enteredCode: entered });
    return { ...v, pass: await guardView(pass) };
  },

  async enter(sec, passId, vehicleId) {
    return this.move(sec, passId, vehicleId, "ENTER");
  },

  async exit(sec, passId, vehicleId) {
    return this.move(sec, passId, vehicleId, "EXIT");
  },

  async move(sec, passId, vehicleId, action) {
    const pass = await gatePassRepository.findById(passId);
    if (!pass) throw new ApiError(404, "Gate pass not found");
    if (!(await repo.checkedInSession(sec.session.id, pass.id))) throw new ApiError(409, "Scan the gate pass again first.");
    const vehicle = pass.vehicles.find((x) => String(x.id) === String(vehicleId));
    if (!vehicle) throw new ApiError(404, "This vehicle is not on the gate pass.");
    const who = { gateName: sec.account.gate_name, guardName: sec.session.guard_name };

    if (action === "ENTER") {
      const v = verdict(pass);
      if (v.result !== "VALID") throw new ApiError(400, v.message);
      if (!(await repo.markEntered(vehicle.id, who))) {
        throw new ApiError(409, `${vehicle.vehicle_number} is already inside${vehicle.entered_gate ? ` (entered at ${vehicle.entered_gate})` : ""}.`);
      }
    } else if (!(await repo.markExited(vehicle.id, who))) {
      throw new ApiError(409, `${vehicle.vehicle_number} is not recorded as inside, so it cannot be marked as gone out.`);
    }

    await repo.logScan({ ...scanBase(sec), passId: pass.id, vehicleId: vehicle.id, vehicleNumber: vehicle.vehicle_number, action, result: "OK" });
    const fresh = await gatePassRepository.findById(pass.id);
    return { ...verdict(fresh), pass: await guardView(fresh) };
  },

  async history({ account }) {
    return repo.listScans({ accountId: account.id, since: startOfTodayColombo(), limit: 150 });
  },

  // ── Supply branch ───────────────────────────────────────────────────────
  async list(user) {
    assertManager(user);
    return (await repo.list()).map(publicAccount);
  },

  async create(user, body = {}) {
    assertManager(user);
    const gateName = readGateName(body.gate_name);
    const username = String(body.username || "").trim().toLowerCase();
    if (!USERNAME_RE.test(username)) {
      throw new ApiError(400, "Username: 3 to 40 small letters or numbers (dot, dash and underscore allowed), for example maingate.");
    }
    if (await repo.findByUsername(username)) throw new ApiError(409, `The username ${username} is already used.`);
    const password = generateTemporaryPassword();
    const created = await repo.create({ gateName, username, passwordHash: await bcrypt.hash(password, 10), createdBy: user.id });
    await adminRepository.logAction(user.id, "SECURITY_LOGIN_CREATED", "security_account", created.id, { gate_name: gateName, username });
    return { id: created.id, gate_name: gateName, username, password };
  },

  async rename(user, id, body = {}) {
    assertManager(user);
    const account = await repo.findById(id);
    if (!account) throw new ApiError(404, "Gate login not found");
    const gateName = readGateName(body.gate_name);
    await repo.rename(id, gateName);
    await adminRepository.logAction(user.id, "SECURITY_LOGIN_RENAMED", "security_account", id, { from: account.gate_name, to: gateName });
    return { id, gate_name: gateName };
  },

  async resetPassword(user, id) {
    assertManager(user);
    const account = await repo.findById(id);
    if (!account) throw new ApiError(404, "Gate login not found");
    const password = generateTemporaryPassword();
    await repo.setPassword(id, await bcrypt.hash(password, 10));
    await adminRepository.logAction(user.id, "SECURITY_LOGIN_PASSWORD_RESET", "security_account", id, { username: account.username });
    return { id, gate_name: account.gate_name, username: account.username, password };
  },

  async setActive(user, id, active) {
    assertManager(user);
    const account = await repo.findById(id);
    if (!account) throw new ApiError(404, "Gate login not found");
    await repo.setActive(id, active);
    await adminRepository.logAction(user.id, active ? "SECURITY_LOGIN_ENABLED" : "SECURITY_LOGIN_DISABLED", "security_account", id, { username: account.username });
    return { id, is_active: active };
  },

  async activity(user, accountId) {
    assertManager(user);
    const [sessions, scans] = await Promise.all([
      repo.listSessions({ accountId, limit: 100 }),
      repo.listScans({ accountId, limit: 300 }),
    ]);
    return { sessions, scans };
  },
};
