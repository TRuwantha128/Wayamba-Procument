import { query } from "../config/db.js";

export const migrateBudgets = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS fund_budget_years (
      id BIGSERIAL PRIMARY KEY,
      label TEXT NOT NULL,
      starts_on DATE NOT NULL,
      ends_on DATE,
      status TEXT NOT NULL DEFAULT 'active',
      closed_at TIMESTAMPTZ,
      closed_by BIGINT REFERENCES users(id),
      close_reason TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS fund_budgets (
      id BIGSERIAL PRIMARY KEY,
      year_id BIGINT NOT NULL REFERENCES fund_budget_years(id) ON DELETE CASCADE,
      funding_source TEXT NOT NULL,
      holder_user_id BIGINT NOT NULL REFERENCES users(id),
      parent_budget_id BIGINT REFERENCES fund_budgets(id) ON DELETE RESTRICT,
      amount NUMERIC(18,2) NOT NULL DEFAULT 0,
      note TEXT,
      created_by BIGINT REFERENCES users(id),
      updated_by BIGINT REFERENCES users(id),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (year_id, funding_source, holder_user_id)
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS fund_budget_members (
      budget_id BIGINT NOT NULL REFERENCES fund_budgets(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL REFERENCES users(id),
      added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (budget_id, user_id)
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS fund_budget_commitments (
      id BIGSERIAL PRIMARY KEY,
      budget_id BIGINT NOT NULL REFERENCES fund_budgets(id) ON DELETE RESTRICT,
      purchase_request_id BIGINT NOT NULL UNIQUE REFERENCES purchase_requests(id) ON DELETE CASCADE,
      estimated_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
      actual_amount NUMERIC(18,2),
      over_budget_ack BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      spent_at TIMESTAMPTZ
    );
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS fund_budget_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT,
      updated_by BIGINT REFERENCES users(id),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await query(`CREATE INDEX IF NOT EXISTS idx_fund_budgets_year_source ON fund_budgets(year_id, funding_source);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_fund_budgets_parent ON fund_budgets(parent_budget_id);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_fund_budget_members_user ON fund_budget_members(user_id);`);
  await query(`CREATE INDEX IF NOT EXISTS idx_fund_budget_commitments_budget ON fund_budget_commitments(budget_id);`);

  const { rows } = await query(`SELECT id FROM fund_budget_years WHERE status = 'active' LIMIT 1`);
  if (!rows[0]) {
    const year = new Date().getFullYear();
    await query(
      `INSERT INTO fund_budget_years (label, starts_on, status) VALUES ($1, $2, 'active')`,
      [String(year), `${year}-01-01`]
    );
  }

  console.log("Migration complete: fund budgets");
};

export default migrateBudgets;
