const getYYMMDD = (date) => {
  const d = date instanceof Date ? date : new Date();
  const year = String(d.getFullYear()).slice(-2);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

// New format: {Year}/WU/{ProcurementMethod}/{Serial}
// e.g. 2026/WU/SQ/013
// `serial` keeps incrementing per (procurement_method, year) as already
// handled in jobRepository.js — this function only changes the display format.
export const buildJobNumber = ({ method, year, serial }) => {
  const y = year || new Date().getFullYear();
  return `${y}/WU/${method}/${String(serial).padStart(3, "0")}`;
};

export const buildRequestNumber = ({ facultyCode, departmentCode, serial, date }) => {
  const ymd = getYYMMDD(date);
  const prefix = departmentCode ? `${facultyCode}-${departmentCode}` : facultyCode;
  return `${prefix}-${ymd}-${String(serial).padStart(3, "0")}`;
};