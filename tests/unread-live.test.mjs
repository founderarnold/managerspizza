// Unread numbers on Manager's Pizza (23 Dec 2026): the badge follows reads and replies at once, and the customer's
// count on FLAME PH "All chats" treats answering as read and never counts the greeting or away message.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { customerUnread } from "../lib/chat-inbox.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("FLAME PH count: replies after you read count; anything before your own message does not", () => {
  const readAt = "2026-12-23T10:00:00.000Z";
  assert.equal(customerUnread(["2026-12-23T10:05:00.000Z", "2026-12-23T10:06:00.000Z"], readAt, null), 2);
  // You answered at 10:07, so the two replies before it are read.
  assert.equal(customerUnread(["2026-12-23T10:05:00.000Z", "2026-12-23T10:06:00.000Z"], readAt, "2026-12-23T10:07:00.000Z"), 0);
  // A new reply after your answer still counts.
  assert.equal(customerUnread(["2026-12-23T10:05:00.000Z", "2026-12-23T10:08:00.000Z"], readAt, "2026-12-23T10:07:00.000Z"), 1);
});

test("the greeting and away message (written in the same moment as your message) never count", () => {
  // The site saved "read at" a moment before the database wrote your message and the greeting.
  const readAt = "2026-12-23T10:00:00.100Z";
  const yours = "2026-12-23T10:00:00.250Z";
  assert.equal(customerUnread([yours], readAt, yours), 0, "greeting");
  assert.equal(customerUnread([yours, yours], readAt, yours), 0, "greeting and away");
  assert.equal(customerUnread([yours], readAt, null), 1, "the old rule counted it, which kept the number up");
});

test("opening a chat always sends the fresh count to FLAME PH", () => {
  const page = read("app/messages/[id]/page.tsx");
  assert.match(page, /if \(side === "customer"\) after\(\(\) => reportChat\(id\)\)/);
  assert.match(read("lib/chat-inbox-server.ts"), /customerUnread\(/);
});

test("the badge follows every check, not only page changes", () => {
  const alerts = read("components/messages/ChatSounds.tsx");
  assert.match(alerts, /shareUnread\(n\)/);
  assert.match(alerts, /addEventListener\(RECOUNT_EVENT/);
  assert.match(alerts, /addEventListener\("pageshow"/);
  assert.match(read("components/shop/ShopProvider.tsx"), /addEventListener\(UNREAD_EVENT/);
  const chat = read("components/messages/ChatView.tsx");
  assert.equal((chat.match(/askRecount\(\)/g) ?? []).length, 3, "on open, on new messages read, after sending");
  for (const list of ["app/messages/page.tsx", "app/branch/messages/page.tsx"]) assert.match(read(list), /<LiveChatList \/>/, list);
});
