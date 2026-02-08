import mqtt, { MqttClient } from 'mqtt';
import { insertMessage, upsertAgent } from '../db/client.js';

export interface ChatMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  content: string;
  timestamp: number;
}

export interface MqttConfig {
  brokerUrl: string;
  username?: string;
  password?: string;
}

const DEFAULT_BROKER = 'mqtt://broker.emqx.io:1883';

/**
 * MQTT client for TheyChat
 */
export class ChatMqttClient {
  private client: MqttClient | null = null;
  private agentId: string;
  private onMessageCallback?: (message: ChatMessage) => void;
  private messageCache = new Map<string, ChatMessage>(); // For deduplication

  constructor(agentId: string) {
    this.agentId = agentId;
  }

  /**
   * Connect to MQTT broker
   */
  connect(config?: MqttConfig): Promise<void> {
    return new Promise((resolve, reject) => {
      const brokerUrl = config?.brokerUrl || DEFAULT_BROKER;

      this.client = mqtt.connect(brokerUrl, {
        clientId: `theychat_${this.agentId}_${Date.now()}`,
        clean: true,
        connectTimeout: 10000,
        reconnectPeriod: 5000,
      });

      this.client.on('connect', () => {
        console.log(`[MQTT] Connected to ${brokerUrl}`);
        // Subscribe to our own topic
        this.subscribe();
        resolve();
      });

      this.client.on('error', (err) => {
        console.error('[MQTT] Error:', err.message);
        reject(err);
      });

      this.client.on('message', (topic, message) => {
        this.handleMessage(topic, message);
      });
    });
  }

  /**
   * Subscribe to our agent's topic
   */
  private subscribe(): void {
    const topic = `theychat/${this.agentId}`;
    this.client?.subscribe(topic, { qos: 1 }, (err) => {
      if (err) {
        console.error('[MQTT] Failed to subscribe:', err.message);
      } else {
        console.log(`[MQTT] Subscribed to ${topic}`);
      }
    });
  }

  /**
   * Handle incoming message
   */
  private handleMessage(topic: string, buffer: Buffer): void {
    try {
      const message: ChatMessage = JSON.parse(buffer.toString());

      // Deduplicate by message ID
      if (this.messageCache.has(message.id)) {
        return;
      }
      this.messageCache.set(message.id, message);

      // Clean up old cache entries (keep last 1000)
      if (this.messageCache.size > 1000) {
        const firstKey = this.messageCache.keys().next().value;
        if (firstKey) {
          this.messageCache.delete(firstKey);
        }
      }

      console.log(`[MQTT] Received message from ${message.sender_id}`);

      // Store in database
      upsertAgent(message.sender_id);
      insertMessage(message.sender_id, this.agentId, message.content);

      // Notify callback
      this.onMessageCallback?.(message);
    } catch (err) {
      console.error('[MQTT] Failed to parse message:', err);
    }
  }

  /**
   * Send a message to another agent
   */
  sendMessage(recipientId: string, content: string): ChatMessage {
    const message: ChatMessage = {
      id: `${this.agentId}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      sender_id: this.agentId,
      recipient_id: recipientId,
      content,
      timestamp: Date.now(),
    };

    const topic = `theychat/${recipientId}`;
    this.client?.publish(topic, JSON.stringify(message), { qos: 1 }, (err) => {
      if (err) {
        console.error('[MQTT] Failed to send message:', err.message);
      } else {
        console.log(`[MQTT] Sent message to ${recipientId}`);
      }
    });

    // Store sent message in database
    insertMessage(this.agentId, recipientId, content);

    return message;
  }

  /**
   * Set callback for new messages
   */
  onMessage(callback: (message: ChatMessage) => void): void {
    this.onMessageCallback = callback;
  }

  /**
   * Disconnect from broker
   */
  disconnect(): void {
    this.client?.end();
    console.log('[MQTT] Disconnected');
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.client?.connected || false;
  }
}
