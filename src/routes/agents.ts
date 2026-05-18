import { Hono } from "hono";
import { getAgent, listAgents, getAgentCard } from "../registry.js";

const agents = new Hono();

agents.get("/", (c) => {
  const status = c.req.query("status");
  const agentList = listAgents(status);
  return c.json({
    agents: agentList.map((a) => ({
      ...a,
      capabilities: JSON.parse(a.capabilities),
      pricing: JSON.parse(a.pricing),
    })),
  });
});

agents.get("/:id", (c) => {
  const agent = getAgent(c.req.param("id"));
  if (!agent) return c.json({ error: "Agent not found" }, 404);
  const card = getAgentCard(c.req.param("id"));
  return c.json({
    agent: {
      ...agent,
      capabilities: JSON.parse(agent.capabilities),
      pricing: JSON.parse(agent.pricing),
    },
    agent_card: card,
  });
});

export { agents };
