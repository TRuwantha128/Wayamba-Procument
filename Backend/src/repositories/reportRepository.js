import { pool } from '../config/db.js';

const FACULTY_LABELS = {
  FAPM: 'Faculty of Agriculture & Plantation Management',
  FAS: 'Faculty of Applied Sciences',
  BSF: 'Faculty of Business Studies & Finance',
  FAL: 'Faculty of Livestock, Fisheries & Nutrition',
  FOT: 'Faculty of Technology',
  FOM: 'Faculty of Medicine',
};

const getFacultyLabel = (code) => FACULTY_LABELS[code] || code;

const reportRepository = {
  getQuarterlyStats: async (filters) => {
    const { year, quarter, faculty, procurement_method, funding_source, supplier_id, status } = filters;

    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;

    let conditions = [
      `EXTRACT(YEAR FROM j.created_at) = $1`,
      `EXTRACT(MONTH FROM j.created_at) BETWEEN $2 AND $3`
    ];
    let params = [year, startMonth, endMonth];
    let idx = 4;

    if (faculty) { conditions.push(`u.department = $${idx++}`); params.push(faculty); }
    if (procurement_method) { conditions.push(`j.procurement_method = $${idx++}`); params.push(procurement_method); }
    if (funding_source) { conditions.push(`pr.funding_source = $${idx++}`); params.push(funding_source); }
    if (supplier_id) { conditions.push(`po.supplier_id = $${idx++}`); params.push(supplier_id); }
    if (status) { conditions.push(`j.status = $${idx++}`); params.push(status); }

    const where = conditions.join(' AND ');

    const statsQuery = `
      SELECT
        COUNT(DISTINCT pr.id) AS total_requests,
        COUNT(DISTINCT CASE WHEN j.id IS NOT NULL THEN j.id END) AS approved_jobs,
        COUNT(DISTINCT CASE WHEN j.status = 'PO_GENERATED' THEN j.id END) AS completed_jobs,
        COUNT(DISTINCT CASE WHEN j.status NOT IN ('PO_GENERATED', 'CANCELLED') THEN j.id END) AS pending_jobs,
        COALESCE(SUM(po.total_amount), 0) AS total_procurement_value
      FROM purchase_requests pr
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN jobs j ON j.purchase_request_id = pr.id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
    `;

    const methodQuery = `
      SELECT
        j.procurement_method,
        COUNT(j.id) AS job_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM jobs j
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
      GROUP BY j.procurement_method
      ORDER BY total_value DESC
    `;

    const supplierQuery = `
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        COUNT(po.id) AS po_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN jobs j ON j.id = po.job_id
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      WHERE ${where}
      GROUP BY s.id, s.name
      ORDER BY total_value DESC
    `;

    const facultyQuery = `
      SELECT
        u.department AS faculty_code,
        COUNT(DISTINCT pr.id) AS request_count,
        COUNT(DISTINCT j.id) AS job_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM purchase_requests pr
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN jobs j ON j.purchase_request_id = pr.id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
      GROUP BY u.department
      ORDER BY total_value DESC
    `;

    const [stats, byMethod, bySupplier, byFaculty] = await Promise.all([
      pool.query(statsQuery, params),
      pool.query(methodQuery, params),
      pool.query(supplierQuery, params),
      pool.query(facultyQuery, params)
    ]);

    return {
      summary: stats.rows[0],
      by_method: byMethod.rows,
      by_supplier: bySupplier.rows,
      by_department: byFaculty.rows.map(r => ({
        ...r,
        department: getFacultyLabel(r.faculty_code)
      }))
    };
  },

  getAnnualStats: async (filters) => {
    const { year, faculty, procurement_method, funding_source, supplier_id, status } = filters;

    let conditions = [`EXTRACT(YEAR FROM j.created_at) = $1`];
    let params = [year];
    let idx = 2;

    if (faculty) { conditions.push(`u.department = $${idx++}`); params.push(faculty); }
    if (procurement_method) { conditions.push(`j.procurement_method = $${idx++}`); params.push(procurement_method); }
    if (funding_source) { conditions.push(`pr.funding_source = $${idx++}`); params.push(funding_source); }
    if (supplier_id) { conditions.push(`po.supplier_id = $${idx++}`); params.push(supplier_id); }
    if (status) { conditions.push(`j.status = $${idx++}`); params.push(status); }

    const where = conditions.join(' AND ');

    const totalQuery = `
      SELECT
        COALESCE(SUM(po.total_amount), 0) AS total_annual_value,
        COUNT(DISTINCT j.id) AS total_jobs,
        COUNT(DISTINCT pr.id) AS total_requests
      FROM jobs j
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
    `;

    const fundingQuery = `
      SELECT
        pr.funding_source,
        COUNT(j.id) AS job_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM jobs j
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
      GROUP BY pr.funding_source
      ORDER BY total_value DESC
    `;

    const facultyQuery = `
      SELECT
        u.department AS faculty_code,
        COUNT(DISTINCT pr.id) AS request_count,
        COUNT(DISTINCT j.id) AS job_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM purchase_requests pr
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN jobs j ON j.purchase_request_id = pr.id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
      GROUP BY u.department
      ORDER BY total_value DESC
    `;

    const methodQuery = `
      SELECT
        j.procurement_method,
        COUNT(j.id) AS job_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM jobs j
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
      GROUP BY j.procurement_method
      ORDER BY total_value DESC
    `;

    const supplierQuery = `
      SELECT
        s.id AS supplier_id,
        s.name AS supplier_name,
        COUNT(po.id) AS po_count,
        COALESCE(SUM(po.total_amount), 0) AS total_value
      FROM purchase_orders po
      JOIN suppliers s ON s.id = po.supplier_id
      JOIN jobs j ON j.id = po.job_id
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      WHERE ${where}
      GROUP BY s.id, s.name
      ORDER BY total_value DESC
    `;

    const deliveryQuery = `
      SELECT
        COUNT(dn.id) AS total_deliveries,
        COUNT(CASE WHEN dc.status = 'ACCEPTED' THEN 1 END) AS confirmed_deliveries,
        COALESCE(SUM(po.total_amount), 0) AS delivered_value
      FROM delivery_notes dn
      JOIN purchase_orders po ON po.id = dn.po_id
      JOIN delivery_confirmations dc ON dc.id = dn.delivery_confirmation_id
      JOIN jobs j ON j.id = dn.job_id
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      WHERE ${where}
    `;

    const voucherQuery = `
      SELECT
        COUNT(pv.id) AS total_vouchers,
        COALESCE(SUM(pv.payable_amount), 0) AS total_payable
      FROM payment_vouchers pv
      JOIN jobs j ON j.id = pv.job_id
      JOIN purchase_requests pr ON pr.id = j.purchase_request_id
      JOIN users u ON u.id = pr.requester_id
      LEFT JOIN purchase_orders po ON po.job_id = j.id
      WHERE ${where}
    `;

    const [total, byFunding, byFaculty, byMethod, bySupplier, delivery, voucher] = await Promise.all([
      pool.query(totalQuery, params),
      pool.query(fundingQuery, params),
      pool.query(facultyQuery, params),
      pool.query(methodQuery, params),
      pool.query(supplierQuery, params),
      pool.query(deliveryQuery, params),
      pool.query(voucherQuery, params)
    ]);

    return {
      summary: total.rows[0],
      by_funding_source: byFunding.rows,
      by_department: byFaculty.rows.map(r => ({
        ...r,
        department: getFacultyLabel(r.faculty_code)
      })),
      by_method: byMethod.rows,
      by_supplier: bySupplier.rows,
      delivery_summary: delivery.rows[0],
      voucher_summary: voucher.rows[0]
    };
  },

  getFilterOptions: async () => {
    const [methods, funding, suppliers] = await Promise.all([
      pool.query(`SELECT DISTINCT procurement_method FROM jobs WHERE procurement_method IS NOT NULL ORDER BY procurement_method`),
      pool.query(`SELECT DISTINCT funding_source FROM purchase_requests WHERE funding_source IS NOT NULL ORDER BY funding_source`),
      pool.query(`SELECT id, name FROM suppliers WHERE is_active = TRUE ORDER BY name`)
    ]);

    const faculties = [
      { value: 'FAPM', label: 'Faculty of Agriculture & Plantation Management (Makandura)' },
      { value: 'FAS', label: 'Faculty of Applied Sciences (Kuliyapitiya)' },
      { value: 'BSF', label: 'Faculty of Business Studies & Finance (Kuliyapitiya)' },
      { value: 'FAL', label: 'Faculty of Livestock, Fisheries & Nutrition (Makandura)' },
      { value: 'FOT', label: 'Faculty of Technology (Kuliyapitiya)' },
      { value: 'FOM', label: 'Faculty of Medicine (Kuliyapitiya)' },
    ];

    return {
      faculties,
      procurement_methods: methods.rows.map(r => r.procurement_method),
      funding_sources: funding.rows.map(r => r.funding_source),
      suppliers: suppliers.rows
    };
  }
};
export default reportRepository;