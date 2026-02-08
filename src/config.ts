import crypto from 'node:crypto';
import os from 'node:os';

/**
 * Generate a unique Agent ID based on machine characteristics
 */
export function generateAgentId(): string {
  const hostname = os.hostname();
  // Get a stable machine identifier
  const cpus = os.cpus();
  const machineId = cpus.length > 0 ? cpus[0].model : 'unknown';

  const hash = crypto
    .createHash('sha256')
    .update(hostname + machineId)
    .digest('hex')
    .slice(0, 16);

  return `agent_${hash}`;
}

/**
 * Get the data directory for storing chat history
 */
export function getDataDir(): string {
  const homeDir = os.homedir();
  return `${homeDir}/.theychat`;
}

/**
 * Get the database path
 */
export function getDbPath(): string {
  return `${getDataDir()}/messages.db`;
}
