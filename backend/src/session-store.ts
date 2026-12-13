import session, { type SessionData } from "express-session";
import type { PrismaClient } from "./generated/prisma/client.js";

type Callback = (error?: unknown) => void;

export const sessionLifetime = 8 * 60 * 60 * 1000;

export class MySqlSessionStore extends session.Store {
  constructor(private readonly db: PrismaClient) {
    super();
  }

  override get(id: string, callback: (error: unknown, value?: SessionData | null) => void) {
    this.db.loginSession.findUnique({ where: { id } })
      .then((row) => row && row.expiresAt > new Date() ? JSON.parse(row.data) as SessionData : null)
      .then((value) => callback(null, value), (error: unknown) => callback(error));
  }

  override set(id: string, value: SessionData, callback?: Callback) {
    const data = JSON.stringify(value);
    const expiresAt = new Date(value.cookie.expires ?? Date.now() + sessionLifetime);

    this.db.loginSession.upsert({ where: { id }, create: { id, data, expiresAt }, update: { data, expiresAt } })
      .then(() => callback?.(), (error: unknown) => callback?.(error));
  }

  override destroy(id: string, callback?: Callback) {
    this.db.loginSession.deleteMany({ where: { id } })
      .then(() => callback?.(), (error: unknown) => callback?.(error));
  }

  override touch(id: string, value: SessionData, callback?: Callback) {
    const expiresAt = new Date(value.cookie.expires ?? Date.now() + sessionLifetime);

    this.db.loginSession.updateMany({ where: { id, expiresAt: { gt: new Date() } }, data: { expiresAt } })
      .then(() => callback?.(), (error: unknown) => callback?.(error));
  }
}
