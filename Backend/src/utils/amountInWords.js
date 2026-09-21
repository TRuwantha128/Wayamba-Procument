const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = [
  { value: 1e9, name: "Billion" },
  { value: 1e6, name: "Million" },
  { value: 1e3, name: "Thousand" },
];

const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);

const belowThousand = (n) => {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h && rest) return `${ONES[h]} Hundred & ${belowHundred(rest)}`;
  if (h) return `${ONES[h]} Hundred`;
  return belowHundred(rest);
};

const integerWords = (n) => {
  if (n === 0) return "Zero";
  const parts = [];
  let remaining = n;
  for (const s of SCALES) {
    if (remaining >= s.value) {
      parts.push(`${integerWords(Math.floor(remaining / s.value))} ${s.name}`);
      remaining %= s.value;
    }
  }
  if (remaining > 0) {
    const tail = belowThousand(remaining);
    parts.push(parts.length && remaining < 100 ? `& ${tail}` : tail);
  }
  return parts.join(", ").replace(", &", " &");
};

export const amountInWords = (amount) => {
  const cents = Math.round(Number(amount || 0) * 100);
  const rupees = Math.floor(cents / 100);
  const cts = cents % 100;
  const words = integerWords(rupees);
  return cts ? `${words} & Cents ${belowHundred(cts)} only.` : `${words} only.`;
};
