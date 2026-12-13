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
