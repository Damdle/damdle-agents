import type { IconName } from "@/components/icons/registry";

/** Damdle icons (design/icons) for each option value in the product's taxonomies. */
const NEED: Record<string, IconName> = {
  cofounder: "need-co-founder", technical_talent: "need-technical-talent", design_talent: "need-design-talent",
  growth_talent: "need-marketing-and-growth", tools: "need-tools", mentor: "need-mentor", funding: "need-funding",
  customers: "need-customers", partnerships: "need-partnerships",
};
const OFFER: Record<string, IconName> = {
  skills: "offer-skills-on-a-project", mentoring: "offer-mentoring-and-guidance", capital: "offer-capital-or-grants",
  intros: "offer-introductions", tools: "offer-tools-or-services", programmes: "offer-programmes-or-events",
};
const OPPORTUNITY: Record<string, IconName> = {
  funding: "opportunity-funding", programme: "opportunity-programme", event: "opportunity-event", job: "opportunity-job",
  partnership: "opportunity-partnership", competition: "opportunity-competition", fellowship: "opportunity-fellowship",
};
const RESOURCE: Record<string, IconName> = { tool: "toolbox-tool", learn: "toolbox-learning", service: "toolbox-service" };
const ROLE: Record<string, IconName> = {
  founder: "role-founder", professional: "role-startup-professional", mentor: "role-mentor", investor: "role-investor",
  partner: "role-ecosystem-partner",
};
const STAGE: Record<string, IconName> = {
  idea: "stage-idea", validating: "stage-validating", building: "stage-building", launched: "stage-launched", growing: "stage-growing",
};
const ORG: Record<string, IconName> = {
  university: "org-university", accelerator: "org-accelerator", incubator: "org-incubator", fund: "org-investment-fund",
  coworking: "org-coworking-space", community: "org-tech-community", agency: "org-agency-service-provider",
  company: "org-company", government: "org-government-development-agency", ngo: "org-non-profit", other: "org-other",
};

export const needIcon = (v: string): IconName => NEED[v] ?? "what-i-need";
export const offerIcon = (v: string): IconName => OFFER[v] ?? "what-i-can-offer";
export const opportunityIcon = (v: string): IconName => OPPORTUNITY[v] ?? "nav-opportunities";
export const resourceIcon = (v: string): IconName => RESOURCE[v] ?? "nav-toolbox";
export const roleIcon = (v: string): IconName => ROLE[v] ?? "account";
export const stageIcon = (v: string): IconName => STAGE[v] ?? "stage-idea";
export const orgIcon = (v: string): IconName => ORG[v] ?? "org-other";

export const NAV_ICONS: Record<string, IconName> = {
  "/my-build": "nav-my-build", "/discover": "nav-discover", "/guidance": "nav-get-guidance", "/yard": "nav-the-yard",
  "/opportunities": "nav-opportunities", "/toolbox": "nav-toolbox", "/my-build/messages": "nav-messages",
  "/my-build/connections": "nav-connections", "/my-build/collection": "nav-my-collection", "/moderation": "nav-moderation", "/agents": "role-startup-professional",
  "/overseer": "nav-moderation", "/directory": "nav-discover", "/hangout": "nav-the-yard",
};
