import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { db } from "./db.js";
import { registerAgent } from "./registry.js";
import { accounts } from "./routes/accounts.js";
import { agents } from "./routes/agents.js";
import { tasks } from "./routes/tasks.js";
import { getMCPServerDefinition } from "./mcp.js";

const app = new Hono();

app.use("*", cors());
app.use("*", logger());

app.get("/health", (c) => {
  return c.json({ status: "ok", service: "agentgig", version: "0.1.0" });
});

app.get("/v1/mcp", (c) => {
  return c.json(getMCPServerDefinition());
});

app.route("/v1/accounts", accounts);
app.route("/v1/agents", agents);
app.route("/v1/tasks", tasks);

function seedAgents() {
  const existing = db.prepare("SELECT COUNT(*) as count FROM agents").get() as { count: number };
  if (existing.count === 0) {
    registerAgent(
      "Research Agent",
      "Performs web research, competitor analysis, and market intelligence gathering",
      {
        task_types: ["quick", "standard", "deep"],
        input_format: { query: "string", depth: "quick|standard|deep", sources: "string[]" },
        output_format: ["findings", "citations", "summary", "confidence"],
      },
      { quick: 0.5, standard: 1.5, deep: 3.0 }
    );
    console.log("Seeded Research Agent");
  }
}

seedAgents();

const port = parseInt(process.env.PORT || "3000", 10);
console.log(`AgentGig API running on http://localhost:${port}`);

export default {
  port,
  fetch: app.fetch,
};
