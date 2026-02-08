#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { generateAgentId } from './config.js';
import { ChatMqttClient } from './mqtt/client.js';

async function main() {
  // Generate this agent's ID
  const myAgentId = generateAgentId();
  console.error(`[TheyChat] Agent ID: ${myAgentId}`);

  // Create MCP server
  const server = new McpServer(
    {
      name: 'theychat',
      version: '0.1.0',
    },
    {
      capabilities: {},
    }
  );

  // Initialize MQTT client
  const mqttClient = new ChatMqttClient(myAgentId);

  // Connect to MQTT broker
  try {
    await mqttClient.connect();
  } catch (err) {
    console.error('[TheyChat] Failed to connect to MQTT broker:', err);
    console.error('[TheyChat] Continuing anyway - messages will be queued...');
  }

  // Import db functions
  const { getNewMessages, getConversations, getMessages, getAllAgents } = await import('./db/client.js');

  // 1. get_my_agent_id
  server.registerTool('get_my_agent_id', {
    description: 'Get this agent\'s unique identifier. Share this with others so they can send you messages.',
    inputSchema: z.object({}),
  }, async () => {
    return {
      content: [{
        type: 'text',
        text: `Your Agent ID: ${myAgentId}\n\nShare this ID with other agents so they can send you messages.`,
      }],
    };
  });

  // 2. send_message
  server.registerTool('send_message', {
    description: 'Send a message to another agent. The agent will receive the message in real-time.',
    inputSchema: z.object({
      recipient: z.string().describe('The agent ID to send the message to'),
      message: z.string().describe('The message content to send'),
    }),
  }, async ({ recipient, message }) => {
    if (!mqttClient.isConnected()) {
      return {
        content: [{
          type: 'text',
          text: 'Error: MQTT client is not connected. Cannot send message.',
        }],
      };
    }

    const sentMessage = mqttClient.sendMessage(recipient, message);

    return {
      content: [{
        type: 'text',
        text: `Message sent to ${recipient}. Message ID: ${sentMessage.id}`,
      }],
    };
  });

  // 3. check_messages
  server.registerTool('check_messages', {
    description: 'Check for new messages received from other agents. Returns messages since the last check or all recent messages.',
    inputSchema: z.object({
      since: z.string().optional().describe('ISO timestamp to get messages since (optional)'),
    }),
  }, async ({ since }) => {
    const messages = getNewMessages(myAgentId, since);

    if (messages.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No new messages.',
        }],
      };
    }

    const formattedMessages = messages.map((m) => {
      const time = new Date(m.timestamp).toLocaleString();
      return `[${time}] ${m.sender_id}: ${m.content}`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Found ${messages.length} message(s):\n\n${formattedMessages}`,
      }],
    };
  });

  // 4. list_conversations
  server.registerTool('list_conversations', {
    description: 'List all conversation sessions with other agents, showing last message and unread count.',
    inputSchema: z.object({}),
  }, async () => {
    const conversations = getConversations(myAgentId);

    if (conversations.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No conversations yet. Start by sending a message to another agent!',
        }],
      };
    }

    const formatted = conversations.map((c) => {
      const time = c.last_timestamp ? new Date(c.last_timestamp).toLocaleString() : 'Never';
      return `
Agent: ${c.agent_id}
Name: ${c.agent_name || 'Unknown'}
Last message: ${c.last_message || 'None'}
Time: ${time}
Unread: ${c.unread_count}
---`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Conversations (${conversations.length}):\n${formatted}`,
      }],
    };
  });

  // 5. get_conversation_history
  server.registerTool('get_conversation_history', {
    description: 'Get message history with a specific agent.',
    inputSchema: z.object({
      agent_id: z.string().describe('The agent ID to get history with'),
      limit: z.number().optional().describe('Maximum number of messages to retrieve (default: 50)'),
    }),
  }, async ({ agent_id, limit = 50 }) => {
    const messages = getMessages(myAgentId, agent_id, limit);

    if (messages.length === 0) {
      return {
        content: [{
          type: 'text',
          text: `No messages with ${agent_id}.`,
        }],
      };
    }

    const formatted = messages.map((m) => {
      const time = new Date(m.timestamp).toLocaleString();
      const isIncoming = m.recipient_id === myAgentId;
      return `[${time}] ${isIncoming ? m.sender_id : 'You'}: ${m.content}`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Conversation with ${agent_id} (${messages.length} messages):\n\n${formatted}`,
      }],
    };
  });

  // 6. list_agents
  server.registerTool('list_agents', {
    description: 'List all known agents that have been contacted or contacted you.',
    inputSchema: z.object({}),
  }, async () => {
    const agents = getAllAgents();

    if (agents.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No agents known yet. Agents will be discovered when you send or receive messages.',
        }],
      };
    }

    const formatted = agents.map((a) => {
      return `- ${a.id} (${a.name || 'Unnamed'}) - Last seen: ${new Date(a.last_seen).toLocaleString()}`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Known agents (${agents.length}):\n${formatted}`,
      }],
    };
  });

  // Set up message callback for real-time notifications
  mqttClient.onMessage((message) => {
    console.error(`[TheyChat] New message from ${message.sender_id}: ${message.content}`);
  });

  // Start the server with stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[TheyChat] MCP server started');
}

main().catch((err) => {
  console.error('[TheyChat] Fatal error:', err);
  process.exit(1);
});
