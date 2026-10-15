import "./src/config/timezone.js";
import app from "./src/app.js";
import pg from "pg";
import { env } from "./src/config/env.js";
import { query } from "./src/config/db.js";
import { initializeSchema } from "./src/db/initSchema.js";
import { migrateJobItems } from "./src/db/migrateJobItems.js";
import { migrateDelivery } from "./src/db/migration-delivery.js";
import { migrateAdmin } from "./src/db/migration-admin.js";
import { migrateRequestAttachments } from "./src/db/migration-request-attachments.js";
import { migrateSystemSettings } from "./src/db/migration-system-settings.js";
import { migrateMailSettings } from "./src/db/migration-mail-settings.js";
import { bootstrapSchema } from "./src/db/bootstrap-schema.js";
import { migrateSupplierPortal } from "./src/db/migration-supplier-portal.js";
import { migrateSupplierMessages } from "./src/db/migration-supplier-messages.js";
import { migrateSupplierQuotations } from "./src/db/migration-supplier-quotations.js";
import { migrateGatePasses } from "./src/db/migration-gate-passes.js";
import { migrateSupplierPush } from "./src/db/migration-supplier-push.js";
import { migrateSupplierPermissions } from "./src/db/migration-supplier-permissions.js";
import { migrateSecurityGates, migrateSecurityPermission } from "./src/db/migration-security-gates.js";
import { supplierPushService } from "./src/services/supplierPushService.js";
import { storageInfo } from "./src/utils/storage.js";
import { migrateProcurementTrack } from "./src/db/migration-procurement-track.js";
import { migrateUrgentProcurement } from "./src/db/migration-urgent-procurement.js";
import { migrateBackupRecovery } from "./src/db/migration-backup-recovery.js";
import { migratePasswordSecurity } from "./src/db/migration-password-security.js";
import { migrateBudgets } from "./src/db/migration-budgets.js";
import { migrateItemLevelJobs } from "./src/db/migration-item-level-jobs.js";
import { migrateRepeatOrders } from "./src/db/migration-repeat-orders.js";
import { migrateQuotationItemDetails } from "./src/db/migration-quotation-item-details.js";
import { migrateTecEvaluation } from "./src/db/migration-tec-evaluation.js";
import { migrateMissingSchema } from "./src/db/migration-missing-schema.js";
import { migrateSupplierCategories } from "./src/db/migration-supplier-categories.js";
import { migrateSpecializations } from "./src/db/migration-specializations.js";
import { migrateCommitteeDecisions } from "./src/db/migration-committee-decisions.js";
import { migratePurchaseOrderFields } from "./src/db/migration-purchase-order-fields.js";
import { migrateDeliveryLines } from "./src/db/migration-delivery-lines.js";
import { migrateNotificationRefs } from "./src/db/migration-notification-refs.js";
import { migrateVoucherForms } from "./src/db/migration-voucher-forms.js";
import { migrateDefaultRoles } from "./src/db/migration-default-roles.js";
import { migrateDefaultItemCatalog } from "./src/db/migration-default-item-catalog.js";
import { budgetService } from "./src/services/budgetService.js";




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
  setInterval(runBudgetAutoReset, 60 * 60 * 1000);


  app.listen(env.port, () => {
    console.log(`Server is running on port ${env.port}`);
    const s = storageInfo();
    console.log(`File storage: ${s.driver} (${s.location})`);
  });
};

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
