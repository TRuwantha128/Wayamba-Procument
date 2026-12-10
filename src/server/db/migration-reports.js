import { pool } from '../config/db.js';

const migrateReports = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS payment_vouchers (
        id SERIAL PRIMARY KEY,
        voucher_number VARCHAR(50) UNIQUE NOT NULL,
        job_id INTEGER REFERENCES jobs(id),
        purchase_order_id INTEGER REFERENCES purchase_orders(id),
        supplier_id INTEGER REFERENCES suppliers(id),
        invoice_reference VARCHAR(255),
        delivery_note_id INTEGER REFERENCES delivery_notes(id),
        payable_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
        department VARCHAR(255),
        voucher_date DATE NOT NULL DEFAULT CURRENT_DATE,
        status VARCHAR(50) NOT NULL DEFAULT 'generated',
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS delivery_notes (
        id SERIAL PRIMARY KEY,
        delivery_note_number VARCHAR(50) UNIQUE NOT NULL,
        job_id INTEGER REFERENCES jobs(id),
        purchase_order_id INTEGER REFERENCES purchase_orders(id),
        supplier_id INTEGER REFERENCES suppliers(id),
        department VARCHAR(255),
        delivery_date DATE,
        confirmed_by VARCHAR(255),
        remarks TEXT,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS delivery_note_items (
        id SERIAL PRIMARY KEY,
        delivery_note_id INTEGER REFERENCES delivery_notes(id) ON DELETE CASCADE,
        item_description TEXT NOT NULL,
        quantity_ordered INTEGER,
        quantity_delivered INTEGER,
        unit VARCHAR(100),
        remarks TEXT
      )
    `);

    await client.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name='jobs' AND column_name='funding_source'
        ) THEN
          ALTER TABLE jobs ADD COLUMN funding_source VARCHAR(255);
        END IF;
      END $$;
    `);

    await client.query('COMMIT');
    console.log('Reports migration completed successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Reports migration failed:', err.message);
    throw err;
  } finally {
    client.release();
  }
};

migrateReports().catch(() => process.exit(1));