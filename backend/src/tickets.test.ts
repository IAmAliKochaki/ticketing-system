import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { hash } from "argon2";
import request from "supertest";
import { createApp } from "./app.js";
import { createDatabase } from "./database.js";

const databaseUrl = process.env.RAHYAR_TEST_DATABASE_URL;
const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;

test("students can register and read their own tickets, with active categories and CSRF", {
  skip: !databaseUrl || !password ? "requires a seeded test database" : false,
}, async () => {
  const db = createDatabase(databaseUrl!);
  const title = `خطای ثبت‌نام ${randomUUID()}`;
  let inactiveCategoryId: number | undefined;
  try {
    const app = createApp({
      db,
      secure: false,
      secret: "local-test-session-secret-with-sufficient-length",
      dummyPasswordHash: await hash("test-fixture"),
    });

    async function login(username: string) {
      const agent = request.agent(app);
      const initial = await agent.get("/api/v1/auth/csrf/").expect(200);
      const account = await agent.post("/api/v1/auth/login/")
        .set("X-CSRF-Token", initial.body.csrf_token).send({ username, password }).expect(200);
      const fresh = await agent.get("/api/v1/auth/csrf/").expect(200);
      return { agent, id: account.body.id as number, token: fresh.body.csrf_token as string };
    }

    await request(app).get("/api/v1/tickets/").expect(401);
    const owner = await login("demo-student");
    const other = await login("demo-student-2");
    const category = await db.category.findFirstOrThrow({
      where: { isActive: true, department: { name: "آموزش آزمایشی", isActive: true } },
    });
    const inactive = await db.category.create({
      data: { name: title, departmentId: category.departmentId, isActive: false },
    });
    inactiveCategoryId = inactive.id;
    const categories = await owner.agent.get("/api/v1/categories/").expect(200);
    assert.ok(categories.body.some((item: { id: number }) => item.id === category.id));
    assert.ok(!categories.body.some((item: { id: number }) => item.id === inactive.id));

    const input = { title, description: "امکان ثبت‌نام ندارم.", category_id: category.id };
    await owner.agent.post("/api/v1/tickets/").send(input).expect(403);
    const rejected = await owner.agent.post("/api/v1/tickets/")
      .set("X-CSRF-Token", owner.token).send({ ...input, title: " " }).expect(400);
    assert.ok(rejected.body.fields.title);
    await owner.agent.post("/api/v1/tickets/")
      .set("X-CSRF-Token", owner.token).send({ ...input, category_id: inactive.id }).expect(400);
    await owner.agent.post("/api/v1/tickets/")
      .set("X-CSRF-Token", owner.token).send({ ...input, creatorId: other.id, status: "CLOSED" }).expect(400);

    const created = await owner.agent.post("/api/v1/tickets/")
      .set("X-CSRF-Token", owner.token).send(input).expect(201);
    assert.equal(created.body.status, "OPEN");
    assert.equal(created.body.title, title);
    const location = created.headers.location;
    const stored = await db.ticket.findUniqueOrThrow({ where: { publicId: created.body.public_id } });
    assert.equal(stored.creatorId, owner.id);
    assert.equal(stored.departmentId, category.departmentId);
    assert.equal(await db.ticket.count({ where: { title } }), 1);

    const detail = await owner.agent.get(location).expect(200);
    assert.match(detail.headers["cache-control"], /no-store/);
    assert.equal(detail.body.description, input.description);
    const list = await owner.agent.get("/api/v1/tickets/?page=1").expect(200);
    assert.ok(list.body.items.some((ticket: { public_id: string }) => ticket.public_id === stored.publicId));
    await owner.agent.get("/api/v1/tickets/?page=0").expect(400);
    const forbiddenDetail = await other.agent.get(location).expect(404);
    const missing = await other.agent.get(`/api/v1/tickets/${randomUUID()}/`).expect(404);
    assert.deepEqual(forbiddenDetail.body, missing.body);
    const otherList = await other.agent.get("/api/v1/tickets/").expect(200);
    assert.ok(!otherList.body.items.some((ticket: { public_id: string }) => ticket.public_id === stored.publicId));
  } finally {
    await db.ticketEvent.deleteMany({ where: { ticket: { title } } });
    await db.ticket.deleteMany({ where: { title } });
    if (inactiveCategoryId) await db.category.deleteMany({ where: { id: inactiveCategoryId } });
    await db.$disconnect();
  }
});
