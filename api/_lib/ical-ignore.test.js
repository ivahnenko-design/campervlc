import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIcs } from "./availability.js";

const ev = (uid, from, to) => `BEGIN:VEVENT\nSUMMARY:x\nDTSTART;VALUE=DATE:${from}\nDTEND;VALUE=DATE:${to}\nUID:${uid}\nEND:VEVENT`;

test("ignored Yescapa events: skips the owner's stale 'Uso personal' block but keeps other events", () => {
    const ics = ["BEGIN:VCALENDAR", ev("38413048@www.yescapa.es", "20261224", "20270102"), ev("1@www.yescapa.es", "20261220", "20261222"), "END:VCALENDAR"].join("\n");
    assert.deepEqual([...parseIcs(ics)].sort(), ["2026-12-20", "2026-12-21"]);
});
