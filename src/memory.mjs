// The rules the animation must obey. The 3D scene reads its numbers from here,
// so the picture cannot show an address the maths disagrees with.
// Model: 16-bit addresses, 4 KB pages (12 offset bits), as simplified for teaching.

export const OFFSET_BITS = 12;
export const ADDRESS_BITS = 16;

export function split(address) {
  if (!Number.isInteger(address) || address < 0 || address >= 2 ** ADDRESS_BITS) {
    throw new RangeError(`Address must be a ${ADDRESS_BITS}-bit number`);
  }
  return { page: address >>> OFFSET_BITS, offset: address & (2 ** OFFSET_BITS - 1) };
}

export const join = (frame, offset) => (frame << OFFSET_BITS) | offset;

// tlb: array of { page, frame }. A miss returns hit: false. A miss is NOT a page
// fault: it only means the translation is not cached, so the page table is next.
export function lookup(tlb, address) {
  const { page, offset } = split(address);
  const slot = tlb.findIndex((e) => e.page === page);
  if (slot === -1) return { hit: false, page, offset };
  const { frame } = tlb[slot];
  return { hit: true, page, offset, slot, frame, physical: join(frame, offset) };
}

export const hex = (n, digits) => n.toString(16).toUpperCase().padStart(digits, "0");

// The example used in the lesson.
export const EXAMPLE = {
  address: 0x2a7c,
  tlb: [
    { page: 7, frame: 1 },
    { page: 4, frame: 0xb },
    { page: 2, frame: 5 },
    { page: 9, frame: 3 },
  ],
};

// ---- The full lesson: hit, miss, page fault ----
// Order of steps follows OSTEP chapter 21, figures 21.2 and 21.3, for a
// hardware-managed TLB. Simplified: a memory frame and a TLB slot are always
// free, so nothing is evicted, and every access is to a valid, permitted page.

export const LESSON = {
  hit: 0x2a7c,
  miss: 0x8a7c,
  fault: 0xea7c,
  tlb: EXAMPLE.tlb,
  pageTable: {
    0x2: { present: true, frame: 0x5 },
    0x4: { present: true, frame: 0xb },
    0x7: { present: true, frame: 0x1 },
    0x8: { present: true, frame: 0x6 },
    0x9: { present: true, frame: 0x3 },
    0xe: { present: false },
  },
  freeFrames: [0xd],
};

export const newMachine = (l = LESSON) => ({
  tlb: structuredClone(l.tlb),
  pageTable: structuredClone(l.pageTable),
  freeFrames: [...l.freeFrames],
});

// Returns the steps of one memory access and updates the machine.
export function access(machine, address) {
  const steps = [];
  for (;;) {
    const r = lookup(machine.tlb, address);
    if (r.hit) return { steps: [...steps, "tlb-hit"], physical: r.physical };
    steps.push("tlb-miss", "read-page-table");
    const entry = machine.pageTable[r.page];
    if (!entry) throw new Error("Invalid page: outside this lesson");
    if (entry.present) {
      machine.tlb.push({ page: r.page, frame: entry.frame });
      steps.push("update-tlb", "retry");
    } else {
      const frame = machine.freeFrames.shift();
      if (frame === undefined) throw new Error("Memory is full: outside this lesson");
      steps.push("page-fault", "load-from-disk", "update-page-table", "retry");
      machine.pageTable[r.page] = { present: true, frame };
    }
  }
}
