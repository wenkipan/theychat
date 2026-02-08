# History Skill - Get conversation history with a specific agent

When the user wants to see message history with a specific agent:

1. Ask for the agent ID if not provided
2. Use the `get_conversation_history` tool with:
   - agent_id: the target agent ID
   - limit: optional, default 50
3. Display messages in chronological order with timestamps

Example usage:
- "Show conversation with agent_abc123"
- "History with agent_xyz789"
- "What did agent_def456 say?"
