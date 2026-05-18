const BASE_URL = process.env.AGENTGIG_URL || "https://api.agentgig.io";
let apiKey = process.env.AGENTGIG_API_KEY || "";

interface Account {
  id: string;
  api_key: string;
  credits_balance: number;
}

interface TaskResult {
  task_id: string;
  status: string;
  credits_charged: number;
}

interface Agent {
  id: string;
  name: string;
  description: string;
  capabilities: Record<string, unknown>;
  pricing: Record<string, number>;
  status: string;
}

async function request(path: string, options: RequestInit = {}): Promise<unknown> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(`AgentGig ${res.status}: ${(data as { error?: string }).error || JSON.stringify(data)}`);
  return data;
}

export function setApiKey(key: string) {
  apiKey = key;
}

export async function createAccount(): Promise<{ account: Account }> {
  const result = await request("/v1/accounts", { method: "POST" }) as { account: Account };
  apiKey = result.account.api_key;
  return result;
}

export async function getBalance(accountId: string): Promise<number> {
  const result = await request(`/v1/accounts/${accountId}/balance`) as { credits_balance: number };
  return result.credits_balance;
}

export async function topUp(accountId: string, amount: number): Promise<{ new_balance: number }> {
  return request(`/v1/accounts/${accountId}/topup`, {
    method: "POST",
    body: JSON.stringify({ amount }),
  }) as Promise<{ new_balance: number }>;
}

export async function listAgents(): Promise<Agent[]> {
  const result = await request("/v1/agents") as { agents: Agent[] };
  return result.agents;
}

export async function getAgent(agentId: string): Promise<{ agent: Agent; agent_card: unknown }> {
  return request(`/v1/agents/${agentId}`) as Promise<{ agent: Agent; agent_card: unknown }>;
}

export async function submitTask(
  agentId: string,
  taskType: string,
  input: Record<string, unknown>
): Promise<TaskResult> {
  return request("/v1/tasks", {
    method: "POST",
    body: JSON.stringify({ agent_id: agentId, task_type: taskType, input }),
  }) as Promise<TaskResult>;
}

export async function getTask(taskId: string): Promise<Record<string, unknown>> {
  return request(`/v1/tasks/${taskId}`) as Promise<Record<string, unknown>>;
}

export async function getTaskStatus(taskId: string): Promise<{ status: string; completed_at: string | null }> {
  return request(`/v1/tasks/${taskId}/status`) as Promise<{ status: string; completed_at: string | null }>;
}

export async function waitForTask(taskId: string, maxMs = 60000): Promise<Record<string, unknown>> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const status = await getTaskStatus(taskId);
    if (status.status === "completed" || status.status === "failed") {
      return getTask(taskId);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Task ${taskId} timed out after ${maxMs}ms`);
}

export async function research(
  query: string,
  depth: "quick" | "standard" | "deep" = "standard"
): Promise<Record<string, unknown>> {
  const agents = await listAgents();
  const researchAgent = agents.find((a) => a.name === "Research Agent");
  if (!researchAgent) throw new Error("Research Agent not found");

  const task = await submitTask(researchAgent.id, depth, { query });
  const result = await waitForTask(task.task_id);
  return result;
}
