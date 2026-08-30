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