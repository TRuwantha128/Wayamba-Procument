import { useState, useEffect, useCallback } from 'react';
import { reportEndpoints } from '../api/reportEndpoints';
import './Reports.css';

const currentYear = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => currentYear - i);
const QUARTERS = [1, 2, 3, 4];

const formatCurrency = (val) =>
  `LKR ${Number(val || 0).toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;

const StatCard = ({ label, value, accent }) => (
  <div className={`report-stat-card ${accent ? 'accent' : ''}`}>
    <div className="stat-label">{label}</div>
    <div className="stat-value">{value}</div>
  </div>
);

const DataTable = ({ headers, rows, emptyMsg = 'No data available' }) => (
  <div className="report-table-wrap">
    {rows.length === 0 ? (
      <div className="report-empty">{emptyMsg}</div>
    ) : (
      <table className="report-table">
        <thead>
          <tr>{headers.map((h, i) => <th key={i}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row.map((cell, j) => <td key={j}>{cell ?? '-'}</td>)}</tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
);

export default function Reports() {
  const [reportType, setReportType] = useState('quarterly');
  const [filters, setFilters] = useState({ year: currentYear, quarter: 1 });
  const [filterOptions, setFilterOptions] = useState({ departments: [], procurement_methods: [], funding_sources: [], suppliers: [] });
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [generated, setGenerated] = useState(false);

  useEffect(() => {
    reportEndpoints.getFilterOptions()
.then(res => {
  const d = res.data.data;
  setFilterOptions({
    departments: d.faculties || [],        
    procurement_methods: d.procurement_methods || [],
    funding_sources: d.funding_sources || [],
    suppliers: d.suppliers || []
  });
})      .catch(() => {});
  }, []);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value || undefined }));
    setGenerated(false);
  };

  const buildParams = useCallback(() => {
    const params = {};
    Object.entries(filters).forEach(([k, v]) => { if (v !== undefined && v !== '') params[k] = v; });
    if (reportType === 'quarterly' && !params.quarter) params.quarter = 1;
    return params;
  }, [filters, reportType]);

  const generateReport = async () => {
    setLoading(true);
    setError('');
    setReportData(null);
    try {
      const params = buildParams();
      const res = reportType === 'quarterly'
        ? await reportEndpoints.getQuarterlyReport(params)
        : await reportEndpoints.getAnnualReport(params);
      setReportData(res.data.data);
      setGenerated(true);
    } catch {
      setError('Failed to generate report. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = (format) => {
    const params = buildParams();
    const token = sessionStorage.getItem('token');
    const paramWithToken = { ...params, token };

    let url;
    if (reportType === 'quarterly') {
      url = format === 'pdf'
        ? reportEndpoints.exportQuarterlyPDF(paramWithToken)
        : reportEndpoints.exportQuarterlyExcel(paramWithToken);
    } else {
      url = format === 'pdf'
        ? reportEndpoints.exportAnnualPDF(paramWithToken)
        : reportEndpoints.exportAnnualExcel(paramWithToken);
    }
    window.open(url, '_blank');
  };

  const renderQuarterly = () => {
    if (!reportData) return null;
    // ✅ Fixed: default fallbacks to prevent .map() crash on undefined
    const { summary: s, by_method = [], by_supplier = [], by_department = [] } = reportData;
    return (
      <>
        <div className="report-stats-grid">
          <StatCard label="Total Requests" value={Number(s.total_requests)} />
          <StatCard label="Approved Jobs" value={Number(s.approved_jobs)} />
          <StatCard label="Completed Jobs" value={Number(s.completed_jobs)} accent />
          <StatCard label="Pending Jobs" value={Number(s.pending_jobs)} />
          <StatCard label="Total Procurement Value" value={formatCurrency(s.total_procurement_value)} accent />
        </div>

        <div className="report-section">
          <h3>Procurement by Method</h3>
          <DataTable
            headers={['Method', 'Job Count', 'Total Value']}
            rows={by_method.map(r => [r.procurement_method, Number(r.job_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>Procurement by Supplier</h3>
          <DataTable
            headers={['Supplier', 'PO Count', 'Total Value']}
            rows={by_supplier.map(r => [r.supplier_name, Number(r.po_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>Procurement by Faculty</h3>
          <DataTable
            headers={['Faculty', 'Requests', 'Jobs', 'Total Value']}
            rows={by_department.map(r => [r.department || "No Department", Number(r.request_count), Number(r.job_count), formatCurrency(r.total_value)])}
          />
        </div>
      </>
    );
  };

  const renderAnnual = () => {
    if (!reportData) return null;
    // ✅ Fixed: default fallbacks to prevent .map() crash on undefined
    const { summary: s, by_funding_source = [], by_department = [], by_method = [], by_supplier = [], delivery_summary: d, voucher_summary: v } = reportData;
    return (
      <>
        <div className="report-stats-grid">
          <StatCard label="Total Annual Value" value={formatCurrency(s.total_annual_value)} accent />
          <StatCard label="Total Jobs" value={Number(s.total_jobs)} />
          <StatCard label="Total Requests" value={Number(s.total_requests)} />
          <StatCard label="Confirmed Deliveries" value={Number(d.confirmed_deliveries)} />
          <StatCard label="Total Vouchers" value={Number(v.total_vouchers)} />
          <StatCard label="Total Payable" value={formatCurrency(v.total_payable)} accent />
        </div>

        <div className="report-section">
          <h3>By Funding Source</h3>
          <DataTable
            headers={['Funding Source', 'Jobs', 'Total Value']}
            rows={by_funding_source.map(r => [r.funding_source, Number(r.job_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>By Faculty</h3>
          <DataTable
            headers={['Faculty', 'Requests', 'Jobs', 'Total Value']}
            rows={by_department.map(r => [r.department || "No Department", Number(r.request_count), Number(r.job_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>By Procurement Method</h3>
          <DataTable
            headers={['Method', 'Jobs', 'Total Value']}
            rows={by_method.map(r => [r.procurement_method, Number(r.job_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>Supplier Annual Totals</h3>
          <DataTable
            headers={['Supplier', 'PO Count', 'Total Value']}
            rows={by_supplier.map(r => [r.supplier_name, Number(r.po_count), formatCurrency(r.total_value)])}
          />
        </div>

        <div className="report-section">
          <h3>Delivery Summary</h3>
          <DataTable
            headers={['Metric', 'Value']}
            rows={[
              ['Total Deliveries', Number(d.total_deliveries)],
              ['Confirmed Deliveries', Number(d.confirmed_deliveries)],
              ['Delivered Value', formatCurrency(d.delivered_value)]
            ]}
          />
        </div>

        <div className="report-section">
          <h3>Payment Voucher Summary</h3>
          <DataTable
            headers={['Metric', 'Value']}
            rows={[
              ['Total Vouchers', Number(v.total_vouchers)],
              ['Total Payable Amount', formatCurrency(v.total_payable)]
            ]}
          />
        </div>
      </>
    );
  };

  return (
    <div className="reports-page">
      <div className="reports-header">
        <h1>Reports</h1>
        <p>Generate quarterly and annual procurement management reports</p>
      </div>

      <div className="reports-type-tabs">
        <button
          className={`type-tab ${reportType === 'quarterly' ? 'active' : ''}`}
          onClick={() => { setReportType('quarterly'); setReportData(null); setGenerated(false); }}
        >
          Quarterly Report
        </button>
        <button
          className={`type-tab ${reportType === 'annual' ? 'active' : ''}`}
          onClick={() => { setReportType('annual'); setReportData(null); setGenerated(false); }}
        >
          Annual Report
        </button>
      </div>

      <div className="reports-filters-card">
        <h2>Filters</h2>
        <div className="reports-filters-grid">
          <div className="filter-group">
            <label>Year *</label>
            <select name="year" value={filters.year} onChange={handleFilterChange}>
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          {reportType === 'quarterly' && (
            <div className="filter-group">
              <label>Quarter *</label>
              <select name="quarter" value={filters.quarter} onChange={handleFilterChange}>
                {QUARTERS.map(q => <option key={q} value={q}>Q{q}</option>)}
              </select>
            </div>
          )}

          <div className="filter-group">
            <label>Faculty</label>
            <select name="department" value={filters.department || ''} onChange={handleFilterChange}>
              <option value="">All Faculties</option>
{filterOptions.departments.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Procurement Method</label>
            <select name="procurement_method" value={filters.procurement_method || ''} onChange={handleFilterChange}>
              <option value="">All Methods</option>
              {filterOptions.procurement_methods.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Funding Source</label>
            <select name="funding_source" value={filters.funding_source || ''} onChange={handleFilterChange}>
              <option value="">All Sources</option>
              {filterOptions.funding_sources.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Supplier</label>
            <select name="supplier_id" value={filters.supplier_id || ''} onChange={handleFilterChange}>
              <option value="">All Suppliers</option>
              {filterOptions.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>

          <div className="filter-group">
            <label>Status</label>
            <select name="status" value={filters.status || ''} onChange={handleFilterChange}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="reports-actions">
          <button className="btn-generate" onClick={generateReport} disabled={loading}>
            {loading ? 'Generating...' : 'Generate Report'}
          </button>
          {generated && (
            <>
              <button className="btn-export pdf" onClick={() => handleExport('pdf')}>
                Export PDF
              </button>
              <button className="btn-export excel" onClick={() => handleExport('excel')}>
                Export Excel
              </button>
            </>
          )}
        </div>
      </div>

      {error && <div className="report-error">{error}</div>}

      {loading && (
        <div className="report-loading">
          <div className="spinner" />
          <p>Generating report...</p>
        </div>
      )}

      {generated && reportData && (
        <div className="report-results">
          <div className="report-results-header">
            <h2>
              {reportType === 'quarterly'
                ? `Q${filters.quarter} ${filters.year} Report`
                : `Annual ${filters.year} Report`}
            </h2>
          </div>
          {reportType === 'quarterly' ? renderQuarterly() : renderAnnual()}
        </div>
      )}
    </div>
  );
}