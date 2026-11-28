export type Option<T extends string = string> = { value: T; label: string };

export const ROLES: Option[] = [
  { value: "founder", label: "Founder" },
  { value: "professional", label: "Startup professional" },
  { value: "mentor", label: "Mentor" },
  { value: "investor", label: "Investor" },
  { value: "partner", label: "Ecosystem partner" },
];

export const STAGES: Option[] = [
  { value: "idea", label: "Idea" },
  { value: "validating", label: "Validating" },
  { value: "building", label: "Building" },
  { value: "launched", label: "Launched" },
  { value: "growing", label: "Growing" },
];

export const SKILLS = [
  "Software engineering",
  "Machine learning / AI",
  "Product management",
  "UI/UX design",
  "Growth marketing",
  "Sales",
  "Business strategy",
  "Operations",
  "Finance",
  "Legal",
  "Data analysis",
  "Community building",
];

/** Things a founder may need: the "building materials" of a build (master doc, section 22). */
export const NEEDS: Option[] = [
  { value: "cofounder", label: "Co-founder" },
  { value: "technical_talent", label: "Technical talent" },
  { value: "design_talent", label: "Design talent" },
  { value: "growth_talent", label: "Marketing & growth" },
  { value: "tools", label: "Tools" },
  { value: "mentor", label: "Mentor" },
  { value: "funding", label: "Funding" },
  { value: "customers", label: "Customers" },
  { value: "partnerships", label: "Partnerships" },
];

export const OFFERS: Option[] = [
  { value: "skills", label: "My skills on a project" },
  { value: "mentoring", label: "Mentoring and guidance" },
  { value: "capital", label: "Capital or grants" },
  { value: "intros", label: "Introductions" },
  { value: "tools", label: "Tools or services" },
  { value: "programmes", label: "Programmes or events" },
];

export const AVAILABILITY: Option[] = [
  { value: "full_time", label: "Full time" },
  { value: "part_time", label: "Part time" },
  { value: "weekends", label: "Evenings and weekends" },
  { value: "advisory", label: "Advisory only" },
  { value: "exploring", label: "Just exploring" },
];

export const SECTORS = [
  "Fintech",
  "Health",
  "Education",
  "Agriculture",
  "Climate & energy",
  "Commerce & logistics",
  "Media & creative",
  "Developer tools",
  "AI",
  "Other",
];

export const labelFor = (options: Option[], value?: string | null) =>
  options.find((o) => o.value === value)?.label ?? value ?? "";

export const MENTORING_TOPICS = [
  "Product",
  "Fundraising",
  "Go-to-market",
  "Pitching",
  "Engineering",
  "Design",
  "AI",
  "Hiring & team",
  "Finance",
  "Legal & compliance",
  "Operations",
  "Growth marketing",
];

export const MENTORING_STATUS: Option[] = [
  { value: "open", label: "Taking guidance requests" },
  { value: "limited", label: "Limited availability" },
  { value: "closed", label: "Not taking requests right now" },
];

export const INVESTOR_TYPES: Option[] = [
  { value: "angel", label: "Angel investor" },
  { value: "vc", label: "Venture capital" },
  { value: "accelerator", label: "Accelerator or incubator" },
  { value: "grant", label: "Grant maker" },
  { value: "corporate", label: "Corporate venture" },
  { value: "other", label: "Other investor" },
];
