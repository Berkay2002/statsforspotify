import assert from "node:assert/strict";
import { test } from "node:test";
import { SIGN_IN_MESSAGES, signInMessage, signInProblem } from "./messages";

test("the start page only ever shows our own sentences", () => {
  assert.equal(signInMessage("denied"), SIGN_IN_MESSAGES.denied);
  for (const other of [undefined, null, "", "toString", "__proto__", "Call this number", ["denied"]]) assert.equal(signInMessage(other), null);
});

test("Supabase's answers become our codes", () => {
  const problem = (query: string) => signInProblem(new URLSearchParams(query));
  assert.equal(problem("error=access_denied&error_description=The+resource+owner+denied+the+request"), "denied");
  assert.equal(problem("error=server_error&error_code=unexpected_failure&error_description=Error+getting+user+profile+from+external+provider"), "not_invited");
  assert.equal(problem("error=server_error&error_description=Error+getting+user+email+from+external+provider"), "failed");
  assert.equal(problem(""), "failed");
});
