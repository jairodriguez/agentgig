import { db } from "./db.js";
import { randomUUID } from "crypto";
import { deductCredits } from "./credits.js";

interface Task {
  id: string;
  agent_id: string;
  account_id: string;
  type: string;
  status: string;
  input: string;
  output: string | null;
  credits_charged: number;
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
    | { pricing: string; name: string }
    | undefined;

  if (!agent) return { success: false, error: "Agent not found or inactive" };

  const pricing: AgentPricing = JSON.parse(agent.pricing);
  const cost = pricing[taskType];
  if (cost === undefined) return { success: false, error: `Unknown task type: ${taskType}` };

  const deduction = deductCredits(accountId, cost, `Task: ${agent.name} - ${taskType}`);
  if (!deduction.success) return { success: false, error: deduction.error };

  const id = randomUUID();
  db.prepare(
    "INSERT INTO tasks (id, agent_id, account_id, type, status, input, credits_charged) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, agentId, accountId, taskType, "pending", JSON.stringify(input), cost);

  executeTaskAsync(id, agentId, taskType, input);

  return { success: true, task_id: id, status: "pending", credits_charged: cost };
}

async function executeTaskAsync(
  taskId: string,
  agentId: string,
  taskType: string,
  input: Record<string, unknown>
) {
  db.prepare("UPDATE tasks SET status = 'running' WHERE id = ?").run(taskId);

  try {
    const { executeResearch } = await import("./agents/research.js");
    const result = await executeResearch(taskType, input);

    db.prepare("UPDATE tasks SET status = 'completed', output = ?, completed_at = datetime('now') WHERE id = ?").run(
      JSON.stringify(result),
      taskId
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    db.prepare("UPDATE tasks SET status = 'failed', output = ?, completed_at = datetime('now') WHERE id = ?").run(
      JSON.stringify({ error: message }),
      taskId
    );
  }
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
