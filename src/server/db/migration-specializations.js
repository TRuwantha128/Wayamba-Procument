import { query } from "../config/db.js";

// TEC / committee member specializations used to be a fixed list in the
// frontend. They now live in a table so supply branch can add, rename and
// delete them. group_key matches the groups shown in the picker
// (ict, eng, sci, med, office, admin); anything else shows under "Other".
const DEFAULTS = {
  ict: ["Information Technology", "Computer Hardware & Networking", "Software & Licensing", "Telecommunication", "Audio Visual & Multimedia", "Electronics", "Cyber Security"],
  eng: ["Electrical Engineering", "Civil Engineering", "Mechanical Engineering", "Building & Construction Works", "Air Conditioning & Refrigeration", "Water Supply & Sanitation", "Solar & Renewable Energy", "Automobile & Vehicles"],
  sci: ["Laboratory Equipment", "Scientific Instruments", "Chemicals & Reagents", "Biological Sciences", "Agricultural Equipment", "Food Science & Technology", "Environmental Science"],
  med: ["Medical Equipment", "Pharmaceuticals", "Health & Safety", "Dental Equipment"],
  office: ["Office Equipment", "Furniture & Fittings", "Stationery & Printing", "Library & Books", "Sports Equipment", "Cleaning & Janitorial Services", "Security Services", "Catering Services", "Transport Services"],
  admin: ["General Procurement", "Finance & Accounts", "Legal & Contracts", "Consultancy Services", "Training & Education Services"],
};

const DEFAULT_GROUPS = [
  ["ict", "ICT & Electronics", "blue"],
  ["eng", "Engineering & Works", "amber"],
  ["sci", "Science & Laboratory", "teal"],
  ["med", "Health & Medical", "red"],
  ["office", "Office & Facilities", "violet"],
  ["admin", "Finance & Administration", "green"],
];

export const migrateSpecializations = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS specialization_groups (
      id BIGSERIAL PRIMARY KEY,
      group_key TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'blue',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const groupsSeeded = await query(`SELECT 1 FROM specialization_groups LIMIT 1`);
  if (groupsSeeded.rowCount === 0) {
    for (const [key, label, tone] of DEFAULT_GROUPS) {
      await query(
        `INSERT INTO specialization_groups (group_key, label, tone) VALUES ($1, $2, $3) ON CONFLICT (group_key) DO NOTHING`,
        [key, label, tone],
      );
    }
  }

  await query(`
    CREATE TABLE IF NOT EXISTS specializations (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      group_key TEXT NOT NULL DEFAULT 'other',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const seeded = await query(`SELECT 1 FROM specializations LIMIT 1`);
  if (seeded.rowCount === 0) {
    for (const [groupKey, names] of Object.entries(DEFAULTS)) {
      for (const name of names) {
        await query(
          `INSERT INTO specializations (name, group_key) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING`,
          [name, groupKey],
        );
      }
    }
  }

  const { rows } = await query(`SELECT to_regclass('public.tec_board_members') AS t`);
  if (rows[0].t) {
    await query(`
      INSERT INTO specializations (name, group_key)
      SELECT DISTINCT TRIM(specialization), 'other' FROM tec_board_members
       WHERE specialization IS NOT NULL AND TRIM(specialization) <> ''
      ON CONFLICT (name) DO NOTHING
    `);
  }
};
