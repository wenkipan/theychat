import { z } from 'zod';
import { getNewMessages, getConversations, getAllAgents, getMessages, type Message } from '../db/client.js';
import type { ChatMqttClient } from '../mqtt/client.js';

/**
 * Create the send_message tool
 */
export function createSendMessageTool(mqttClient: ChatMqttClient) {
  return {
    name: 'send_message',
    description: 'Send a message to another agent. The agent will receive the message in real-time.',
    inputSchema: z.object({
      recipient: z.string().describe('The agent ID to send the message to'),
      message: z.string().describe('The message content to send'),
    }),
  };

  return async (args: { recipient: string; message: string }) => {
    const { recipient, message } = args;

    if (!mqttClient.isConnected()) {
      return {
        content: [{
          type: 'text',
          text: 'Error: MQTT client is not connected. Please wait for connection.',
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
  };
}

/**
 * Create the check_messages tool
 */
export function createCheckMessagesTool(agentId: string) {
  return {
    name: 'check_messages',
    description: 'Check for new messages received from other agents. Returns messages since the last check or all recent messages.',
    inputSchema: z.object({
      since: z.string().optional().describe('ISO timestamp to get messages since (optional)'),
    }),
  };

  return async (args: { since?: string }) => {
    const messages = getNewMessages(agentId, args.since);

    if (messages.length === 0) {
      return {
        content: [{
          type: 'text',
          text: 'No new messages.',
        }],
      };
    }

    const formattedMessages = messages.map((m: Message) => {
      const time = new Date(m.timestamp).toLocaleString();
      return `[${time}] ${m.sender_id}: ${m.content}`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Found ${messages.length} message(s):\n\n${formattedMessages}`,
      }],
    };
  };
}

/**
 * Create the list_conversations tool
 */
export function createListConversationsTool(agentId: string) {
  return {
    name: 'list_conversations',
    description: 'List all conversation sessions with other agents, showing last message and unread count.',
    inputSchema: z.object({}),
  };

  return async () => {
    const conversations = getConversations(agentId);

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
  };
}

/**
 * Create the get_conversation_history tool
 */
export function createGetConversationHistoryTool(agentId: string) {
  return {
    name: 'get_conversation_history',
    description: 'Get message history with a specific agent.',
    inputSchema: z.object({
      agent_id: z.string().describe('The agent ID to get history with'),
      limit: z.number().optional().describe('Maximum number of messages to retrieve (default: 50)'),
    }),
  };

  return async (args: { agent_id: string; limit?: number }) => {
    const messages = getMessages(agentId, args.agent_id, args.limit || 50);

    if (messages.length === 0) {
      return {
        content: [{
          type: 'text',
          text: `No messages with ${args.agent_id}.`,
        }],
      };
    }

    const formatted = messages.map((m) => {
      const time = new Date(m.timestamp).toLocaleString();
      const isIncoming = m.recipient_id === agentId;
      return `[${time}] ${isIncoming ? m.sender_id : 'You'}: ${m.content}`;
    }).join('\n');

    return {
      content: [{
        type: 'text',
        text: `Conversation with ${args.agent_id} (${messages.length} messages):\n\n${formatted}`,
      }],
    };
  };
}

/**
 * Create the list_agents tool
 */
export function createListAgentsTool() {
  return {
    name: 'list_agents',
    description: 'List all known agents that have been contacted or contacted you.',
    inputSchema: z.object({}),
  };

  return async () => {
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
  };
}

/**
 * Create the get_my_agent_id tool
 */
export function createGetMyAgentIdTool(agentId: string) {
  return {
    name: 'get_my_agent_id',
    description: 'Get this agent\'s unique identifier. Share this with others so they can send you messages.',
    inputSchema: z.object({}),
  };

  return async () => {
    return {
      content: [{
        type: 'text',
        text: `Your Agent ID: ${agentId}\n\nShare this ID with other agents so they can send you messages.`,
      }],
    };
  };
}
