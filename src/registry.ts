import { db } from "./db.js";
import { randomUUID } from "crypto";

interface Agent {
  id: string;
  name: string;
  description: string;
  capabilities: string;
  pricing: string;
  status: string;
  created_at: string;
}

export function registerAgent(
  name: string,
  description: string,
  capabilities: Record<string, unknown>,
  pricing: Record<string, number>
) {
  const id = randomUUID();
  db.prepare(
    "INSERT INTO agents (id, name, description, capabilities, pricing) VALUES (?, ?, ?, ?, ?)"
  ).run(id, name, description, JSON.stringify(capabilities), JSON.stringify(pricing));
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

export function updateAgent(id: string, fields: Partial<Pick<Agent, "name" | "description" | "status">>) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    sets.push(`${key} = ?`);
    values.push(value);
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
    status: agent.status,
    endpoints: {
      submit_task: `/v1/tasks`,
      get_status: `/v1/tasks/{taskId}/status`,
      get_result: `/v1/tasks/{taskId}`,
    },
  };
}
