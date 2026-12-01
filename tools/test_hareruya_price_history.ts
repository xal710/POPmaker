import assert from "node:assert/strict";

import {
  applyHareruyaPriceSnapshot,
  dueHareruyaPriceSlot,
  emptyHareruyaPriceHistoryStore,
  seedHareruyaPriceSnapshot,
} from "../server/hareruyaPriceHistory";

const empty = emptyHareruyaPriceHistoryStore();

assert.equal(dueHareruyaPriceSlot(empty.completedSlots, new Date("2026-12-02T02:59:00.000Z")), null);
assert.equal(dueHareruyaPriceSlot(empty.completedSlots, new Date("2026-12-02T03:00:00.000Z")), "12:00");
assert.equal(dueHareruyaPriceSlot(empty.completedSlots, new Date("2026-12-02T08:59:00.000Z")), "12:00");
assert.equal(
  dueHareruyaPriceSlot({ "2026-12-02": ["12:00"] }, new Date("2026-12-02T06:00:00.000Z")),
  null,
);
assert.equal(dueHareruyaPriceSlot(empty.completedSlots, new Date("2026-12-02T09:00:00.000Z")), "18:00");
assert.equal(
  dueHareruyaPriceSlot({ "2026-12-02": ["18:00"] }, new Date("2026-12-02T12:00:00.000Z")),
  null,
);
assert.equal(dueHareruyaPriceSlot({ "2026-12-02": ["12:00", "18:00"] }, new Date("2026-12-03T03:00:00.000Z")), "12:00");
assert.equal(dueHareruyaPriceSlot(empty.completedSlots, new Date("2026-12-02T10:00:00.000Z")), "18:00");

const seeded = seedHareruyaPriceSnapshot(empty, [
  { id: 1, buyPrice: 1000, sellPrice: 3000 },
  { id: 2, buyPrice: 500, sellPrice: 800 },
]);
assert.equal(Object.keys(seeded.changes).length, 0);
assert.deepEqual(seeded.snapshot["1"], [1000, 3000]);
assert.equal(seedHareruyaPriceSnapshot(seeded, [{ id: 1, buyPrice: 1, sellPrice: 1 }]), seeded);

const noon = applyHareruyaPriceSnapshot(
  seeded,
  [
    { id: 1, buyPrice: 1200, sellPrice: 3000 },
    { id: 2, buyPrice: 500, sellPrice: 800 },
    { id: 3, buyPrice: 50, sellPrice: 100 },
  ],
  { at: "2026-12-02T03:10:00.000Z", slot: "12:00", dateKey: "2026-12-02" },
);
assert.equal(noon.changedCount, 1);
assert.equal(noon.store.changes["1"]?.length, 1);
assert.equal(noon.store.changes["1"]?.[0]?.prevBuy, 1000);
assert.equal(noon.store.changes["1"]?.[0]?.buy, 1200);
assert.equal(noon.store.changes["1"]?.[0]?.sell, 3000);
assert.equal(noon.store.changes["3"], undefined);
assert.deepEqual(noon.store.snapshot["3"], [50, 100]);
assert.deepEqual(noon.store.completedSlots["2026-12-02"], ["12:00"]);
assert.equal(noon.store.lastSlot, "12:00");

const again = applyHareruyaPriceSnapshot(
  noon.store,
  [
    { id: 1, buyPrice: 1200, sellPrice: 2800 },
    { id: 2, buyPrice: 500, sellPrice: 800 },
  ],
  { at: "2026-12-02T09:05:00.000Z", slot: "18:00", dateKey: "2026-12-02" },
);
assert.equal(again.changedCount, 1);
assert.equal(again.store.changes["1"]?.length, 2);
assert.equal(again.store.changes["1"]?.[1]?.prevSell, 3000);
assert.equal(again.store.changes["1"]?.[1]?.sell, 2800);
assert.equal(again.store.changes["1"]?.[1]?.buy, 1200);
assert.deepEqual(again.store.completedSlots["2026-12-02"], ["12:00", "18:00"]);

const firstSeen = applyHareruyaPriceSnapshot(
  empty,
  [{ id: 9, buyPrice: 100, sellPrice: 200 }],
  { at: "2026-12-02T03:00:00.000Z", slot: "12:00", dateKey: "2026-12-02" },
);
assert.equal(firstSeen.changedCount, 0);
assert.deepEqual(firstSeen.store.snapshot["9"], [100, 200]);

console.log("OK hareruya price history");
