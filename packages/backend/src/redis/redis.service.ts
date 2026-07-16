import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface SessionUser {
  id: string;
  email: string;
  role: string;
  name: string;
  mustChangePassword: boolean;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL') || 'redis://localhost:6380';
    this.client = new Redis(redisUrl);
  }

  onModuleDestroy() {
    this.client.disconnect();
  }

  getClient(): Redis {
    return this.client;
  }

  async setSession(sessionToken: string, user: SessionUser, ttlSeconds = 7200): Promise<void> {
    const sessionKey = `session:${sessionToken}`;
    const userSessionKey = `user:session:${user.id}`;

    // Store session info
    await this.client.set(sessionKey, JSON.stringify(user), 'EX', ttlSeconds);
    // Store active session token mapping for user
    await this.client.set(userSessionKey, sessionToken, 'EX', ttlSeconds);
  }

  async getSession(sessionToken: string): Promise<SessionUser | null> {
    const sessionKey = `session:${sessionToken}`;
    const data = await this.client.get(sessionKey);
    return data ? JSON.parse(data) : null;
  }

  /** Updates fields on an already-stored session without changing its remaining TTL. */
  async patchSession(sessionToken: string, patch: Partial<SessionUser>): Promise<void> {
    const sessionKey = `session:${sessionToken}`;
    const ttl = await this.client.ttl(sessionKey);
    const current = await this.getSession(sessionToken);
    if (!current || ttl <= 0) {
      return;
    }
    await this.client.set(sessionKey, JSON.stringify({ ...current, ...patch }), 'EX', ttl);
  }

  /**
   * Slides the session's TTL forward on activity so an actively-used session
   * doesn't get cut off mid-use at the fixed 2h mark. Both keys must be
   * extended together — if user:session:<id> expired first, a later login's
   * invalidateUserSessions() couldn't find this token to kill it, silently
   * breaking the single-session guarantee.
   */
  async touchSession(sessionToken: string, ttlSeconds = 7200): Promise<void> {
    const session = await this.getSession(sessionToken);
    if (!session) {
      return;
    }
    await this.client.expire(`session:${sessionToken}`, ttlSeconds);
    await this.client.expire(`user:session:${session.id}`, ttlSeconds);
  }

  async deleteSession(sessionToken: string): Promise<void> {
    const sessionKey = `session:${sessionToken}`;
    const session = await this.getSession(sessionToken);
    
    if (session) {
      const userSessionKey = `user:session:${session.id}`;
      await this.client.del(sessionKey, userSessionKey);
    } else {
      await this.client.del(sessionKey);
    }
  }

  async getUserActiveSessionToken(userId: string): Promise<string | null> {
    const userSessionKey = `user:session:${userId}`;
    return this.client.get(userSessionKey);
  }

  async invalidateUserSessions(userId: string): Promise<void> {
    const activeToken = await this.getUserActiveSessionToken(userId);
    if (activeToken) {
      await this.client.del(`session:${activeToken}`);
      await this.client.del(`user:session:${userId}`);
    }
  }

  async publish(channel: string, message: any): Promise<number> {
    const msgStr = typeof message === 'string' ? message : JSON.stringify(message);
    return this.client.publish(channel, msgStr);
  }
}
