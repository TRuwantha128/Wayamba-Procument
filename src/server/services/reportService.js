import reportRepository from '../repositories/reportRepository.js';
import ExcelJS from 'exceljs';

const reportService = {
  getQuarterlyReport: async (filters) => {
    const data = await reportRepository.getQuarterlyStats(filters);
    return data;
  },

  getAnnualReport: async (filters) => {
    const data = await reportRepository.getAnnualStats(filters);
    return data;
  },

  getFilterOptions: async () => {
    return await reportRepository.getFilterOptions();
  },

  generateQuarterlyExcel: async (filters, data) => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Procurement System';
    workbook.created = new Date();

    const headerStyle = {
      font: { bold: true, color: { argb: 'FFFFFFFF' } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B4F72' } },
      alignment: { horizontal: 'center' },
      border: { bottom: { style: 'thin' } }
    };

    const subHeaderStyle = {
      font: { bold: true },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6EAF8' } }
    };

    const quarterLabel = `Q${filters.quarter} ${filters.year}`;

    const summarySheet = workbook.addWorksheet('Summary');
    summarySheet.mergeCells('A1:C1');
    summarySheet.getCell('A1').value = `Quarterly Procurement Report - ${quarterLabel}`;
    summarySheet.getCell('A1').style = { ...headerStyle, font: { bold: true, size: 14, color: { argb: 'FFFFFFFF' } } };
    summarySheet.getRow(1).height = 30;

    summarySheet.addRow([]);
    const sRow = summarySheet.addRow(['Metric', 'Value']);
    sRow.eachCell(c => { c.style = subHeaderStyle; });

    const s = data.summary;
    summarySheet.addRow(['Total Requests', Number(s.total_requests)]);
    summarySheet.addRow(['Approved Jobs', Number(s.approved_jobs)]);
    summarySheet.addRow(['Completed Jobs', Number(s.completed_jobs)]);
    summarySheet.addRow(['Pending Jobs', Number(s.pending_jobs)]);
    summarySheet.addRow(['Total Procurement Value (LKR)', Number(s.total_procurement_value)]);

    summarySheet.getColumn(1).width = 35;
    summarySheet.getColumn(2).width = 25;

    const methodSheet = workbook.addWorksheet('By Method');
    methodSheet.mergeCells('A1:C1');
    methodSheet.getCell('A1').value = `Procurement by Method - ${quarterLabel}`;
    methodSheet.getCell('A1').style = headerStyle;
    methodSheet.getRow(1).height = 25;
    methodSheet.addRow([]);
    const mHeader = methodSheet.addRow(['Method', 'Job Count', 'Total Value (LKR)']);
    mHeader.eachCell(c => { c.style = subHeaderStyle; });

    data.by_method.forEach(row => {
      methodSheet.addRow([row.procurement_method, Number(row.job_count), Number(row.total_value)]);
    });
    methodSheet.getColumn(1).width = 20;
    methodSheet.getColumn(2).width = 15;
    methodSheet.getColumn(3).width = 25;

    const supplierSheet = workbook.addWorksheet('By Supplier');
    supplierSheet.mergeCells('A1:D1');
    supplierSheet.getCell('A1').value = `Procurement by Supplier - ${quarterLabel}`;
    supplierSheet.getCell('A1').style = headerStyle;
    supplierSheet.getRow(1).height = 25;
    supplierSheet.addRow([]);
    const sHeader = supplierSheet.addRow(['Supplier', 'PO Count', 'Total Value (LKR)']);
    sHeader.eachCell(c => { c.style = subHeaderStyle; });

    data.by_supplier.forEach(row => {
      supplierSheet.addRow([row.supplier_name, Number(row.po_count), Number(row.total_value)]);
    });
    supplierSheet.getColumn(1).width = 30;
    supplierSheet.getColumn(2).width = 12;
    supplierSheet.getColumn(3).width = 25;

    const deptSheet = workbook.addWorksheet('By Department');
    deptSheet.mergeCells('A1:D1');
    deptSheet.getCell('A1').value = `Procurement by Department - ${quarterLabel}`;
    deptSheet.getCell('A1').style = headerStyle;
    deptSheet.getRow(1).height = 25;
    deptSheet.addRow([]);
    const dHeader = deptSheet.addRow(['Department', 'Requests', 'Jobs', 'Total Value (LKR)']);
    dHeader.eachCell(c => { c.style = subHeaderStyle; });

    data.by_department.forEach(row => {
      deptSheet.addRow([row.department, Number(row.request_count), Number(row.job_count), Number(row.total_value)]);
    });
    deptSheet.getColumn(1).width = 35;
    deptSheet.getColumn(2).width = 12;
    deptSheet.getColumn(3).width = 10;
    deptSheet.getColumn(4).width = 25;

    return workbook;
  },

  generateAnnualExcel: async (filters, data) => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Procurement System';
    workbook.created = new Date();

    const headerStyle = {
      font: { bold: true, color: { argb: 'FFFFFFFF' } },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B4F72' } },
      alignment: { horizontal: 'center' }
    };

    const subHeaderStyle = {
      font: { bold: true },
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD6EAF8' } }
    };

    const yearLabel = `Annual ${filters.year}`;

    const summarySheet = workbook.addWorksheet('Annual Summary');
    summarySheet.mergeCells('A1:C1');
    summarySheet.getCell('A1').value = `Annual Procurement Report - ${filters.year}`;
    summarySheet.getCell('A1').style = { ...headerStyle, font: { bold: true, size: 14, color: { argb: 'FFFFFFFF' } } };
    summarySheet.getRow(1).height = 30;
    summarySheet.addRow([]);
    const sRow = summarySheet.addRow(['Metric', 'Value']);
    sRow.eachCell(c => { c.style = subHeaderStyle; });

    const s = data.summary;
    const d = data.delivery_summary;
    const v = data.voucher_summary;
    summarySheet.addRow(['Total Annual Procurement Value (LKR)', Number(s.total_annual_value)]);
    summarySheet.addRow(['Total Jobs', Number(s.total_jobs)]);
    summarySheet.addRow(['Total Requests', Number(s.total_requests)]);
    summarySheet.addRow(['Total Deliveries', Number(d.total_deliveries)]);
    summarySheet.addRow(['Confirmed Deliveries', Number(d.confirmed_deliveries)]);
    summarySheet.addRow(['Delivered Value (LKR)', Number(d.delivered_value)]);
    summarySheet.addRow(['Total Payment Vouchers', Number(v.total_vouchers)]);
    summarySheet.addRow(['Total Payable Amount (LKR)', Number(v.total_payable)]);
    summarySheet.getColumn(1).width = 40;
    summarySheet.getColumn(2).width = 25;

    const addSheet = (name, title, headers, rows, colWidths) => {
      const sheet = workbook.addWorksheet(name);
      sheet.mergeCells(`A1:${String.fromCharCode(64 + headers.length)}1`);
      sheet.getCell('A1').value = `${title} - ${yearLabel}`;
      sheet.getCell('A1').style = headerStyle;
      sheet.getRow(1).height = 25;
      sheet.addRow([]);
      const hRow = sheet.addRow(headers);
      hRow.eachCell(c => { c.style = subHeaderStyle; });
      rows.forEach(r => sheet.addRow(r));
      colWidths.forEach((w, i) => { sheet.getColumn(i + 1).width = w; });
    };

    addSheet('By Funding', 'By Funding Source', ['Funding Source', 'Jobs', 'Total Value (LKR)'],
      data.by_funding_source.map(r => [r.funding_source, Number(r.job_count), Number(r.total_value)]),
      [30, 12, 25]);

    addSheet('By Department', 'By Department', ['Department', 'Requests', 'Jobs', 'Total Value (LKR)'],
      data.by_department.map(r => [r.department, Number(r.request_count), Number(r.job_count), Number(r.total_value)]),
      [35, 12, 10, 25]);

    addSheet('By Method', 'By Procurement Method', ['Method', 'Jobs', 'Total Value (LKR)'],
      data.by_method.map(r => [r.procurement_method, Number(r.job_count), Number(r.total_value)]),
      [20, 12, 25]);

    addSheet('By Supplier', 'Supplier Annual Totals', ['Supplier', 'PO Count', 'Total Value (LKR)'],
      data.by_supplier.map(r => [r.supplier_name, Number(r.po_count), Number(r.total_value)]),
      [30, 12, 25]);

    return workbook;
  }
};

export default reportService;