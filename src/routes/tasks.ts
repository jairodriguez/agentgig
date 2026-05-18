import { Hono } from "hono";
import { submitTask, getTask, listTasks } from "../tasks.js";
import { getAccountByApiKey } from "../credits.js";

const tasks = new Hono();

tasks.post("/", async (c) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "Missing API key. Use Authorization: Bearer <api_key>" }, 401);
  }

  const apiKey = authHeader.slice(7);
  const account = getAccountByApiKey(apiKey);
  if (!account) return c.json({ error: "Invalid API key" }, 401);

  const body = await c.req.json<{ agent_id?: string; task_type?: string; input?: Record<string, unknown> }>();
  if (!body.agent_id || !body.task_type) {
    return c.json({ error: "Missing agent_id or task_type" }, 400);
  }

  const result = await submitTask(body.agent_id, account.id, body.task_type, body.input || {});
  if (!result.success) return c.json({ error: result.error }, 400);
  return c.json(result, 201);
});

tasks.get("/", (c) => {
  const accountId = c.req.query("account_id");
  const agentId = c.req.query("agent_id");
  const taskList = listTasks(accountId, agentId);
  return c.json({
    tasks: taskList.map((t) => ({
      ...t,
      input: JSON.parse(t.input),
      output: t.output ? JSON.parse(t.output) : null,
    })),
  });
});

tasks.get("/:id", (c) => {
  const task = getTask(c.req.param("id"));
  if (!task) return c.json({ error: "Task not found" }, 404);
  return c.json({
    ...task,
    input: JSON.parse(task.input),
    output: task.output ? JSON.parse(task.output) : null,
  });
});

tasks.get("/:id/status", (c) => {
  const task = getTask(c.req.param("id"));
  if (!task) return c.json({ error: "Task not found" }, 404);
  return c.json({
    task_id: task.id,
    status: task.status,
    created_at: task.created_at,
    completed_at: task.completed_at,
  });
});

export { tasks };
