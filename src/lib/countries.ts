/** Canonical country names, so "nigeria", "NG" and "Nigeria" are the same place everywhere. */
export const COUNTRIES = ["Afghanistan", "Albania", "Algeria", "Andorra", "Angola", "Antigua and Barbuda", "Argentina", "Armenia", "Australia", "Austria", "Azerbaijan", "Bahamas", "Bahrain", "Bangladesh", "Barbados", "Belarus", "Belgium", "Belize", "Benin", "Bhutan", "Bolivia", "Bosnia and Herzegovina", "Botswana", "Brazil", "Brunei", "Bulgaria", "Burkina Faso", "Burundi", "Cabo Verde", "Cambodia", "Cameroon", "Canada", "Central African Republic", "Chad", "Chile", "China", "Colombia", "Comoros", "Congo", "Costa Rica", "Côte d'Ivoire", "Croatia", "Cuba", "Cyprus", "Czechia", "Democratic Republic of the Congo", "Denmark", "Djibouti", "Dominica", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Equatorial Guinea", "Eritrea", "Estonia", "Eswatini", "Ethiopia", "Fiji", "Finland", "France", "Gabon", "Gambia", "Georgia", "Germany", "Ghana", "Greece", "Grenada", "Guatemala", "Guinea", "Guinea-Bissau", "Guyana", "Haiti", "Honduras", "Hungary", "Iceland", "India", "Indonesia", "Iran", "Iraq", "Ireland", "Israel", "Italy", "Jamaica", "Japan", "Jordan", "Kazakhstan", "Kenya", "Kiribati", "Kosovo", "Kuwait", "Kyrgyzstan", "Laos", "Latvia", "Lebanon", "Lesotho", "Liberia", "Libya", "Liechtenstein", "Lithuania", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Maldives", "Mali", "Malta", "Marshall Islands", "Mauritania", "Mauritius", "Mexico", "Micronesia", "Moldova", "Monaco", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nauru", "Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger", "Nigeria", "North Korea", "North Macedonia", "Norway", "Oman", "Pakistan", "Palau", "Palestine", "Panama", "Papua New Guinea", "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar", "Romania", "Russia", "Rwanda", "Saint Kitts and Nevis", "Saint Lucia", "Saint Vincent and the Grenadines", "Samoa", "San Marino", "São Tomé and Príncipe", "Saudi Arabia", "Senegal", "Serbia", "Seychelles", "Sierra Leone", "Singapore", "Slovakia", "Slovenia", "Solomon Islands", "Somalia", "South Africa", "South Korea", "South Sudan", "Spain", "Sri Lanka", "Sudan", "Suriname", "Sweden", "Switzerland", "Syria", "Taiwan", "Tajikistan", "Tanzania", "Thailand", "Timor-Leste", "Togo", "Tonga", "Trinidad and Tobago", "Tunisia", "Türkiye", "Turkmenistan", "Tuvalu", "Uganda", "Ukraine", "United Arab Emirates", "United Kingdom", "United States", "Uruguay", "Uzbekistan", "Vanuatu", "Vatican City", "Venezuela", "Vietnam", "Yemen", "Zambia", "Zimbabwe"] as const;

const ALIASES: Record<string, string> = {
  usa: "United States", us: "United States", "u.s.": "United States", "u.s.a.": "United States", america: "United States",
  "united states of america": "United States",
  uk: "United Kingdom", "u.k.": "United Kingdom", england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom",
  "northern ireland": "United Kingdom", "great britain": "United Kingdom", britain: "United Kingdom",
  uae: "United Arab Emirates", "ivory coast": "Côte d'Ivoire", "cote d'ivoire": "Côte d'Ivoire",
  turkey: "Türkiye", turkiye: "Türkiye", "czech republic": "Czechia", swaziland: "Eswatini", "cape verde": "Cabo Verde",
  drc: "Democratic Republic of the Congo", "dr congo": "Democratic Republic of the Congo", "congo-kinshasa": "Democratic Republic of the Congo",
  "republic of the congo": "Congo", "congo-brazzaville": "Congo", burma: "Myanmar", "east timor": "Timor-Leste",
  holland: "Netherlands", "the netherlands": "Netherlands", "the gambia": "Gambia", "the bahamas": "Bahamas",
  korea: "South Korea", "republic of korea": "South Korea", "viet nam": "Vietnam", "russian federation": "Russia",
  ng: "Nigeria", gh: "Ghana", ke: "Kenya", za: "South Africa", eg: "Egypt", in: "India", de: "Germany", fr: "France",
  br: "Brazil", mx: "Mexico", ca: "Canada", au: "Australia", sg: "Singapore", ae: "United Arab Emirates", es: "Spain",
  it: "Italy", nl: "Netherlands", se: "Sweden", pk: "Pakistan", bd: "Bangladesh", id: "Indonesia", ph: "Philippines",
  vn: "Vietnam", tr: "Türkiye", pl: "Poland", pt: "Portugal", ie: "Ireland", ch: "Switzerland", cn: "China", jp: "Japan",
  rw: "Rwanda", ug: "Uganda", tz: "Tanzania", et: "Ethiopia", sn: "Senegal", ma: "Morocco", tn: "Tunisia", co: "Colombia",
  ar: "Argentina", cl: "Chile", pe: "Peru",
};

const fold = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
const BY_FOLDED = new Map<string, string>(COUNTRIES.map((c) => [fold(c), c]));

/** The canonical name for what someone typed, or their own text when we don't recognise it. */
export function normaliseCountry(input: string | null | undefined): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const key = fold(raw);
  return BY_FOLDED.get(key) ?? ALIASES[key] ?? raw;
}
