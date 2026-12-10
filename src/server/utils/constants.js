export const USER_ROLES = {
  REQUESTING_OFFICER:        "REQUESTING_OFFICER",
  DIRECTOR_ICT_KULIYAPITIYA: "DIRECTOR_ICT_KULIYAPITIYA",
  DIRECTOR_ICT_MAKANDURA:    "DIRECTOR_ICT_MAKANDURA",
  MAINTENANCE_ENGINEER:      "MAINTENANCE_ENGINEER",
  SPECIFICATION_CHECKER:     "SPECIFICATION_CHECKER",
  DEAN:                      "DEAN",
  REGISTRAR:                 "REGISTRAR",
  BURSAR:                    "BURSAR",
  VICE_CHANCELLOR:           "VICE_CHANCELLOR",
  SUPPLY_BRANCH:             "SUPPLY_BRANCH",
  SUBJECT_CLERK:             "SUBJECT_CLERK",
};

export const REQUEST_STATUS = {
  SUBMITTED:                   "SUBMITTED",
  SPEC_REVIEW_PENDING:         "SPEC_REVIEW_PENDING",
  SPEC_RETURNED_TO_REQUESTER:  "SPEC_RETURNED_TO_REQUESTER",
  SPEC_REWORK_REQUESTED:       "SPEC_REWORK_REQUESTED",
  SPEC_CONFIRMED_BY_REQUESTER: "SPEC_CONFIRMED_BY_REQUESTER",
  APPROVAL_PENDING:            "APPROVAL_PENDING",
  APPROVED:                    "APPROVED",
  REJECTED:                    "REJECTED",
  CLARIFICATION_REQUESTED:     "CLARIFICATION_REQUESTED",
  PROCUREMENT_STARTED:         "PROCUREMENT_STARTED",
  URGENT_SUBMITTED:            "URGENT_SUBMITTED",
  URGENT_PO_GENERATED:         "URGENT_PO_GENERATED",
  COMPLETED:                   "COMPLETED",
};

export const FUNDING_SOURCES   = ["MPP", "SELF_FUND", "SPECIAL_FUND"];
export const ITEM_TYPES        = ["IT", "NON_IT"];
export const PROCUREMENT_METHODS = [
  "SQ", "HQ", "ICB", "LIB", "LNB", "NCB", "NATIONAL_SHOPPING",
];

export const APPROVER_ROLES = [
  USER_ROLES.DEAN,
  USER_ROLES.REGISTRAR,
  USER_ROLES.BURSAR,
  USER_ROLES.VICE_CHANCELLOR,
];

export const FACULTIES = {
  FAPM: {
    code: "FAPM",
    name: "Faculty of Agriculture & Plantation Management",
    premises: "MAKANDURA",
    ictDirectorRole: "DIRECTOR_ICT_MAKANDURA",
  },
  FAS: {
    code: "FAS",
    name: "Faculty of Applied Sciences",
    premises: "KULIYAPITIYA",
    ictDirectorRole: "DIRECTOR_ICT_KULIYAPITIYA",
  },
  BSF: {
    code: "BSF",
    name: "Faculty of Business Studies & Finance",
    premises: "KULIYAPITIYA",
    ictDirectorRole: "DIRECTOR_ICT_KULIYAPITIYA",
  },
  FAL: {
    code: "FAL",
    name: "Faculty of Livestock, Fisheries & Nutrition",
    premises: "MAKANDURA",
    ictDirectorRole: "DIRECTOR_ICT_MAKANDURA",
  },
  FOT: {
    code: "FOT",
    name: "Faculty of Technology",
    premises: "KULIYAPITIYA",
    ictDirectorRole: "DIRECTOR_ICT_KULIYAPITIYA",
  },
  FOM: {
    code: "FOM",
    name: "Faculty of Medicine",
    premises: "KULIYAPITIYA",
    ictDirectorRole: "DIRECTOR_ICT_KULIYAPITIYA",
  },
};

export const DEPARTMENTS_BY_FACULTY = {
  FAPM: ["AGRI", "PLANT", "SOIL", "ADMIN"],
  FAS:  ["CMIS", "PHYSICS", "CHEM", "MATHS", "STATS", "ADMIN"],
  BSF:  ["ACCT", "FIN", "MGMT", "MKTG", "ADMIN"],
  FAL:  ["LIVE", "FISH", "NUTR", "ADMIN"],
  FOT:  ["CIVIL", "ELEC", "MECH", "ICT", "ADMIN"],
  FOM:  ["MBBS", "NURSING", "PHARM", "ADMIN"],
};

export const PREMISES = {
  KULIYAPITIYA: ["FAS", "BSF", "FOT", "FOM"],
  MAKANDURA:    ["FAPM", "FAL"],
};
export const PROCUREMENT_STAGES = [
  { key: "SUPPLIER_CONTACT", label: "Requester Contacts Supplier", waiting: "Requester contacts the supplier and obtains a quotation", owner: "REQUESTER" },
  { key: "SUPPLY_BRANCH",  label: "Supply Branch",           waiting: "Supply Branch creates a procurement job" },
  { key: "CLERK",          label: "Subject Clerk Assigned",  waiting: "A subject clerk is assigned to the job" },
  { key: "QUOTATION",      label: "Quotations",              waiting: "Quotations are called from suppliers" },
  { key: "PRICE_SCHEDULE", label: "Price Schedule",          waiting: "Quotations are compared and a supplier is selected" },
  { key: "TEC",            label: "TEC Evaluation",          waiting: "Technical Evaluation Committee reviews the schedule" },
  { key: "COMMITTEE",      label: "Procurement Committee",   waiting: "Procurement committee gives the award decision" },
  { key: "PO",             label: "Purchase Order",          waiting: "Purchase order is issued to the supplier" },
  { key: "DELIVERY",       label: "Delivery",                waiting: "Goods are delivered and accepted" },
  { key: "RECEIPT",        label: "Requester Confirms Receipt", waiting: "Requester confirms the goods were received", owner: "REQUESTER" },
  { key: "COMPLETED",      label: "Completed",               waiting: "Request is closed" },
];

export const PROCUREMENT_TRACK_PLANS = {
  STANDARD: {
    label: "Standard procurement",
    stages: ["SUPPLY_BRANCH", "CLERK", "QUOTATION", "PRICE_SCHEDULE", "TEC", "COMMITTEE", "PO", "DELIVERY", "COMPLETED"],
  },
  URGENT_SQ: {
    label: "Urgent · single quotation",
    stages: ["SUPPLIER_CONTACT", "DELIVERY", "RECEIPT", "SUPPLY_BRANCH", "PO", "COMPLETED"],
    overrides: {
      DELIVERY:      { label: "Supplier Delivery", waiting: "Requester records the delivery from the supplier", owner: "REQUESTER" },
      SUPPLY_BRANCH: { label: "Sent to Supply Branch", waiting: "Requester sends the quotation and delivery documents to Supply Branch", owner: "REQUESTER" },
      CLERK:         { label: "Assigned to Clerk", waiting: "Supply Branch assigns a clerk to generate the purchase order" },
      PO:            { label: "Purchase Order Generated", waiting: "Supply Branch or the assigned clerk generates the purchase order" },
      COMPLETED:     { label: "Completed", waiting: "Supply Branch or the assigned clerk closes the request" },
    },
  },
};
