import { DEFAULT_MODEL } from "./types";

/** Agents need the AI Gateway: an API key, or the OIDC token Vercel provides to deployments. */
export function agentsConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL_OIDC_TOKEN?.trim() || env.VERCEL === "1");
}

/** A plain Gateway model id, overridable per environment. */
export const modelId = (env: NodeJS.ProcessEnv = process.env) => env.AGENT_MODEL?.trim() || DEFAULT_MODEL;
