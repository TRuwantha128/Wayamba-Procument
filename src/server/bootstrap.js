// Everything the old Backend/server.js did before it started listening:
// make sure the database exists, run the schema bootstrap and every
// migration in the same order, start the push service and the hourly budget
// auto-reset.
//
// Next.js calls this once when the server starts (see instrumentation.js).
// It is also awaited by the API bridge, so the very first request can never
// run before the migrations have finished.

import "./config/timezone.js";
import pg from "pg";
import { env } from "./config/env.js";
import { query } from "./config/db.js";
import { initializeSchema } from "./db/initSchema.js";
import { migrateJobItems } from "./db/migrateJobItems.js";
import { migrateDelivery } from "./db/migration-delivery.js";
import { migrateAdmin } from "./db/migration-admin.js";
import { migrateRequestAttachments } from "./db/migration-request-attachments.js";
import { migrateSystemSettings } from "./db/migration-system-settings.js";
import { migrateMailSettings } from "./db/migration-mail-settings.js";
import { bootstrapSchema } from "./db/bootstrap-schema.js";
import { migrateSupplierPortal } from "./db/migration-supplier-portal.js";
import { migrateSupplierMessages } from "./db/migration-supplier-messages.js";
import { migrateSupplierQuotations } from "./db/migration-supplier-quotations.js";
import { migrateGatePasses } from "./db/migration-gate-passes.js";
import { migrateSupplierPush } from "./db/migration-supplier-push.js";
import { migrateSupplierPermissions } from "./db/migration-supplier-permissions.js";
import { migrateSecurityGates, migrateSecurityPermission } from "./db/migration-security-gates.js";
import { supplierPushService } from "./services/supplierPushService.js";
import { storageInfo } from "./utils/storage.js";
import { migrateProcurementTrack } from "./db/migration-procurement-track.js";
import { migrateUrgentProcurement } from "./db/migration-urgent-procurement.js";
import { migrateBackupRecovery } from "./db/migration-backup-recovery.js";
import { migratePasswordSecurity } from "./db/migration-password-security.js";
import { migrateBudgets } from "./db/migration-budgets.js";
import { migrateItemLevelJobs } from "./db/migration-item-level-jobs.js";
import { migrateRepeatOrders } from "./db/migration-repeat-orders.js";
import { migrateQuotationItemDetails } from "./db/migration-quotation-item-details.js";
import { migrateTecEvaluation } from "./db/migration-tec-evaluation.js";
import { migrateMissingSchema } from "./db/migration-missing-schema.js";
import { migrateSupplierCategories } from "./db/migration-supplier-categories.js";
import { migrateSpecializations } from "./db/migration-specializations.js";
import { migrateCommitteeDecisions } from "./db/migration-committee-decisions.js";
import { migratePurchaseOrderFields } from "./db/migration-purchase-order-fields.js";
import { migrateDeliveryLines } from "./db/migration-delivery-lines.js";
import { migrateNotificationRefs } from "./db/migration-notification-refs.js";
import { migrateVoucherForms } from "./db/migration-voucher-forms.js";
import { migrateDefaultRoles } from "./db/migration-default-roles.js";
import { migrateDefaultItemCatalog } from "./db/migration-default-item-catalog.js";
import { budgetService } from "./services/budgetService.js";

const ensureDatabaseExists = async () => {
  if (process.env.SKIP_DB_CREATE === "true") {
    console.log("Skipping database creation (SKIP_DB_CREATE=true).");
    return;
  }

  const parsed = new URL(env.databaseUrl);
  const managedDbHostPatterns = [
    "neon.tech",
    "supabase.co",
    "render.com",
    "railway.app",
  ];
  const isManagedDb = managedDbHostPatterns.some((pattern) =>
    parsed.hostname.includes(pattern),
  );

  if (isManagedDb) {
    console.log(
      `Skipping database creation for managed host '${parsed.hostname}'.`,
    );
    return;
  }

  const targetDbName = parsed.pathname.replace(/^\//, "");

  const adminUrl = new URL(env.databaseUrl);
  adminUrl.pathname = "/postgres";

  const { Client } = pg;
  const adminClient = new Client({
    connectionString: adminUrl.toString(),
  });

  await adminClient.connect();
  try {
    const check = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [targetDbName],
    );

    if (!check.rowCount) {
      await adminClient.query(
        `CREATE DATABASE "${targetDbName.replace(/"/g, "")}"`,
      );
      console.log(`Database '${targetDbName}' created.`);
    }
  } catch (error) {
    if (error?.code === "42501") {
      console.warn(
        "No permission to create database on this host. Continuing with existing database.",
      );
      return;
    }
    throw error;
  } finally {
    await adminClient.end();
  }
};

let budgetResetTimer = null;

const start = async () => {
  await ensureDatabaseExists();
  await query("SELECT 1");
  await bootstrapSchema();
  await initializeSchema();
  await migrateJobItems();
  await migrateDelivery();
  await migrateAdmin();
  await migrateRequestAttachments();
  await migrateSystemSettings();
  await migrateMailSettings();
  await migrateProcurementTrack();
  await migrateUrgentProcurement();
  await migrateBackupRecovery();
  await migratePasswordSecurity();
  await migrateBudgets();
  await migrateItemLevelJobs();
  await migrateRepeatOrders();
  await migrateQuotationItemDetails();
  await migrateTecEvaluation();
  await migrateMissingSchema();
  await migrateSupplierCategories();
  await migrateSupplierPortal();
  await migrateSupplierMessages();
  await migrateSupplierQuotations();
  await migrateGatePasses();
  await migrateSupplierPush();
  await migrateSecurityGates();
  await supplierPushService.init();
  await migrateSpecializations();
  await migrateCommitteeDecisions();
  await migratePurchaseOrderFields();
  await migrateDeliveryLines();
  await migrateNotificationRefs();
  await migrateVoucherForms();
  await migrateDefaultRoles();
  await migrateSupplierPermissions();
  await migrateSecurityPermission();
  await migrateDefaultItemCatalog();

  const runBudgetAutoReset = () =>
    budgetService.runAutoReset().catch((err) => console.error("Budget auto-reset failed:", err));
  await runBudgetAutoReset();
  if (!budgetResetTimer) {
    budgetResetTimer = setInterval(runBudgetAutoReset, 60 * 60 * 1000);
    budgetResetTimer.unref?.();
  }

  const s = storageInfo();
  console.log(`Database ready. File storage: ${s.driver} (${s.location})`);
};

// One shared promise: the work above happens once per server process, no
// matter how many requests arrive at the same time.
let startPromise = null;

export const bootstrap = () => {
  if (!startPromise) {
    startPromise = start().catch((error) => {
      // Let the next attempt try again instead of leaving the server stuck
      // on a failure that may have been a database still starting up.
      startPromise = null;
      console.error("Failed to prepare the database", error);
      throw error;
    });
  }
  return startPromise;
};

export default bootstrap;
