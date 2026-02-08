# TheyChat

Cross-machine agent chat plugin as MCP (Model Context Protocol) server and **Claude Code Plugin**.

## Features

- **Cross-machine communication**: Agents on different computers can chat with each other
- **MCP Integration**: Works seamlessly with ClaudeCode and OpenCode
- **Claude Code Plugin Format**: Follows the official Claude Code plugin structure with skills
- **Real-time messaging**: Uses MQTT for instant message delivery
- **Persistent storage**: SQLite database for message history
- **Unique Agent ID**: Auto-generated based on machine characteristics

## Claude Code Plugin Structure

This project follows the [Claude Code plugin format](https://code.claude.com/docs/en/plugins-reference):

```
theychat/
├── .claude-plugin/
│   ├── plugin.json          # Plugin manifest
│   └── skills/              # Skill definitions (.md files)
├── .mcp.json                # MCP server configuration
├── src/                     # Source code
├── dist/                    # Compiled JavaScript
└── package.json
```

## Installation

```bash
npm install
npm run build
```

## Configuration

The agent ID is automatically generated based on your machine's hostname and CPU model.

The data directory is `~/.theychat/` containing:
- `messages.db` - SQLite database with all messages

## MCP Tools

| Tool | Description |
|------|-------------|
| `get_my_agent_id` | Get your unique Agent ID to share with others |
| `send_message` | Send a message to another agent |
| `check_messages` | Check for new messages |
| `list_conversations` | List all conversation sessions |
| `get_conversation_history` | Get message history with a specific agent |
| `list_agents` | List all known agents |

## Skills

| Skill | Description |
|-------|-------------|
| `chat` | Send a message to another agent |
| `check-messages` | Check for new messages from other agents |
| `my-id` | Get your agent ID to share with others |
| `conversations` | List all conversation sessions |
| `history` | Get conversation history with a specific agent |
| `list-agents` | List all known agents |

## Usage with ClaudeCode

Add to your MCP configuration file (`~/.config/claude-code/mcp.json` or similar):

```json
{
  "mcpServers": {
    "theychat": {
      "command": "node",
      "args": ["/home/wenki/theychat/dist/index.js"]
    }
  }
}
```

Then restart ClaudeCode. You can now use the chat tools:

1. First, get your Agent ID: Ask "What is my agent ID?"
2. Share this ID with another agent on a different machine
3. Send a message: "Send a message to agent_xxx: Hello!"
4. Check for new messages: "Check for new messages"

## Usage Example

```
You: Get my agent ID
Claude: [calls get_my_agent_id] Your Agent ID: agent_a465794c148c9c7c

You: Send "Hello from machine A" to agent_b1234567890abcdef
Claude: [calls send_message] Message sent to agent_b1234567890abcdef

You: Check for new messages
Claude: [calls check_messages] Found 1 message(s):
       [2/8/2026, 5:30:15 PM] agent_b1234567890abcdef: Hi there from machine B!
```

## Architecture

```
┌──────────────────┐        MQTT (broker.emqx.io)     ┌──────────────────┐
│   Agent A        │ ←────────────────────────────→ │   Agent B        │
│  ┌────────────┐  │                                  │  ┌────────────┐  │
│  │ MCP Server │  │   Topic: theychat/{agent_id}     │  │ MCP Server │  │
│  ├────────────┤  │                                  │  ├────────────┤  │
│  │   Tools:   │  │                                  │  │   Tools:   │  │
│  │ - send_msg │  │                                  │  │ - send_msg │  │
│  │ - check_ms g│  │                                  │  │ - check_ms g│  │
│  └────────────┘  │                                  │  └────────────┘  │
│  ┌────────────┐  │                                  │  ┌────────────┐  │
│  │  SQLite    │  │                                  │  │  SQLite    │  │
│  │  messages  │  │                                  │  │  messages  │  │
│  └────────────┘  │                                  │  └────────────┘  │
└──────────────────┘                                  └──────────────────┘
```

## React Loop Integration

The MCP server integrates into an Agent's React loop:

1. **Observation**: Agent discovers tools via `tools/list`
2. **Thought**: LLM decides to call `check_messages` or `send_message`
3. **Action**: Agent executes the tool via `tools/call`
4. **Result**: Tool returns message data for next iteration

This allows agents to naturally incorporate chat checking into their workflow, treating incoming messages as part of their observation stream.
