import test from "node:test";
import assert from "node:assert/strict";
import { productRef, bookRef, parseRef, cleanRefs, sharePath, readShare, toggleRef } from "../src/utils/sharedSamplebook.mjs";
test("only public reference IDs are encoded; all price/customer fields excluded", () => {
  const refs = [productRef({ product_id: 123, id: "slug", price: 20000, customer: "private" }), bookRef({ id: "lx-book", price: 700 })];
  const path = sharePath(refs);
  assert.equal(path, "/shared-samplebook?item=p%3A123&item=b%3Alx-book");
  assert.deepEqual(readShare(new URL(path, "https://dkfloor.co.kr").search).refs, refs);
});
test("malformed entries, duplicates, injected text and overflow rejected", () => {
  assert.equal(parseRef("p:../../admin"), null);
  assert.equal(parseRef("b:https://evil.example"), null);
  assert.equal(parseRef("p:<script>"), null);
  assert.deepEqual(cleanRefs(["p:1", "p:1", "b:한글-2026", "p:price=5"]), ["p:1", "b:한글-2026"]);
  assert.equal(cleanRefs(Array.from({length: 20}, (_, i) => "p:" + i)).length, 12);
  assert.equal(toggleRef(Array.from({length:12}, (_, i) => "p:" + i), "p:30").length, 12);
  assert.deepEqual(toggleRef(["p:1"], "p:1"), []);
});
test("draft and recipient response modes are distinct", () => {
  assert.equal(readShare("").isShared, false);
  assert.equal(readShare("?item=bad").isShared, true);
  const path = sharePath(["p:101"], true);
  assert.deepEqual(readShare(new URL(path, "https://dkfloor.co.kr").search), { refs:["p:101"], picked:true, isShared:true });
});
