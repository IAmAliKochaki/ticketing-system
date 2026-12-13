import assert from "node:assert/strict";
import { test } from "node:test";
import { hash } from "argon2";
import request from "supertest";
import { createApp } from "./app.js";
import { createDatabase } from "./database.js";

const databaseUrl = process.env.RAHYAR_TEST_DATABASE_URL;
const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;

test("MySQL sessions enforce CSRF, rotate on login, and end on logout", {
  skip: !databaseUrl || !password ? "requires a seeded test database" : false,
}, async () => {
  const db = createDatabase(databaseUrl!);
  try {
    const app = createApp({
      db,
      secure: false,
      secret: "local-test-session-secret-with-sufficient-length",
      dummyPasswordHash: await hash("test-fixture"),
    });
    const agent = request.agent(app);
    await agent.get("/api/v1/auth/me/").expect(401);
    const csrf = await agent.get("/api/v1/auth/csrf/").expect(200);
    const credentials = { username: "demo-student", password };
    await agent.post("/api/v1/auth/login/").send(credentials).expect(403);
    await agent.post("/api/v1/auth/login/")
      .set("X-CSRF-Token", csrf.body.csrf_token)
      .send({ ...credentials, password: "incorrect" }).expect(401);
    const login = await agent.post("/api/v1/auth/login/")
      .set("X-CSRF-Token", csrf.body.csrf_token).send(credentials).expect(200);
    assert.equal(login.body.username, credentials.username);
    assert.equal(login.body.passwordHash, undefined);
    assert.notEqual(login.headers["set-cookie"][0].split(";")[0], csrf.headers["set-cookie"][0].split(";")[0]);
    const me = await agent.get("/api/v1/auth/me/").expect(200);
    assert.equal(me.body.role, "STUDENT");
    const fresh = await agent.get("/api/v1/auth/csrf/").expect(200);
    assert.notEqual(fresh.body.csrf_token, csrf.body.csrf_token);
    await agent.post("/api/v1/auth/logout/").set("X-CSRF-Token", csrf.body.csrf_token).expect(403);
    await agent.post("/api/v1/auth/logout/").set("X-CSRF-Token", fresh.body.csrf_token).expect(204);
    await agent.get("/api/v1/auth/me/").expect(401);
    await request(app).get("/api/v1/auth/me/")
      .set("Cookie", login.headers["set-cookie"][0].split(";")[0]).expect(401);
  } finally {
    await db.$disconnect();
  }
});
