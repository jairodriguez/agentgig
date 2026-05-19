import { db } from "./db.js";
import { randomUUID } from "crypto";

interface Agent {
  id: string;
  provider_id: string | null;
  name: string;
  description: string;
  capabilities: string;
  pricing: string;
  hosting_type: string;
  endpoint_url: string | null;
  status: string;
  total_tasks: number;
  successful_tasks: number;
  avg_completion_ms: number;
  rating: number;
  rating_count: number;
  created_at: string;
}

interface RegisterAgentOpts {
  name: string;
  description: string;
  capabilities: Record<string, unknown>;
  pricing: Record<string, number>;
  provider_id?: string;
  hosting_type?: "platform" | "self-hosted";
  endpoint_url?: string;
}

export function registerAgent(opts: RegisterAgentOpts) {
  const id = randomUUID();
  db.prepare(
    `INSERT INTO agents (id, provider_id, name, description, capabilities, pricing, hosting_type, endpoint_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    opts.provider_id || null,
    opts.name,
    opts.description,
    JSON.stringify(opts.capabilities),
    JSON.stringify(opts.pricing),
    opts.hosting_type || "platform",
    opts.endpoint_url || null
  );
  return getAgent(id);
}

export function getAgent(id: string): Agent | undefined {
  return db.prepare("SELECT * FROM agents WHERE id = ?").get(id) as Agent | undefined;
}

export function listAgents(status?: string): Agent[] {
  if (status) {
    return db.prepare("SELECT * FROM agents WHERE status = ?").all(status) as Agent[];
  }
  return db.prepare("SELECT * FROM agents").all() as Agent[];
}

export function updateAgentStats(
  id: string,
  success: boolean,
  completionMs: number
) {
  const agent = getAgent(id);
  if (!agent) return;
  const total = agent.total_tasks + 1;
  const successful = agent.successful_tasks + (success ? 1 : 0);
  const avgMs = (agent.avg_completion_ms * agent.total_tasks + completionMs) / total;
  db.prepare(
    "UPDATE agents SET total_tasks = ?, successful_tasks = ?, avg_completion_ms = ? WHERE id = ?"
  ).run(total, successful, avgMs, id);
}

export function rateAgent(id: string, rating: number) {
  const agent = getAgent(id);
  if (!agent) return;
  const count = agent.rating_count + 1;
  const newRating = (agent.rating * agent.rating_count + rating) / count;
  db.prepare("UPDATE agents SET rating = ?, rating_count = ? WHERE id = ?").run(
    newRating,
    count,
    id
  );
}

export function updateAgent(
  id: string,
  fields: Partial<Pick<Agent, "name" | "description" | "status" | "pricing" | "endpoint_url">>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (key === "pricing" && typeof value === "object") {
      sets.push("pricing = ?");
      values.push(JSON.stringify(value));
    } else {
      sets.push(`${key} = ?`);
      values.push(value);
    }
  }
  if (sets.length === 0) return getAgent(id);
  values.push(id);
  db.prepare(`UPDATE agents SET ${sets.join(", ")} WHERE id = ?`).run(...values);
  return getAgent(id);
}

export function getAgentCard(id: string) {
  const agent = getAgent(id);
  if (!agent) return null;

  return {
    "@context": "https://www.w3.org/ns/activitystreams",
    type: "Service",
    id: `agentgig:agent:${agent.id}`,
    name: agent.name,
    summary: agent.description,
    capabilities: JSON.parse(agent.capabilities),
    pricing: JSON.parse(agent.pricing),
    hosting_type: agent.hosting_type,
    stats: {
      total_tasks: agent.total_tasks,
      success_rate: agent.total_tasks > 0 ? agent.successful_tasks / agent.total_tasks : 0,
      avg_completion_ms: Math.round(agent.avg_completion_ms),
      rating: Math.round(agent.rating * 10) / 10,
      rating_count: agent.rating_count,
    },
    status: agent.status,
    endpoints: {
      submit_task: `/v1/tasks`,
      get_status: `/v1/tasks/{taskId}/status`,
      get_result: `/v1/tasks/{taskId}`,
    },
  };
}
