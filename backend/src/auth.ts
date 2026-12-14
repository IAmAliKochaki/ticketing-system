import { randomBytes, timingSafeEqual } from "node:crypto";
import { verify } from "argon2";
import { Router, type Request, type RequestHandler } from "express";
import session from "express-session";
import { z } from "zod";
import type { PrismaClient } from "./generated/prisma/client.js";
import { MySqlSessionStore, sessionLifetime } from "./session-store.js";

declare module "express-session" {
  interface SessionData {
    accountId?: number;
    csrfToken?: string;
  }
}

const credentials = z.object({
  username: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(256),
});
const cookieName = "rahyar.sid";
const accountFields = { id: true, username: true, role: true, departmentId: true, isActive: true } as const;

export interface AuthOptions {
  db: PrismaClient;
  secret: string;
  secure: boolean;
  dummyPasswordHash: string;
}

export const csrf: RequestHandler = (req, res, next) => {
  const expected = req.session.csrfToken;
  const supplied = req.get("X-CSRF-Token");
  if (!expected || !supplied || !/^[a-f0-9]{64}$/.test(supplied)
    || !timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(supplied, "hex"))) {
    res.status(403).json({ code: "invalid_csrf", detail: "اعتبار درخواست منقضی شده است." });
    return;
  }
  next();
};

function regenerate(req: Request) {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((error: unknown) => error ? reject(error) : resolve());
  });
}

function destroy(req: Request) {
  return new Promise<void>((resolve, reject) => {
    req.session.destroy((error: unknown) => error ? reject(error) : resolve());
  });
}

function publicAccount(account: { id: number; username: string; role: string; departmentId: number | null }) {
  return { id: account.id, username: account.username, role: account.role, department_id: account.departmentId };
}

function sessionCookie(secure: boolean) {
  return { httpOnly: true, sameSite: "lax" as const, secure, path: "/" };
}

export function sessionMiddleware({ db, secure, secret }: AuthOptions) {
  return session({
    name: cookieName,
    secret,
    store: new MySqlSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: { ...sessionCookie(secure), maxAge: sessionLifetime },
  });
}

export async function activeAccount(db: PrismaClient, req: Request) {
  const id = req.session.accountId;
  return id ? db.account.findFirst({ where: { id, isActive: true }, select: accountFields }) : null;
}

export function authRouter({ db, secure, dummyPasswordHash }: AuthOptions) {
  const router = Router();
  const cookie = sessionCookie(secure);

  router.get("/csrf/", (req, res) => {
    req.session.csrfToken ??= randomBytes(32).toString("hex");
    res.json({ csrf_token: req.session.csrfToken });
  });

  router.post("/login/", csrf, async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ code: "invalid_input", detail: "شناسه و رمز عبور را بررسی کنید." });
      return;
    }
    const account = await db.account.findUnique({
      where: { username: input.data.username },
      select: { ...accountFields, passwordHash: true },
    });
    const correct = await verify(account?.passwordHash ?? dummyPasswordHash, input.data.password);
    if (!account?.isActive || !correct) {
      res.status(401).json({ code: "invalid_credentials", detail: "شناسه یا رمز عبور درست نیست." });
      return;
    }

    await regenerate(req);
    req.session.accountId = account.id;
    res.json(publicAccount(account));
  });

  router.get("/me/", async (req, res) => {
    const id = req.session.accountId;
    const account = await activeAccount(db, req);

    if (!account?.isActive) {
      if (id) {
        await destroy(req);
        res.clearCookie(cookieName, cookie);
      }
      res.status(401).json({ code: "unauthenticated", detail: "لطفاً وارد شوید." });
      return;
    }
    res.json(publicAccount(account));
  });

  router.post("/logout/", (req, res, next) => {
    if (!req.session.accountId) {
      res.status(401).json({ code: "unauthenticated", detail: "لطفاً وارد شوید." });
      return;
    }
    next();
  }, csrf, async (req, res) => {
    await destroy(req);
    res.clearCookie(cookieName, cookie);
    res.status(204).end();
  });

  return router;
}
