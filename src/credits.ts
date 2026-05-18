import { db } from "./db.js";
import { randomUUID } from "crypto";

export function createAccount() {
  const id = randomUUID();
  const apiKey = `ag_${randomUUID().replace(/-/g, "")}`;
  db.prepare("INSERT INTO accounts (id, api_key) VALUES (?, ?)").run(id, apiKey);
  return { id, api_key: apiKey, credits_balance: 0 };
}

export function getAccountByApiKey(apiKey: string) {
  return db.prepare("SELECT * FROM accounts WHERE api_key = ?").get(apiKey) as
    | { id: string; api_key: string; credits_balance: number; created_at: string }
    | undefined;
}

export function getBalance(accountId: string) {
  const row = db.prepare("SELECT credits_balance FROM accounts WHERE id = ?").get(accountId) as
    | { credits_balance: number }
    | undefined;
  return row?.credits_balance ?? null;
}

export function deductCredits(accountId: string, amount: number, description: string) {
  const balance = getBalance(accountId);
  if (balance === null) return { success: false, error: "Account not found" };
  if (balance < amount) return { success: false, error: "Insufficient credits" };

  const txId = randomUUID();
  const tx = db.transaction(() => {
    db.prepare("UPDATE accounts SET credits_balance = credits_balance - ? WHERE id = ?").run(
      amount,
      accountId
    );
    db.prepare(
      "INSERT INTO transactions (id, account_id, amount, description) VALUES (?, ?, ?, ?)"
    ).run(txId, accountId, -amount, description);
  });
  tx();
  return { success: true, transaction_id: txId, new_balance: getBalance(accountId) };
}

export function topUpCredits(accountId: string, amount: number) {
  const txId = randomUUID();
  const tx = db.transaction(() => {
    db.prepare("UPDATE accounts SET credits_balance = credits_balance + ? WHERE id = ?").run(
      amount,
      accountId
    );
    db.prepare(
      "INSERT INTO transactions (id, account_id, amount, description) VALUES (?, ?, ?, ?)"
    ).run(txId, accountId, amount, "Credit top-up");
  });
  tx();
  return { success: true, transaction_id: txId, new_balance: getBalance(accountId) };
}
