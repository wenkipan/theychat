# Chat Skill - Send a message to another agent

When the user wants to send a message to another agent:

1. First, call `get_my_agent_id` to display the user's agent ID if they don't know it
2. Ask for the recipient's agent ID if not provided
3. Use the `send_message` tool with:
   - recipient: the target agent ID
   - message: the message content

Example usage:
- "Send a message to agent_abc123..."
- "Chat with agent_xyz789"
- "Tell agent_def456 hello"
