import { query } from "../config/db.js";

export const migrateVoucherForms = async () => {
  const { rows } = await query(`SELECT to_regclass('payment_vouchers') AS t`);
  if (!rows[0].t) {
    console.log("Migration skipped: voucher forms (payment_vouchers not found)");
    return;
  }

  await query(`
    ALTER TABLE payment_vouchers
      ADD COLUMN IF NOT EXISTS voucher_type TEXT,
      ADD COLUMN IF NOT EXISTS voucher_no TEXT,
      ADD COLUMN IF NOT EXISTS financial_year INTEGER,
      ADD COLUMN IF NOT EXISTS object_code TEXT,
      ADD COLUMN IF NOT EXISTS invoice_no TEXT,
      ADD COLUMN IF NOT EXISTS inventory_no TEXT,
      ADD COLUMN IF NOT EXISTS ledger_folio TEXT,
      ADD COLUMN IF NOT EXISTS description TEXT,
      ADD COLUMN IF NOT EXISTS order_no TEXT,
      ADD COLUMN IF NOT EXISTS approval_label TEXT,
      ADD COLUMN IF NOT EXISTS authority_ref TEXT,
      ADD COLUMN IF NOT EXISTS payee_address TEXT,
      ADD COLUMN IF NOT EXISTS amount_without_vat NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS vat_percentage NUMERIC(5,2),
      ADD COLUMN IF NOT EXISTS vat_amount NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS stamp_fee NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS net_payable NUMERIC(14,2),
      ADD COLUMN IF NOT EXISTS amount_words TEXT,
      ADD COLUMN IF NOT EXISTS annexures JSONB NOT NULL DEFAULT '{}'::jsonb
  `);

  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_payment_vouchers_type_year_no
      ON payment_vouchers (voucher_type, financial_year, voucher_no)
      WHERE voucher_no IS NOT NULL AND voucher_type IS NOT NULL
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS voucher_object_codes (
      id BIGSERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      description TEXT,
      voucher_type TEXT,
      created_by BIGINT REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_used_at TIMESTAMPTZ
    )
  `);

  console.log("Voucher forms migration complete.");
};
