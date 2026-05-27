const getYYMMDD = (date) => {
  const d = date instanceof Date ? date : new Date();
  const year = String(d.getFullYear()).slice(-2);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

export const buildJobNumber = ({ method, year, serial, date }) => {
  const ymd = date ? getYYMMDD(date) : getYYMMDD(new Date());
  return `${method}-${ymd}-${String(serial).padStart(3, "0")}`;
};

export const buildRequestNumber = ({ year, facultyCode, departmentCode, serial, date }) => {
  const d = date instanceof Date ? date : new Date();
  const fullYear = d.getFullYear();
  return `${fullYear}-${facultyCode}-${departmentCode}-${String(serial).padStart(3, "0")}`;
};

export const buildICTDirectorRequestNumber = ({ year, premises, serial, date }) => {
  const d = date instanceof Date ? date : new Date();
  const fullYear = d.getFullYear();
  const prefix = premises === "KULIYAPITIYA" ? "KID" : "MID";
  return `${fullYear}-${prefix}-${String(serial).padStart(3, "0")}`;
};

export const buildRegistrarRequestNumber = ({ serial, date }) => {
  const d = date instanceof Date ? date : new Date();
  const fullYear = d.getFullYear();
  return `${fullYear}-REGISTRAR-${String(serial).padStart(3, "0")}`;
};

export const buildVCRequestNumber = ({ serial, date }) => {
  const d = date instanceof Date ? date : new Date();
  const fullYear = d.getFullYear();
  return `${fullYear}-VC-${String(serial).padStart(3, "0")}`;
};