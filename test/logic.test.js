const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../reply_logic.js");

const payload = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "sample_payloads", name), "utf8"));
const textBody = (text, id = "wamid.T1", from = "919811100001") => ({
  entry: [{ changes: [{ value: {
    metadata: { phone_number_id: "1234567890" }, contacts: [{ wa_id: from, profile: { name: "Test User" } }],
    messages: [{ from, id, type: "text", text: { body: text } }] } }] }],
});

test("classifies English and Hinglish intents", () => {
  const cases = {
    "Hi": "greeting", "hello there": "greeting", "price of cotton shirt?": "price", "kitna hai": "price",
    "is hoodie available in M": "availability", "delivery kab tak": "delivery", "do you have COD": "payment",
    "shop timings": "hours", "I want to order 2 shirts": "order", "mujhe jacket chahiye": "order",
    "I want to exchange my shirt": "returns", "wrong item received": "complaint", "STOP": "optout",
    "asdf qwer": "unknown",
  };
  for (const [text, intent] of Object.entries(cases)) assert.strictEqual(L.classify(text), intent, text);
});

test("complaints are not treated as orders even when they mention order", () => {
  assert.strictEqual(L.classify("my order not received"), "complaint");
});

test("finds products by alias and the longest match wins", () => {
  assert.strictEqual(L.findProduct("price of denim jacket", L.CONFIG.products).name, "Denim Jacket");
  assert.strictEqual(L.findProduct("joggers price", L.CONFIG.products).name, "Track Pants");
  assert.strictEqual(L.findProduct("do you sell shoes", L.CONFIG.products), null);
});

test("price answer includes the price; unknown product asks which one", () => {
  assert.match(L.answer("price of cotton shirt").reply, /Cotton Shirt is Rs 999/);
  assert.match(L.answer("price please").reply, /Which product/);
});

test("availability knows in-stock and out-of-stock sizes", () => {
  assert.match(L.answer("is hoodie available in M").reply, /Hoodie in M is available/);
  const out = L.answer("denim jacket size M available?").reply;
  assert.match(out, /out of stock/);
  assert.match(out, /Sizes available: L/);
});

test("orders, returns and complaints hand off to a human; price does not", () => {
  assert.strictEqual(L.answer("I want to order").handoff, true);
  assert.strictEqual(L.answer("exchange please").handoff, true);
  assert.strictEqual(L.answer("damaged item").handoff, true);
  assert.strictEqual(L.answer("price of hoodie").handoff, false);
  assert.strictEqual(L.answer("random words here").handoff, true);
});

test("opt-out is acknowledged and does not alert the owner", () => {
  const sends = L.buildReplies(textBody("STOP"), {});
  assert.strictEqual(sends.length, 1);
  assert.match(sends[0].text, /will not message you further/);
});

test("builds the Graph API url from the webhook's phone number id", () => {
  const [s] = L.buildReplies(textBody("hi"), {});
  assert.strictEqual(s.url, "https://graph.facebook.com/v21.0/1234567890/messages");
  assert.strictEqual(s.to, "919811100001");
});

test("a handoff produces a customer reply and an owner alert", () => {
  const sends = L.buildReplies(textBody("I want to order 2 shirts"), {});
  assert.deepStrictEqual(sends.map((s) => s.kind), ["customer", "owner"]);
  assert.match(sends[1].text, /Test User/);
  assert.strictEqual(sends[1].to, L.CONFIG.ownerNumber);
});

test("duplicate webhook deliveries are ignored", () => {
  const seen = {};
  assert.strictEqual(L.buildReplies(textBody("hi", "wamid.SAME"), seen).length, 1);
  assert.strictEqual(L.buildReplies(textBody("hi", "wamid.SAME"), seen).length, 0);
  assert.strictEqual(L.buildReplies(textBody("hi", "wamid.OTHER"), seen).length, 1);
});

test("the dedupe list is capped at 500 ids", () => {
  const seen = {};
  for (let i = 0; i < 600; i++) L.buildReplies(textBody("hi", "wamid." + i), seen);
  assert.strictEqual(seen.ids.length, 500);
});

test("status updates produce no replies", () => {
  assert.deepStrictEqual(L.buildReplies(payload("status_update.json"), {}), []);
});

test("image messages are acknowledged and handed to a human", () => {
  const sends = L.buildReplies(payload("image_message.json"), {});
  assert.strictEqual(sends.length, 2);
  assert.match(sends[1].text, /image message/);
});

test("empty or malformed bodies do not throw", () => {
  assert.deepStrictEqual(L.buildReplies(undefined, {}), []);
  assert.deepStrictEqual(L.buildReplies({}, {}), []);
  assert.deepStrictEqual(L.buildReplies({ entry: [{}] }, {}), []);
});

test("real-shaped text payload works end to end", () => {
  const sends = L.buildReplies(payload("text_message.json"), {});
  assert.strictEqual(sends[0].kind, "customer");
  assert.match(sends[0].text, /Rs/);
});
