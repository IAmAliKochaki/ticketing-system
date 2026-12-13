import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hash } from "argon2";
import { createApp } from "./app.js";
import { createDatabase } from "./database.js";

const port = Number(process.env.PORT ?? "3000");
const host = process.env.HOST ?? "127.0.0.1";
const { DATABASE_URL, SESSION_SECRET, NODE_ENV } = process.env;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

if (!DATABASE_URL || !SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error("DATABASE_URL and SESSION_SECRET (32 characters or more) are required");
}

const db = createDatabase(DATABASE_URL);
const dummyPasswordHash = await hash(randomBytes(32));

createApp({ db, dummyPasswordHash, secret: SESSION_SECRET, secure: NODE_ENV === "production" })
  .listen(port, host, () => {
    console.log(`RahYar API listening on http://${host}:${port}`);
  });
