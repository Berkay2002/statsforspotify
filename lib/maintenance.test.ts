import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { blocksMaintenanceRequest } from "./maintenance";

describe("database maintenance request gate", () => {
  test("blocks snapshot, account and other API mutations", () => {
    for (const path of ["/api/snapshot", "/api/user/delete-data", "/api/user/delete-account", "/api/friends/follow"]) {
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        assert.equal(blocksMaintenanceRequest(path, method), true);
      }
    }
  });
  test("keeps read requests and authentication callbacks available", () => {
    assert.equal(blocksMaintenanceRequest("/api/rankings/history", "GET"), false);
    assert.equal(blocksMaintenanceRequest("/auth/callback", "GET"), false);
    assert.equal(blocksMaintenanceRequest("/dashboard", "GET"), false);
    assert.equal(blocksMaintenanceRequest("/api/snapshot", "OPTIONS"), false);
  });
});
