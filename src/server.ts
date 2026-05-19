import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { db } from "./db.js";
import { registerAgent } from "./registry.js";
import { createProvider } from "./providers.js";
import { accounts } from "./routes/accounts.js";
import { agents } from "./routes/agents.js";
import { tasks } from "./routes/tasks.js";
import { providers } from "./routes/providers.js";
import { getMCPServerDefinition } from "./mcp.js";

const app = new Hono();

app.use("*", cors());
app.use("*", logger());

app.get("/health", (c) => {
  return c.json({ status: "ok", service: "agentgig", version: "0.2.0" });
});

app.get("/v1/mcp", (c) => {
  return c.json(getMCPServerDefinition());
});

app.route("/v1/accounts", accounts);
app.route("/v1/agents", agents);
app.route("/v1/tasks", tasks);
app.route("/v1/providers", providers);

function seedAgents() {
  const existing = db.prepare("SELECT COUNT(*) as count FROM agents").get() as { count: number };
  if (existing.count === 0) {
    const provider = createProvider("AgentGig Official");
    registerAgent({
      name: "Research Agent",
      description: "Performs web research, competitor analysis, and market intelligence gathering",
      capabilities: {
        task_types: ["quick", "standard", "deep"],
        input_format: { query: "string", depth: "quick|standard|deep", sources: "string[]" },
        output_format: ["findings", "citations", "summary", "confidence"],
      },
      pricing: { quick: 0.5, standard: 1.5, deep: 3.0 },
      provider_id: provider.id,
      hosting_type: "platform",
    });
    console.log("Seeded Research Agent (platform-hosted, provider: AgentGig Official)");
  }
}

seedAgents();

const port = parseInt(process.env.PORT || "3000", 10);
console.log(`AgentGig API running on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
