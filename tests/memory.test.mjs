import test from "node:test";
import assert from "node:assert/strict";
import { split, join, lookup, hex, EXAMPLE } from "../src/memory.mjs";

test("0x2A7C splits into page 2 and offset A7C", () => {
  assert.deepEqual(split(0x2a7c), { page: 2, offset: 0xa7c });
});

test("the lesson example is a hit that gives 0x5A7C", () => {
  const r = lookup(EXAMPLE.tlb, EXAMPLE.address);
  assert.equal(r.hit, true);
  assert.equal(hex(r.physical, 4), "5A7C");
});

test("translation never changes the offset", () => {
  for (let a = 0; a < 2 ** 16; a += 37) {
    const { offset } = split(a);
    assert.equal(split(join(5, offset)).offset, offset);
  }
});

test("a page missing from the TLB is a miss and gives no physical address", () => {
  const r = lookup(EXAMPLE.tlb, 0x3a7c);
  assert.equal(r.hit, false);
  assert.equal(r.physical, undefined);
});

test("addresses outside 16 bits are rejected", () => {
  assert.throws(() => split(0x10000), RangeError);
  assert.throws(() => split(-1), RangeError);
});

test("the example TLB has no duplicate pages or frames", () => {
  for (const k of ["page", "frame"]) {
    assert.equal(new Set(EXAMPLE.tlb.map((e) => e[k])).size, EXAMPLE.tlb.length);
  }
});
