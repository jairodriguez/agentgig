import { listAgents } from "./registry.js";

interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, { type: string; description: string }>;
    required: string[];
  };
}

export function generateMCPTools(): MCPTool[] {
  const agents = listAgents("active");
  const tools: MCPTool[] = [];

  for (const agent of agents) {
    const capabilities = JSON.parse(agent.capabilities);
    const capSummary = typeof capabilities === "object" ? Object.keys(capabilities).join(", ") : String(capabilities);
    const toolBase = `agentgig_${agent.name.toLowerCase().replace(/\s+/g, "_")}`;

    tools.push({
      name: `${toolBase}_submit_task`,
      description: `Submit a task to ${agent.name}. Capabilities: ${capSummary}`,
      inputSchema: {
        type: "object",
        properties: {
          task_type: { type: "string", description: "Type of task to execute" },
          input: { type: "object", description: "Task input data" },
        },
        required: ["task_type"],
      },
    });

    tools.push({
      name: `${toolBase}_get_result`,
      description: `Get the result of a completed task from ${agent.name}`,
      inputSchema: {
        type: "object",
        properties: {
          task_id: { type: "string", description: "The task ID to get results for" },
        },
        required: ["task_id"],
      },
    });

    tools.push({
      name: `${toolBase}_get_status`,
      description: `Check the status of a task submitted to ${agent.name}`,
      inputSchema: {
        type: "object",
        properties: {
          task_id: { type: "string", description: "The task ID to check status for" },
        },
        required: ["task_id"],
      },
    });
  }

  return tools;
}

export function getMCPServerDefinition() {
  return {
    name: "agentgig",
    version: "0.1.0",
    description: "AgentGig — Fiverr for AI Agents",
    tools: generateMCPTools(),
  };
}

export function formatMCPResponse(content: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(content, null, 2),
      },
    ],
  };
}
