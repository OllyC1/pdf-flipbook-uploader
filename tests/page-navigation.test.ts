import test from "node:test";
import assert from "node:assert/strict";
import { clampPage, hashForPage, pageFromHash } from "../src/lib/page-navigation.ts";

test("clamps navigation to the document bounds", () => {
  assert.equal(clampPage(-4, 23), 1);
  assert.equal(clampPage(10, 23), 10);
  assert.equal(clampPage(99, 23), 23);
});

test("reads page deep links and rejects unrelated hashes", () => {
  assert.equal(pageFromHash("#page-10", 23), 10);
  assert.equal(pageFromHash("#page-999", 23), 23);
  assert.equal(pageFromHash("#section", 23, 4), 4);
});

test("creates stable page hashes", () => {
  assert.equal(hashForPage(23), "#page-23");
  assert.equal(hashForPage(0), "#page-1");
});
