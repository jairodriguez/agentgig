import { Hono } from "hono";
import {
  createProvider,
  getProviderByApiKey,
  getProviderEarnings,
  requestPayout,
} from "../providers.js";
import { registerAgent, listAgents, updateAgent } from "../registry.js";

const providers = new Hono();

providers.post("/", async (c) => {
  const body = await c.req.json<{ name?: string; email?: string }>();
  if (!body.name) return c.json({ error: "Name is required" }, 400);
  const provider = createProvider(body.name, body.email);
  return c.json({ provider }, 201);
});

providers.post("/agents", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing provider API key" }, 401);
  }
  const provider = getProviderByApiKey(authHeader.slice(7));
  if (!provider) return c.json({ error: "Invalid provider API key" }, 401);

  const body = await c.req.json<{
    name?: string;
    description?: string;
    capabilities?: Record<string, unknown>;
    pricing?: Record<string, number>;
    hosting_type?: "platform" | "self-hosted";
    endpoint_url?: string;
  }>();

  if (!body.name || !body.description || !body.capabilities || !body.pricing) {
    return c.json({ error: "name, description, capabilities, and pricing are required" }, 400);
  }

  if (body.hosting_type === "self-hosted" && !body.endpoint_url) {
    return c.json({ error: "endpoint_url required for self-hosted agents" }, 400);
  }

  const agent = registerAgent({
    name: body.name,
    description: body.description,
    capabilities: body.capabilities,
    pricing: body.pricing,
    provider_id: provider.id,
    hosting_type: body.hosting_type || "platform",
    endpoint_url: body.endpoint_url,
  });

  return c.json({ agent }, 201);
});

providers.get("/agents", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing provider API key" }, 401);
  }
  const provider = getProviderByApiKey(authHeader.slice(7));
  if (!provider) return c.json({ error: "Invalid provider API key" }, 401);

  const allAgents = listAgents();
  const myAgents = allAgents.filter((a) => (a as { provider_id: string | null }).provider_id === provider.id);
  return c.json({
    agents: myAgents.map((a) => ({
      ...a,
      capabilities: JSON.parse(a.capabilities),
      pricing: JSON.parse(a.pricing),
    })),
  });
});

providers.patch("/agents/:id", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing provider API key" }, 401);
  }
  const provider = getProviderByApiKey(authHeader.slice(7));
  if (!provider) return c.json({ error: "Invalid provider API key" }, 401);

  const body = await c.req.json<Record<string, unknown>>();
  const agent = updateAgent(c.req.param("id"), body as Parameters<typeof updateAgent>[1]);
  if (!agent) return c.json({ error: "Agent not found" }, 404);
  return c.json({ agent });
});

providers.get("/earnings", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing provider API key" }, 401);
  }
  const provider = getProviderByApiKey(authHeader.slice(7));
  if (!provider) return c.json({ error: "Invalid provider API key" }, 401);

  const earnings = getProviderEarnings(provider.id);
  return c.json(earnings);
});

providers.post("/payouts", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing provider API key" }, 401);
  }
  const provider = getProviderByApiKey(authHeader.slice(7));
  if (!provider) return c.json({ error: "Invalid provider API key" }, 401);

  const body = await c.req.json<{ amount?: number }>();
  if (!body.amount || body.amount <= 0) return c.json({ error: "Invalid amount" }, 400);

  const result = requestPayout(provider.id, body.amount);
  if (!result.success) return c.json({ error: result.error }, 400);
  return c.json(result);
});

export { providers };
