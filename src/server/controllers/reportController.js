import reportService from '../services/reportService.js';
import PDFDocument from 'pdfkit';

const formatCurrency = (val) => {
  return `LKR ${Number(val || 0).toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;
};

const reportController = {
  getFilterOptions: async (req, res) => {
    const options = await reportService.getFilterOptions();
    res.json({ success: true, data: options });
  },

  getQuarterlyReport: async (req, res) => {
    const { year, quarter, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year || !quarter) {
      return res.status(400).json({ success: false, message: 'Year and quarter are required' });
    }

    const filters = { year: parseInt(year), quarter: parseInt(quarter), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getQuarterlyReport(filters);
    res.json({ success: true, data });
  },

  getAnnualReport: async (req, res) => {
    const { year, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year) {
      return res.status(400).json({ success: false, message: 'Year is required' });
    }

    const filters = { year: parseInt(year), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getAnnualReport(filters);
    res.json({ success: true, data });
  },

  exportQuarterlyPDF: async (req, res) => {
    const { year, quarter, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year || !quarter) {
      return res.status(400).json({ success: false, message: 'Year and quarter are required' });
    }

    const filters = { year: parseInt(year), quarter: parseInt(quarter), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getQuarterlyReport(filters);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const filename = `Quarterly_Report_Q${quarter}_${year}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    const PRIMARY = '#1B4F72';
    const LIGHT = '#D6EAF8';
    const pageWidth = doc.page.width - 100;

    doc.rect(50, 40, pageWidth, 60).fill(PRIMARY);
    doc.fillColor('white').fontSize(18).font('Helvetica-Bold')
      .text('WAYAMBA UNIVERSITY', 60, 52, { width: pageWidth - 20, align: 'center' });
    doc.fontSize(11).font('Helvetica')
      .text('Procurement Management System', 60, 74, { width: pageWidth - 20, align: 'center' });
    doc.moveDown(3);

    doc.fillColor(PRIMARY).fontSize(14).font('Helvetica-Bold')
      .text(`Quarterly Procurement Report - Q${quarter} ${year}`, { align: 'center' });
    doc.fillColor('#555').fontSize(10).font('Helvetica')
      .text(`Generated on: ${new Date().toLocaleDateString('en-GB')}`, { align: 'center' });

    if (department || procurement_method || funding_source) {
      doc.moveDown(0.5);
      const fParts = [];
      if (department) fParts.push(`Department: ${department}`);
      if (procurement_method) fParts.push(`Method: ${procurement_method}`);
      if (funding_source) fParts.push(`Funding: ${funding_source}`);
      doc.fillColor('#777').fontSize(9).text(`Filters: ${fParts.join(' | ')}`, { align: 'center' });
    }

    doc.moveDown(1.5);

    const drawSectionTitle = (title) => {
      doc.fillColor(PRIMARY).fontSize(12).font('Helvetica-Bold').text(title);
      doc.moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).strokeColor(PRIMARY).lineWidth(1.5).stroke();
      doc.moveDown(0.5);
    };

    const drawTable = (headers, rows, colWidths) => {
      const rowH = 20;
      const tableX = 50;
      let y = doc.y;

      doc.rect(tableX, y, pageWidth, rowH).fill(PRIMARY);
      let x = tableX;
      headers.forEach((h, i) => {
        doc.fillColor('white').fontSize(9).font('Helvetica-Bold').text(h, x + 4, y + 6, { width: colWidths[i] - 8 });
        x += colWidths[i];
      });
      y += rowH;

      rows.forEach((row, ri) => {
        const fill = ri % 2 === 0 ? '#FDFEFE' : LIGHT;
        doc.rect(tableX, y, pageWidth, rowH).fill(fill);
        x = tableX;
        row.forEach((cell, ci) => {
          doc.fillColor('#333').fontSize(9).font('Helvetica').text(String(cell ?? '-'), x + 4, y + 6, { width: colWidths[ci] - 8 });
          x += colWidths[ci];
        });
        y += rowH;
      });

      doc.rect(tableX, doc.y - (rows.length + 1) * rowH, pageWidth, (rows.length + 1) * rowH)
        .strokeColor('#AED6F1').lineWidth(0.5).stroke();

      doc.y = y + 10;
    };

    const s = data.summary;
    drawSectionTitle('Summary');
    drawTable(
      ['Metric', 'Value'],
      [
        ['Total Requests', Number(s.total_requests)],
        ['Approved Jobs', Number(s.approved_jobs)],
        ['Completed Jobs', Number(s.completed_jobs)],
        ['Pending Jobs', Number(s.pending_jobs)],
        ['Total Procurement Value', formatCurrency(s.total_procurement_value)]
      ],
      [pageWidth * 0.6, pageWidth * 0.4]
    );

    doc.moveDown(1);
    drawSectionTitle('Procurement by Method');
    if (data.by_method.length > 0) {
      drawTable(
        ['Method', 'Job Count', 'Total Value (LKR)'],
        data.by_method.map(r => [r.procurement_method, Number(r.job_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.4, pageWidth * 0.2, pageWidth * 0.4]
      );
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 });
      doc.moveDown(0.5);
    }

    doc.moveDown(1);
    drawSectionTitle('Procurement by Supplier');
    if (data.by_supplier.length > 0) {
      drawTable(
        ['Supplier', 'PO Count', 'Total Value (LKR)'],
        data.by_supplier.map(r => [r.supplier_name, Number(r.po_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.5, pageWidth * 0.15, pageWidth * 0.35]
      );
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 });
      doc.moveDown(0.5);
    }

    doc.moveDown(1);
    drawSectionTitle('Procurement by Department');
    if (data.by_department.length > 0) {
      drawTable(
        ['Department', 'Requests', 'Jobs', 'Total Value (LKR)'],
        data.by_department.map(r => [r.department, Number(r.request_count), Number(r.job_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.4, pageWidth * 0.15, pageWidth * 0.1, pageWidth * 0.35]
      );
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 });
    }

    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      doc.fillColor('#999').fontSize(8).font('Helvetica')
        .text(`Page ${i + 1} of ${pageCount}`, 50, doc.page.height - 40, { align: 'center', width: pageWidth });
    }

    doc.end();
  },

  exportAnnualPDF: async (req, res) => {
    const { year, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year) {
      return res.status(400).json({ success: false, message: 'Year is required' });
    }

    const filters = { year: parseInt(year), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getAnnualReport(filters);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const filename = `Annual_Report_${year}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    const PRIMARY = '#1B4F72';
    const LIGHT = '#D6EAF8';
    const pageWidth = doc.page.width - 100;

    doc.rect(50, 40, pageWidth, 60).fill(PRIMARY);
    doc.fillColor('white').fontSize(18).font('Helvetica-Bold')
      .text('WAYAMBA UNIVERSITY', 60, 52, { width: pageWidth - 20, align: 'center' });
    doc.fontSize(11).font('Helvetica')
      .text('Procurement Management System', 60, 74, { width: pageWidth - 20, align: 'center' });
    doc.moveDown(3);

    doc.fillColor(PRIMARY).fontSize(14).font('Helvetica-Bold')
      .text(`Annual Procurement Report - ${year}`, { align: 'center' });
    doc.fillColor('#555').fontSize(10).font('Helvetica')
      .text(`Generated on: ${new Date().toLocaleDateString('en-GB')}`, { align: 'center' });
    doc.moveDown(1.5);

    const drawSectionTitle = (title) => {
      if (doc.y > doc.page.height - 150) doc.addPage();
      doc.fillColor(PRIMARY).fontSize(12).font('Helvetica-Bold').text(title);
      doc.moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).strokeColor(PRIMARY).lineWidth(1.5).stroke();
      doc.moveDown(0.5);
    };

    const drawTable = (headers, rows, colWidths) => {
      if (doc.y > doc.page.height - 80) doc.addPage();
      const rowH = 20;
      const tableX = 50;
      let y = doc.y;

      doc.rect(tableX, y, pageWidth, rowH).fill(PRIMARY);
      let x = tableX;
      headers.forEach((h, i) => {
        doc.fillColor('white').fontSize(9).font('Helvetica-Bold').text(h, x + 4, y + 6, { width: colWidths[i] - 8 });
        x += colWidths[i];
      });
      y += rowH;

      rows.forEach((row, ri) => {
        if (y > doc.page.height - 60) { doc.addPage(); y = 50; }
        const fill = ri % 2 === 0 ? '#FDFEFE' : LIGHT;
        doc.rect(tableX, y, pageWidth, rowH).fill(fill);
        x = tableX;
        row.forEach((cell, ci) => {
          doc.fillColor('#333').fontSize(9).font('Helvetica').text(String(cell ?? '-'), x + 4, y + 6, { width: colWidths[ci] - 8 });
          x += colWidths[ci];
        });
        y += rowH;
      });

      doc.y = y + 10;
    };

    const s = data.summary;
    const d = data.delivery_summary;
    const v = data.voucher_summary;

    drawSectionTitle('Annual Summary');
    drawTable(
      ['Metric', 'Value'],
      [
        ['Total Annual Procurement Value', formatCurrency(s.total_annual_value)],
        ['Total Jobs', Number(s.total_jobs)],
        ['Total Requests', Number(s.total_requests)],
        ['Total Deliveries', Number(d.total_deliveries)],
        ['Confirmed Deliveries', Number(d.confirmed_deliveries)],
        ['Delivered Value', formatCurrency(d.delivered_value)],
        ['Total Payment Vouchers', Number(v.total_vouchers)],
        ['Total Payable Amount', formatCurrency(v.total_payable)]
      ],
      [pageWidth * 0.55, pageWidth * 0.45]
    );

    doc.moveDown(1);
    drawSectionTitle('By Funding Source');
    if (data.by_funding_source.length > 0) {
      drawTable(['Funding Source', 'Jobs', 'Total Value (LKR)'],
        data.by_funding_source.map(r => [r.funding_source, Number(r.job_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.4, pageWidth * 0.2, pageWidth * 0.4]);
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 }); doc.moveDown(0.5);
    }

    doc.moveDown(1);
    drawSectionTitle('By Department');
    if (data.by_department.length > 0) {
      drawTable(['Department', 'Requests', 'Jobs', 'Total Value (LKR)'],
        data.by_department.map(r => [r.department, Number(r.request_count), Number(r.job_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.4, pageWidth * 0.15, pageWidth * 0.1, pageWidth * 0.35]);
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 }); doc.moveDown(0.5);
    }

    doc.moveDown(1);
    drawSectionTitle('By Procurement Method');
    if (data.by_method.length > 0) {
      drawTable(['Method', 'Jobs', 'Total Value (LKR)'],
        data.by_method.map(r => [r.procurement_method, Number(r.job_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.4, pageWidth * 0.2, pageWidth * 0.4]);
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 }); doc.moveDown(0.5);
    }

    doc.moveDown(1);
    drawSectionTitle('Supplier Annual Totals');
    if (data.by_supplier.length > 0) {
      drawTable(['Supplier', 'PO Count', 'Total Value (LKR)'],
        data.by_supplier.map(r => [r.supplier_name, Number(r.po_count), formatCurrency(r.total_value)]),
        [pageWidth * 0.5, pageWidth * 0.15, pageWidth * 0.35]);
    } else {
      doc.fillColor('#888').fontSize(9).text('No data available', { indent: 10 });
    }

    const pageCount = doc.bufferedPageRange().count;
    for (let i = 0; i < pageCount; i++) {
      doc.switchToPage(i);
      doc.fillColor('#999').fontSize(8).font('Helvetica')
        .text(`Page ${i + 1} of ${pageCount}`, 50, doc.page.height - 40, { align: 'center', width: pageWidth });
    }

    doc.end();
  },

  exportQuarterlyExcel: async (req, res) => {
    const { year, quarter, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year || !quarter) {
      return res.status(400).json({ success: false, message: 'Year and quarter are required' });
    }

    const filters = { year: parseInt(year), quarter: parseInt(quarter), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getQuarterlyReport(filters);
    const workbook = await reportService.generateQuarterlyExcel(filters, data);

    const filename = `Quarterly_Report_Q${quarter}_${year}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  },

  exportAnnualExcel: async (req, res) => {
    const { year, department, procurement_method, funding_source, supplier_id, status } = req.query;

    if (!year) {
      return res.status(400).json({ success: false, message: 'Year is required' });
    }

    const filters = { year: parseInt(year), department, procurement_method, funding_source, supplier_id, status };
    const data = await reportService.getAnnualReport(filters);
    const workbook = await reportService.generateAnnualExcel(filters, data);

    const filename = `Annual_Report_${year}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await workbook.xlsx.write(res);
    res.end();
  }
};

export default reportController;