import { db } from "./db.js";
import { randomUUID } from "crypto";

const PLATFORM_FEE_PERCENT = 0.20;

interface Provider {
  id: string;
  api_key: string;
  name: string;
  email: string | null;
  earnings_balance: number;
  status: string;
  created_at: string;
}

export function createProvider(name: string, email?: string) {
  const id = randomUUID();
  const apiKey = `agp_${randomUUID().replace(/-/g, "")}`;
  db.prepare(
    "INSERT INTO providers (id, api_key, name, email) VALUES (?, ?, ?, ?)"
  ).run(id, apiKey, name, email || null);
  return { id, api_key: apiKey, name, earnings_balance: 0 };
}

export function getProviderByApiKey(apiKey: string): Provider | undefined {
  return db.prepare("SELECT * FROM providers WHERE api_key = ?").get(apiKey) as Provider | undefined;
}

export function getProvider(id: string): Provider | undefined {
  return db.prepare("SELECT * FROM providers WHERE id = ?").get(id) as Provider | undefined;
}

export function creditProviderEarnings(providerId: string, amount: number, taskId: string) {
  db.prepare("UPDATE providers SET earnings_balance = earnings_balance + ? WHERE id = ?").run(
    amount,
    providerId
  );
}

export function getProviderEarnings(providerId: string) {
  const provider = getProvider(providerId);
  if (!provider) return null;

  const agents = db.prepare("SELECT id, name, total_tasks, successful_tasks, rating FROM agents WHERE provider_id = ?").all(providerId) as {
    id: string; name: string; total_tasks: number; successful_tasks: number; rating: number;
  }[];

  const taskRevenue = db.prepare(
    `SELECT a.name as agent_name, SUM(t.provider_payout) as total_earned, COUNT(*) as task_count
     FROM tasks t JOIN agents a ON t.agent_id = a.id
     WHERE a.provider_id = ? AND t.status = 'completed'
     GROUP BY a.id`
  ).all(providerId) as { agent_name: string; total_earned: number; task_count: number }[];

  return {
    provider_id: providerId,
    earnings_balance: provider.earnings_balance,
    platform_fee_percent: PLATFORM_FEE_PERCENT,
    agents: agents,
    revenue_by_agent: taskRevenue,
  };
}

export function requestPayout(providerId: string, amount: number) {
  const provider = getProvider(providerId);
  if (!provider) return { success: false, error: "Provider not found" };
  if (amount > provider.earnings_balance) return { success: false, error: "Insufficient earnings" };
  if (amount <= 0) return { success: false, error: "Invalid amount" };

  const payoutId = randomUUID();
  const tx = db.transaction(() => {
    db.prepare("UPDATE providers SET earnings_balance = earnings_balance - ? WHERE id = ?").run(
      amount,
      providerId
    );
    db.prepare("INSERT INTO payouts (id, provider_id, amount) VALUES (?, ?, ?)").run(
      payoutId,
      providerId,
      amount
    );
  });
  tx();

  return {
    success: true,
    payout_id: payoutId,
    amount,
    remaining_balance: provider.earnings_balance - amount,
  };
}

export function calculateRevenueSplit(creditsCharged: number) {
  const platformFee = Math.round(creditsCharged * PLATFORM_FEE_PERCENT * 100) / 100;
  const providerPayout = Math.round((creditsCharged - platformFee) * 100) / 100;
  return { platform_fee: platformFee, provider_payout: providerPayout };
}
