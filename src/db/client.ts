import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { getDataDir, getDbPath } from '../config.js';

// Ensure data directory exists
if (!fs.existsSync(getDataDir())) {
  fs.mkdirSync(getDataDir(), { recursive: true });
}

const db: Database.Database = new Database(getDbPath());

// Enable WAL mode for better concurrent access
db.pragma('journal_mode = WAL');

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT,
    first_seen DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_seen DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id TEXT NOT NULL,
    recipient_id TEXT NOT NULL,
    content TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'sent'
  );

  CREATE INDEX IF NOT EXISTS idx_messages_timestamp
    ON messages(timestamp DESC);

  CREATE INDEX IF NOT EXISTS idx_messages_conversation
    ON messages(sender_id, recipient_id, timestamp DESC);
`);

export interface Message {
  id: number;
  sender_id: string;
  recipient_id: string;
  content: string;
  timestamp: string;
  status: string;
}

export interface Conversation {
  agent_id: string;
  agent_name: string | null;
  last_message: string;
  last_timestamp: string;
  unread_count: number;
}

export interface Agent {
  id: string;
  name: string | null;
  first_seen: string;
  last_seen: string;
}

/**
 * Insert a new message
 */
export function insertMessage(
  senderId: string,
  recipientId: string,
  content: string
): Message {
  const stmt = db.prepare(`
    INSERT INTO messages (sender_id, recipient_id, content)
    VALUES (?, ?, ?)
  `);

  const result = stmt.run(senderId, recipientId, content);

  // Update agent last_seen
  upsertAgent(senderId);
  upsertAgent(recipientId);

  return getMessageById(result.lastInsertRowid as number)!;
}

/**
 * Get message by ID
 */
export function getMessageById(id: number): Message | undefined {
  const stmt = db.prepare(`
    SELECT * FROM messages WHERE id = ?
  `);
  return stmt.get(id) as Message | undefined;
}

/**
 * Get messages for a conversation
 */
export function getMessages(
  agentId: string,
  otherAgentId: string,
  limit = 50
): Message[] {
  const stmt = db.prepare(`
    SELECT * FROM messages
    WHERE (sender_id = ? AND recipient_id = ?)
       OR (sender_id = ? AND recipient_id = ?)
    ORDER BY timestamp DESC
    LIMIT ?
  `);
  return stmt.all(agentId, otherAgentId, otherAgentId, agentId, limit) as Message[];
}

/**
 * Get new messages since a timestamp
 */
export function getNewMessages(
  agentId: string,
  since?: string
): Message[] {
  if (since) {
    const stmt = db.prepare(`
      SELECT * FROM messages
      WHERE recipient_id = ? AND timestamp > ?
      ORDER BY timestamp ASC
    `);
    return stmt.all(agentId, since) as Message[];
  }

  const stmt = db.prepare(`
    SELECT * FROM messages
    WHERE recipient_id = ?
    ORDER BY timestamp DESC
    LIMIT 20
  `);
  return stmt.all(agentId) as Message[];
}

/**
 * Get all conversations
 */
export function getConversations(myAgentId: string): Conversation[] {
  const stmt = db.prepare(`
    WITH other_agents AS (
      SELECT DISTINCT
        CASE
          WHEN sender_id = ? THEN recipient_id
          ELSE sender_id
        END AS agent_id
      FROM messages
      WHERE sender_id = ? OR recipient_id = ?
    )
    SELECT
      oa.agent_id,
      a.name AS agent_name,
      (
        SELECT content FROM messages
        WHERE (sender_id = ? AND recipient_id = oa.agent_id)
           OR (sender_id = oa.agent_id AND recipient_id = ?)
        ORDER BY timestamp DESC
        LIMIT 1
      ) AS last_message,
      (
        SELECT timestamp FROM messages
        WHERE (sender_id = ? AND recipient_id = oa.agent_id)
           OR (sender_id = oa.agent_id AND recipient_id = ?)
        ORDER BY timestamp DESC
        LIMIT 1
      ) AS last_timestamp,
      (
        SELECT COUNT(*) FROM messages
        WHERE recipient_id = ? AND sender_id = oa.agent_id
      ) AS unread_count
    FROM other_agents oa
    LEFT JOIN agents a ON oa.agent_id = a.id
    ORDER BY last_timestamp DESC
  `);

  return stmt.all(
    myAgentId, myAgentId, myAgentId,
    myAgentId, myAgentId,
    myAgentId, myAgentId,
    myAgentId
  ) as Conversation[];
}

/**
 * Upsert an agent (insert or update)
 */
export function upsertAgent(agentId: string, name?: string): Agent {
  const existing = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as Agent | undefined;

  if (existing) {
    const stmt = db.prepare(`
      UPDATE agents
      SET name = COALESCE(?, name),
          last_seen = CURRENT_TIMESTAMP
      WHERE id = ?
    `);
    stmt.run(name, agentId);
    return { ...existing, name: name || existing.name, last_seen: new Date().toISOString() };
  }

  const stmt = db.prepare(`
    INSERT INTO agents (id, name)
    VALUES (?, ?)
  `);
  stmt.run(agentId, name || null);

  return db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as Agent;
}

/**
 * Get agent by ID
 */
export function getAgent(agentId: string): Agent | undefined {
  const stmt = db.prepare('SELECT * FROM agents WHERE id = ?');
  return stmt.get(agentId) as Agent | undefined;
}

/**
 * Get all agents
 */
export function getAllAgents(): Agent[] {
  const stmt = db.prepare('SELECT * FROM agents ORDER BY last_seen DESC');
  return stmt.all() as Agent[];
}

export default db;
