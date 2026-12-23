// Team inbox for branch staff (20261225000000): the pieces the phone and server share. The database rules have
// their own checks in supabase/tests/team_inbox.sql (run on a local copy only).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canTakeOver, fillQuickReply, fromPhLocal, hoursFromForm, matchQuickReplies, minutesUntilTakeOver, teamError, toPhLocal } from "../lib/team-labels.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const NOW = Date.parse("2026-12-23T10:00:00Z");
const ago = (min) => new Date(NOW - min * 60000).toISOString();

test("one person at a time: agents wait 15 quiet minutes, managers and owners take over any time", () => {
  const s = { assigned_to: "ana", assigned_at: ago(30), last_staff_reply_at: ago(5) };
  assert.equal(canTakeOver("agent", s, "ben", NOW), false);
  assert.equal(minutesUntilTakeOver(s, NOW), 10);
  assert.equal(canTakeOver("agent", { ...s, last_staff_reply_at: ago(16) }, "ben", NOW), true);
  assert.equal(canTakeOver("manager", s, "mila", NOW), true);
  assert.equal(canTakeOver("owner", s, "oscar", NOW), true);
  assert.equal(canTakeOver("agent", s, "ana", NOW), true, "your own chat");
  assert.equal(canTakeOver("agent", undefined, "ben", NOW), true, "nobody handles it");
  assert.equal(canTakeOver(null, undefined, "x", NOW), false, "not on the team");
});

test("quick replies: /word shows matches; {name} becomes the customer's first name", () => {
  const list = [{ shortcut: "price" }, { shortcut: "pickup" }, { shortcut: "hours" }];
  assert.deepEqual(matchQuickReplies("/p", list).map((r) => r.shortcut), ["price", "pickup"]);
  assert.deepEqual(matchQuickReplies("/", list).length, 3);
  assert.deepEqual(matchQuickReplies("price /p", list), [], "only when the box starts with /");
  assert.equal(fillQuickReply("Hi {name}! Box is ₱18.", "Carlo"), "Hi Carlo! Box is ₱18.");
  assert.equal(fillQuickReply("Hi {name}!", null), "Hi po!");
});

test("hours form keeps only real opening times; closed days are left out", () => {
  const f = { mon_open: "08:00", mon_close: "17:00", tue_open: "09:00", tue_close: "08:00", sun_closed: "on", sun_open: "08:00", sun_close: "12:00", wed_open: "8am" };
  assert.deepEqual(hoursFromForm((k) => f[k] ?? null), { mon: { open: "08:00", close: "17:00" } });
});

test("follow-up times are Philippine time", () => {
  assert.equal(fromPhLocal("2026-12-24T09:30"), "2026-12-24T01:30:00.000Z");
  assert.equal(toPhLocal("2026-12-24T01:30:00.000Z"), "2026-12-24T09:30");
  assert.equal(fromPhLocal("tomorrow"), null);
});

test("database refusals are explained in plain words", () => {
  assert.match(teamError("chat_handled_by_other", "Ana"), /Ana is handling this chat/);
  assert.match(teamError("wait_to_take_over"), /15 quiet minutes/);
  assert.match(teamError("new row violates row-level security policy"), /don't have access/);
});

test("team screens read as the signed-in person, never with the server key", () => {
  for (const f of ["lib/team-inbox.ts", "components/messages/TeamPanel.tsx", "components/messages/TeamSettings.tsx", "app/branch/team/page.tsx"])
    assert.doesNotMatch(read(f), /supabaseAdmin|SERVICE_ROLE/, f);
  const actions = read("app/actions/team.ts");
  // The one server-key write: an ADMIN_EMAILS admin adding their own Owner role.
  assert.equal((actions.match(/supabaseAdmin\(\)/g) ?? []).length, 1);
  assert.match(actions, /needsOwnerRow\(v\)/);
});

test("the database update is additive, keeps row level security on, and has an undo file", () => {
  const sql = read("supabase/migrations/20261225000000_team_inbox.sql");
  assert.doesNotMatch(sql, /disable row level security|drop table|drop column|truncate|delete from/i);
  for (const t of ["chat_team_state", "chat_notes", "chat_quick_replies", "chat_settings"]) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  assert.match(read("supabase/rollback/20261225000000_team_inbox.down.sql"), /backup_team_inbox_undo/);
});
