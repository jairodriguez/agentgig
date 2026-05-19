import { db } from "./db.js";
import { randomUUID } from "crypto";
import { deductCredits } from "./credits.js";
import { calculateRevenueSplit, creditProviderEarnings } from "./providers.js";
import { updateAgentStats } from "./registry.js";

interface Task {
  id: string;
  agent_id: string;
  account_id: string;
  type: string;
  status: string;
  input: string;
  output: string | null;
  credits_charged: number;
  platform_fee: number;
  provider_payout: number;
  created_at: string;
  completed_at: string | null;
}

interface AgentPricing {
  [taskType: string]: number;
}

export async function submitTask(
  agentId: string,
  accountId: string,
  taskType: string,
  input: Record<string, unknown>
) {
  const agent = db.prepare("SELECT * FROM agents WHERE id = ? AND status = 'active'").get(agentId) as
    | { pricing: string; name: string; hosting_type: string; endpoint_url: string | null; provider_id: string | null }
    | undefined;

  if (!agent) return { success: false, error: "Agent not found or inactive" };

  const pricing: AgentPricing = JSON.parse(agent.pricing);
  const cost = pricing[taskType];
  if (cost === undefined) return { success: false, error: `Unknown task type: ${taskType}` };

  const deduction = deductCredits(accountId, cost, `Task: ${agent.name} - ${taskType}`);
  if (!deduction.success) return { success: false, error: deduction.error };

  const { platform_fee, provider_payout } = calculateRevenueSplit(cost);

  const id = randomUUID();
  db.prepare(
    `INSERT INTO tasks (id, agent_id, account_id, type, status, input, credits_charged, platform_fee, provider_payout)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, agentId, accountId, taskType, "pending", JSON.stringify(input), cost, platform_fee, provider_payout);

  executeTaskAsync(id, agentId, taskType, input, agent.hosting_type, agent.endpoint_url, agent.provider_id);

  return { success: true, task_id: id, status: "pending", credits_charged: cost, platform_fee, provider_payout };
}

async function executeTaskAsync(
  taskId: string,
  agentId: string,
  taskType: string,
  input: Record<string, unknown>,
  hostingType: string,
  endpointUrl: string | null,
  providerId: string | null
) {
  db.prepare("UPDATE tasks SET status = 'running' WHERE id = ?").run(taskId);
  const start = Date.now();

  try {
    let result: unknown;

    if (hostingType === "self-hosted" && endpointUrl) {
      result = await executeSelfHosted(endpointUrl, taskType, input);
    } else {
      const { executeResearch } = await import("./agents/research.js");
      result = await executeResearch(taskType, input);
    }

    const elapsed = Date.now() - start;

    db.prepare(
      "UPDATE tasks SET status = 'completed', output = ?, completed_at = datetime('now') WHERE id = ?"
    ).run(JSON.stringify(result), taskId);

    updateAgentStats(agentId, true, elapsed);

    if (providerId) {
      const task = getTask(taskId);
      if (task) creditProviderEarnings(providerId, task.provider_payout, taskId);
    }
  } catch (err) {
    const elapsed = Date.now() - start;
    const message = err instanceof Error ? err.message : "Unknown error";

    db.prepare(
      "UPDATE tasks SET status = 'failed', output = ?, completed_at = datetime('now') WHERE id = ?"
    ).run(JSON.stringify({ error: message }), taskId);

    updateAgentStats(agentId, false, elapsed);
  }
}

async function executeSelfHosted(
  endpointUrl: string,
  taskType: string,
  input: Record<string, unknown>
): Promise<unknown> {
  const res = await fetch(endpointUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task_type: taskType, input }),
  });
  if (!res.ok) {
    throw new Error(`Self-hosted agent returned ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

export function getTask(taskId: string): Task | undefined {
  return db.prepare("SELECT * FROM tasks WHERE id = ?").get(taskId) as Task | undefined;
}

export function listTasks(accountId?: string, agentId?: string): Task[] {
  let sql = "SELECT * FROM tasks WHERE 1=1";
  const params: string[] = [];
  if (accountId) {
    sql += " AND account_id = ?";
    params.push(accountId);
  }
  if (agentId) {
    sql += " AND agent_id = ?";
    params.push(agentId);
  }
  sql += " ORDER BY created_at DESC";
  return db.prepare(sql).all(...params) as Task[];
}
