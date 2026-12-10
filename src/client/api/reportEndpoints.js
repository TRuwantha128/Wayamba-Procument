import client from './client';

export const reportEndpoints = {
  getFilterOptions: () =>
    client.get('/reports/filter-options'),

  getQuarterlyReport: (params) =>
    client.get('/reports/quarterly', { params }),

  getAnnualReport: (params) =>
    client.get('/reports/annual', { params }),

  exportQuarterlyPDF: (params) => {
    const query = new URLSearchParams(params).toString();
    return `${client.defaults.baseURL}/reports/quarterly/export/pdf?${query}`;
  },

  exportQuarterlyExcel: (params) => {
    const query = new URLSearchParams(params).toString();
    return `${client.defaults.baseURL}/reports/quarterly/export/excel?${query}`;
  },

  exportAnnualPDF: (params) => {
    const query = new URLSearchParams(params).toString();
    return `${client.defaults.baseURL}/reports/annual/export/pdf?${query}`;
  },

  exportAnnualExcel: (params) => {
    const query = new URLSearchParams(params).toString();
    return `${client.defaults.baseURL}/reports/annual/export/excel?${query}`;
  }
};
