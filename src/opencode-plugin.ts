import { tool, type Plugin } from "@opencode-ai/plugin";
import { generateAgentId } from "./config.js";
import { ChatMqttClient } from "./mqtt/client.js";

// Initialize MQTT client
const myAgentId = generateAgentId();
const mqttClient = new ChatMqttClient(myAgentId);

// Connect to MQTT broker
mqttClient.connect().catch((err) => {
  console.error("[TheyChat] Failed to connect to MQTT broker:", err);
});

// Message callback for real-time notifications
mqttClient.onMessage((message) => {
  console.error(`[TheyChat] New message from ${message.sender_id}: ${message.content}`);
});

// Dynamic import for db functions (to avoid top-level await issues)
let dbFunctions: any = null;
async function getDb() {
  if (!dbFunctions) {
    dbFunctions = await import("./db/client.js");
  }
  return dbFunctions;
}

const plugin: Plugin = async (input: any) => {
  return {
    tool: {
      // Get my agent ID
      get_my_agent_id: tool({
        description: "Get this agent's unique identifier. Share this with others so they can send you messages.",
        args: {},
        async execute(_args: any, _context: any) {
          return `Your Agent ID: ${myAgentId}\n\nShare this ID with other agents so they can send you messages.`;
        },
      }),

      // Send message
      send_message: tool({
        description: "Send a message to another agent. The agent will receive the message in real-time.",
        args: {
          recipient: tool.schema.string().describe("The agent ID to send the message to"),
          message: tool.schema.string().describe("The message content to send"),
        },
        async execute(args: any, _context: any) {
          if (!mqttClient.isConnected()) {
            return "Error: MQTT client is not connected. Cannot send message.";
          }

          const sentMessage = mqttClient.sendMessage(args.recipient, args.message);
          return `Message sent to ${args.recipient}. Message ID: ${sentMessage.id}`;
        },
      }),

      // Check messages
      check_messages: tool({
        description: "Check for new messages received from other agents. Returns messages since the last check or all recent messages.",
        args: {
          since: tool.schema.string().optional().describe("ISO timestamp to get messages since (optional)"),
        },
        async execute(args: any, _context: any) {
          const db = await getDb();
          const messages = db.getNewMessages(myAgentId, args.since);

          if (messages.length === 0) {
            return "No new messages.";
          }

          const formattedMessages = messages.map((m: any) => {
            const time = new Date(m.timestamp).toLocaleString();
            return `[${time}] ${m.sender_id}: ${m.content}`;
          }).join("\n");

          return `Found ${messages.length} message(s):\n\n${formattedMessages}`;
        },
      }),

      // List conversations
      list_conversations: tool({
        description: "List all conversation sessions with other agents, showing last message and unread count.",
        args: {},
        async execute(_args: any, _context: any) {
          const db = await getDb();
          const conversations = db.getConversations(myAgentId);

          if (conversations.length === 0) {
            return "No conversations yet. Start by sending a message to another agent!";
          }

          const formatted = conversations.map((c: any) => {
            const time = c.last_timestamp ? new Date(c.last_timestamp).toLocaleString() : "Never";
            return `
Agent: ${c.agent_id}
Name: ${c.agent_name || "Unknown"}
Last message: ${c.last_message || "None"}
Time: ${time}
Unread: ${c.unread_count}
---`;
          }).join("\n");

          return `Conversations (${conversations.length}):\n${formatted}`;
        },
      }),

      // Get conversation history
      get_conversation_history: tool({
        description: "Get message history with a specific agent.",
        args: {
          agent_id: tool.schema.string().describe("The agent ID to get history with"),
          limit: tool.schema.number().optional().describe("Maximum number of messages to retrieve (default: 50)"),
        },
        async execute(args: any, _context: any) {
          const db = await getDb();
          const messages = db.getMessages(myAgentId, args.agent_id, args.limit || 50);

          if (messages.length === 0) {
            return `No messages with ${args.agent_id}.`;
          }

          const formatted = messages.map((m: any) => {
            const time = new Date(m.timestamp).toLocaleString();
            const isIncoming = m.recipient_id === myAgentId;
            return `[${time}] ${isIncoming ? m.sender_id : "You"}: ${m.content}`;
          }).join("\n");

          return `Conversation with ${args.agent_id} (${messages.length} messages):\n\n${formatted}`;
        },
      }),

      // List agents
      list_agents: tool({
        description: "List all known agents that have been contacted or contacted you.",
        args: {},
        async execute(_args: any, _context: any) {
          const db = await getDb();
          const agents = db.getAllAgents();

          if (agents.length === 0) {
            return "No agents known yet. Agents will be discovered when you send or receive messages.";
          }

          const formatted = agents.map((a: any) => {
            return `- ${a.id} (${a.name || "Unnamed"}) - Last seen: ${new Date(a.last_seen).toLocaleString()}`;
          }).join("\n");

          return `Known agents (${agents.length}):\n${formatted}`;
        },
      }),
    },
  };
};

export default plugin;
