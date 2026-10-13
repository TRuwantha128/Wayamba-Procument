export const SPECIALIZATION_GROUPS = [
  {
    key: "ict",
    label: "ICT & Electronics",
    tone: "blue",
    items: [
      "Information Technology",
      "Computer Hardware & Networking",
      "Software & Licensing",
      "Telecommunication",
      "Audio Visual & Multimedia",
      "Electronics",
      "Cyber Security",
    ],
  },
  {
    key: "eng",
    label: "Engineering & Works",
    tone: "amber",
    items: [
      "Electrical Engineering",
      "Civil Engineering",
      "Mechanical Engineering",
      "Building & Construction Works",
      "Air Conditioning & Refrigeration",
      "Water Supply & Sanitation",
      "Solar & Renewable Energy",
      "Automobile & Vehicles",
    ],
  },
  {
    key: "sci",
    label: "Science & Laboratory",
    tone: "teal",
    items: [
      "Laboratory Equipment",
      "Scientific Instruments",
      "Chemicals & Reagents",
      "Biological Sciences",
      "Agricultural Equipment",
      "Food Science & Technology",
      "Environmental Science",
    ],
  },
  {
    key: "med",
    label: "Health & Medical",
    tone: "red",
    items: ["Medical Equipment", "Pharmaceuticals", "Health & Safety", "Dental Equipment"],
  },
  {
    key: "office",
    label: "Office & Facilities",
    tone: "violet",
    items: [
      "Office Equipment",
      "Furniture & Fittings",
      "Stationery & Printing",
      "Library & Books",
      "Sports Equipment",
      "Cleaning & Janitorial Services",
      "Security Services",
      "Catering Services",
      "Transport Services",
    ],
  },
  {
    key: "admin",
    label: "Finance & Administration",
    tone: "green",
    items: [
      "General Procurement",
      "Finance & Accounts",
      "Legal & Contracts",
      "Consultancy Services",
      "Training & Education Services",
    ],
  },
];

export const ALL_SPECIALIZATIONS = SPECIALIZATION_GROUPS.flatMap((g) => g.items);

export const OTHER_GROUP = { key: "other", label: "Other", tone: "slate" };

export const buildSpecializationGroups = (list, groupDefs = SPECIALIZATION_GROUPS) => {
  const known = new Set(groupDefs.map((g) => g.key));
  const groups = [...groupDefs, OTHER_GROUP].map((g) => ({
    ...g,
    items: list
      .filter((s) => (known.has(s.group_key) ? s.group_key : "other") === g.key)
      .map((s) => s.name)
      .sort((a, b) => a.localeCompare(b)),
  }));
  return groups.filter((g) => g.items.length > 0);
};

export const specializationGroup = (value, groups = SPECIALIZATION_GROUPS) =>
  groups.find((g) => g.key !== "other" && g.items.includes(value)) || null;
