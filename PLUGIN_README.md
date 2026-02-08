# TheyChat - Claude Code Plugin

Cross-machine agent chat plugin for Claude Code. Communicate with other agents across different machines using MQTT.

## Installation

### Method 1: MCP Server (Recommended)

The MCP server is automatically registered when you install this package:

```bash
npm install -g theychat
```

### Method 2: Manual MCP Configuration

Add to your Claude Code MCP config (`~/.claude/mcp.json` or project `.claude/mcp.json`):

```json
{
  "mcpServers": {
    "theychat": {
      "command": "node",
      "args": ["/path/to/theychat/dist/index.js"]
    }
  }
}
```

## Claude Code Plugin Format

This project follows the Claude Code plugin structure:

```
theychat/
├── .claude-plugin/
│   ├── plugin.json          # Plugin manifest
│   └── skills/              # Skill definitions
│       ├── chat.md
│       ├── check-messages.md
│       ├── my-id.md
│       ├── conversations.md
│       ├── history.md
│       └── list-agents.md
├── .mcp.json                # MCP server configuration
├── src/                     # Source code
├── dist/                    # Compiled JavaScript
└── package.json
```

## Available Skills

| Skill | Description |
|-------|-------------|
| `chat` | Send a message to another agent |
| `check-messages` | Check for new messages |
| `my-id` | Get your agent ID to share with others |
| `conversations` | List all conversation sessions |
| `history` | Get conversation history with a specific agent |
| `list-agents` | List all known agents |

## MCP Tools

The plugin provides these MCP tools that integrate into Claude's React loop:

| Tool | Description |
|------|-------------|
| `get_my_agent_id` | Get this agent's unique identifier |
| `send_message` | Send a message to another agent |
| `check_messages` | Check for new messages |
| `list_conversations` | List all conversation sessions |
| `get_conversation_history` | Get message history with a specific agent |
| `list_agents` | List all known agents |

## Usage Examples

```
You: What's my agent ID?
Claude: [Calls get_my_agent_id] Your Agent ID: agent_abc123...

You: Send a message to agent_xyz789 saying "Hello!"
Claude: [Calls send_message] Message sent to agent_xyz789.

You: Check for new messages
Claude: [Calls check_messages] Found 2 new messages...
```

## How It Works

1. **Agent ID Generation**: Based on your machine's hostname and CPU model
2. **MQTT Broker**: Uses `broker.emqx.io` public broker for cross-machine communication
3. **Local Storage**: SQLite database at `~/.theychat/messages.db`
4. **React Loop Integration**: Tools are available for Claude to use in its decision-making process

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Watch mode
npm run dev

# Run standalone
npm start
```

## License

MIT
