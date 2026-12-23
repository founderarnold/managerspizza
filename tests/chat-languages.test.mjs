// FLAME PH Chat, Phase 6: chat words in English, Taglish and Bisaya (MarketplacePH's word file, shared by the four
// sites), the chat language picker, and the opt-in Translate button in business chats only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { keepSafe, putBack, protectedRanges, translateText, makeLimiter } from "../lib/chat-translate.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const words = JSON.parse(read("lib/chat-words.json"));
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const google = (change, from = "ceb") => async (_url, init) => {
  const q = JSON.parse(init.body).q;
  return new Response(JSON.stringify({ data: { translations: [{ translatedText: change(q), detectedSourceLanguage: from }] } }), { status: 200 });
};

test("the chat word file has English, Taglish and Bisaya for every word, with the same {holes}", () => {
  const keys = Object.keys(words.en);
  assert.ok(keys.length >= 180);
  for (const l of ["fil", "ceb"]) assert.deepEqual(Object.keys(words[l]).sort(), [...keys].sort(), l);
  for (const k of keys) for (const l of ["fil", "ceb"]) {
    assert.equal(holes(words[l][k]), holes(words.en[k]), `${l} ${k}`);
    assert.ok(words[l][k].trim(), `${l} ${k}`);
  }
  // MarketplacePH's own chat words are in it, as MarketplacePH has them.
  assert.equal(words.en["chat.placeholder"], "Type a message");
  assert.equal(words.fil["chat.qr1"], "Available pa po ba ito?");
  assert.equal(words.ceb["chat.qr1"], "Naa pa ba ni?");
});

test("the four sites use the same word file and the same Translate rules (copies are byte-for-byte equal)", () => {
  const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);
  // The same fingerprints are checked in flameph-web2, marketplaceph, managerspizza and negosyodepot. Change all four together.
  assert.equal(sha(read("lib/chat-words.json")), "fd80afe883ea");
  assert.equal(sha(read("lib/chat-translate.ts")), "97b57241c432");
  assert.match(read("lib/chat-translate.ts"), /The same file is in flameph-web2, marketplaceph, managerspizza and negosyodepot/);
});

test("Translate never sends amounts, phone numbers, references or links, and puts them back exactly", async () => {
  const msg = "Pila ang 3 ka kahon? ₱1,500.50 ra? GCash 0917 123 4567, ref ORD-2026-0042. https://flameph.org/x sales@shop.ph";
  const pieces = protectedRanges(msg).map(([a, b]) => msg.slice(a, b));
  assert.deepEqual(pieces, ["3", "₱1,500.50", "0917 123 4567", "ORD-2026-0042", "https://flameph.org/x", "sales@shop.ph"]);
  const k = keepSafe(msg);
  assert.doesNotMatch(k.text.replace(/\[\[\d+\]\]/g, ""), /\d/);
  assert.equal(putBack(k.text.replace("[[2]]", ""), k.pieces), null);
  assert.equal(putBack(k.text + " 999", k.pieces), null);
  const r = await translateText(msg, "en", "k", { fetchImpl: google((h) => h.replace("Pila ang", "How much for")) });
  assert.equal(r.ok, true);
  for (const p of pieces) assert.ok(r.text.includes(p), p);
  const bad = await translateText(msg, "en", "k", { fetchImpl: google((h) => h.replace('<span translate="no" class="notranslate">[[2]]</span>', "1500")) });
  assert.deepEqual(bad, { ok: false, code: "unsafe" });
  assert.deepEqual(await translateText("Salamat", "en", undefined), { ok: false, code: "off" });
  const lim = makeLimiter(2, 1000);
  assert.deepEqual([lim("a", 0), lim("a", 1), lim("a", 2), lim("a", 1200)], [true, true, false, true]);
});

test("Translate reads the message with the person's own session (never the server key) and asks first", () => {
  const route = read("app/api/messages/translate/route.ts");
  assert.match(route, /supabaseServer\(\)/);
  assert.doesNotMatch(route.replace(/^\/\/.*$/gm, ""), /supabaseAdmin|chatDb|SERVICE_ROLE|service_role/i);
  assert.match(route, /b\.consent !== true/);
  const view = read("components/messages/ChatView.tsx");
  assert.match(view, /translate && !mine && !gone/);
  const ui = read("components/messages/ChatLanguage.tsx");
  assert.match(ui, /always \|\| readConsent\(\) \? void run\(\) : setView\(\{ s: "ask" \}\)/);
  assert.match(ui, /min-h-12/);
});

test("the chat screen takes its words from the word file, in the chosen language", () => {
  const view = read("components/messages/ChatView.tsx");
  for (const s of ['placeholder="Write a message…"', '"Editing your message"', "Never share a one-time code"]) assert.ok(!view.includes(s), s);
  assert.match(view, /t\("chat\.placeholder"\)/);
  assert.match(read("app/messages/[id]/page.tsx"), /<ChatWordsProvider lang=\{lang\} words=\{words\}>/);
  // The Send button and the typing box are 48px tall; typing is 16px (text-base) so phones don't zoom in.
  assert.match(view, /aria-label=\{editing \? t\("chat\.save_edit"\) : t\("chat\.send"\)\} className="inline-flex h-12 w-12/);
  assert.match(view, /min-h-12 flex-1 resize-none rounded-2xl border border-line px-3\.5 py-2\.5 text-base/);
});
