import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { createApp } from "./app.js";

test("the API reports process health", async () => {
  const response = await request(createApp()).get("/api/v1/health/").expect(200);
  assert.deepEqual(response.body, { status: "ok" });
});

test("unknown API routes return a JSON 404", async () => {
  const response = await request(createApp()).get("/api/v1/missing/").expect(404);
  assert.equal(response.body.code, "not_found");
});

test("the API exposes Swagger UI and the canonical OpenAPI document", async () => {
  const app = createApp();
  const ui = await request(app).get("/api/docs/").expect(200);
  assert.match(ui.text, /RahYar API/);
  const init = await request(app).get("/api/docs/swagger-ui-init.js").expect(200);
  assert.match(init.text, /\/api\/openapi\.yaml/);
  const spec = await request(app).get("/api/openapi.yaml").expect(200);
  assert.match(spec.headers["content-type"], /yaml/);
  assert.match(spec.text, /^openapi: 3\.1\.0/m);
});
