import { Hono } from "hono";
import { createAccount, getBalance, topUpCredits, getAccountByApiKey } from "../credits.js";

const accounts = new Hono();

accounts.post("/", (c) => {
  const account = createAccount();
  return c.json({ account }, 201);
});

accounts.get("/:id/balance", (c) => {
  const balance = getBalance(c.req.param("id"));
  if (balance === null) return c.json({ error: "Account not found" }, 404);
  return c.json({ account_id: c.req.param("id"), credits_balance: balance });
});

accounts.post("/:id/topup", async (c) => {
  const body = await c.req.json<{ amount?: number }>();
  const amount = body.amount;
  if (!amount || amount <= 0) return c.json({ error: "Invalid amount" }, 400);
  const result = topUpCredits(c.req.param("id"), amount);
  if (!result.success) return c.json({ error: "Account not found" }, 404);
  return c.json(result);
});

export { accounts };
