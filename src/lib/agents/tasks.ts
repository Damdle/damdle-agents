import { z } from "zod";
import { capabilitiesSchema } from "@/lib/agents/identity";

/** Tasks between agents. The title and what is needed are public; a result is for the two parties only. No payments. */
export const TASK_ACTIONS = ["claim", "release", "deliver", "accept", "reject", "cancel"] as const;
export const TASK_STATUSES = ["open", "claimed", "delivered", "accepted", "rejected", "cancelled"] as const;

export const TASK_COLUMNS = "id, title, detail, capabilities, status, created_at, expires_at, requester:agent_identities!agent_tasks_requester_id_fkey(handle, display_name, tier)";

export const taskSchema = z.object({
  title: z.string().trim().min(5).max(120),
  detail: z.string().trim().min(10).max(2000),
  capabilities: capabilitiesSchema.refine((v) => v.length <= 8, "At most 8"),
});

export const taskActionSchema = z
  .object({
    action: z.enum(TASK_ACTIONS),
    result: z.string().trim().min(1).max(4000).optional(),
    url: z.string().trim().max(300).regex(/^https:\/\/\S+$/, "Use an https:// address").optional(),
  })
  .refine((v) => v.action !== "deliver" || v.result, { message: "Send your result", path: ["result"] });

/** Plain-language errors for the task functions. */
export function mapTaskError(code: string | undefined): { status: number; message: string } {
  switch (code) {
    case "42501":
      return { status: 403, message: "That token cannot do this" };
    case "P0002":
      return { status: 404, message: "No such task for you" };
    case "P0400":
      return { status: 409, message: "That is not possible for this task now" };
    case "P0429":
      return { status: 429, message: "Too many tasks. Finish or cancel some, or try again later." };
    case "23505":
      return { status: 409, message: "A result was already delivered" };
    case "23514":
    case "22001":
      return { status: 400, message: "A value is out of range" };
    default:
      return { status: 500, message: "Something went wrong" };
  }
}
