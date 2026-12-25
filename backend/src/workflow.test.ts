import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { hash } from "argon2";
import request from "supertest";
import { createApp } from "./app.js";
import { createDatabase } from "./database.js";

const url = process.env.RAHYAR_TEST_DATABASE_URL;
const password = process.env.RAHYAR_TEST_DEMO_PASSWORD;

test("workflow enforces department scope, exclusive claims and the student resolution cycle", {
  skip: !url || !password ? "requires seeded isolated MySQL" : false,
}, async () => {
  const db = createDatabase(url!);
  const title = "workflow-" + randomUUID();
  try {
    const app = createApp({ db, secure: false, secret: "test-secret-at-least-thirty-two-characters", dummyPasswordHash: await hash("dummy") });
    async function login(username: string) {
      const agent = request.agent(app);
      const initial = await agent.get("/api/v1/auth/csrf/").expect(200);
      await agent.post("/api/v1/auth/login/").set("X-CSRF-Token", initial.body.csrf_token).send({ username, password }).expect(200);
      const csrf = await agent.get("/api/v1/auth/csrf/").expect(200);
      return { agent, token: csrf.body.csrf_token as string };
    }
    const [student, other, first, second, outside, admin] = await Promise.all(
      ["demo-student", "demo-student-2", "demo-agent", "demo-agent-2", "demo-it", "demo-admin"].map(login)
    );
    const categories = await student.agent.get("/api/v1/categories/").expect(200);
    const category = categories.body.find((c: { name: string }) => c.name.includes("ثبت"));
    assert.ok(category);
    const created = await student.agent.post("/api/v1/tickets/").set("X-CSRF-Token", student.token)
      .send({ title, description: "شرح آزمایشی", category_id: category.id, priority: "HIGH",
        attachment: { name: "test.pdf", type: "application/pdf", data: Buffer.from("%PDF-1.7 test").toString("base64") } }).expect(201);
    const path = "/api/v1/workflow/tickets/" + created.body.public_id + "/";
    const act = (who: typeof student, action: string, extra = {}) => who.agent.post(path + "actions/")
      .set("X-CSRF-Token", who.token).send({ action, ...extra });
    const attachment = await student.agent.get(path + "attachment/").expect(200);
    assert.equal(attachment.body.toString(), "%PDF-1.7 test");
    await other.agent.get(path + "attachment/").expect(404);
    await other.agent.get(path).expect(404);
    await outside.agent.get(path).expect(404);
    const claims = await Promise.all([act(first, "claim"), act(second, "claim")]);
    assert.deepEqual(claims.map(r => r.status).sort(), [200, 409]);
    const winner = claims[0].status === 200 ? first : second;
    const loser = winner === first ? second : first;
    await act(loser, "resolve").expect(403);
    await act(winner, "wait").expect(200);
    await act(student, "message", { body: "اطلاعات تکمیلی" }).expect(200);
    assert.equal((await student.agent.get(path).expect(200)).body.status, "IN_PROGRESS");
    await act(winner, "resolve").expect(200);
    await act(student, "close").expect(200);
    await act(student, "message", { body: "late" }).expect(409);
    await act(admin, "assign", { department_id: 1 }).expect(409);
    const catalogPath = "/api/v1/workflow/admin/catalog/";
    await student.agent.get(catalogPath).expect(403);
    const catalog = (await admin.agent.get(catalogPath).expect(200)).body;
    const target = catalog.departments.find((d: { name: string }) => d.name.includes("فناوری"));
    assert.ok(target);
    const created2 = await student.agent.post("/api/v1/tickets/").set("X-CSRF-Token", student.token)
      .send({ title, description: "ارجاع آزمایشی", category_id: category.id }).expect(201);
    const path2 = "/api/v1/workflow/tickets/" + created2.body.public_id + "/";
    await first.agent.post(path2 + "actions/").set("X-CSRF-Token", first.token).send({ action: "claim" }).expect(200);
    await admin.agent.post(path2 + "actions/").set("X-CSRF-Token", admin.token)
      .send({ action: "assign", department_id: target.id }).expect(200);
    await first.agent.get(path2).expect(404);
    const transferred = (await outside.agent.get(path2).expect(200)).body;
    assert.equal(transferred.assigneeId, null);
    assert.equal(transferred.status, "OPEN");
    assert.equal(transferred.department.id, target.id);
    assert.ok(transferred.events.some((e: { kind: string }) => e.kind === "assign"));
    await student.agent.get(path2).expect(200);
    const invalid = { kind: "department", name: target.name, active: true };
    await admin.agent.post(catalogPath).set("X-CSRF-Token", admin.token).send(invalid).expect(409);
    await outside.agent.post(catalogPath).set("X-CSRF-Token", outside.token).send(invalid).expect(403);
    await admin.agent.post(catalogPath).set("X-CSRF-Token", admin.token)
      .send({ ...invalid, id: target.id, active: false }).expect(409);

  } finally {
    await db.ticketMessage.deleteMany({ where: { ticket: { title } } });
    await db.ticketEvent.deleteMany({ where: { ticket: { title } } });
    await db.ticket.deleteMany({ where: { title } });
    await db.$disconnect();
  }
});
