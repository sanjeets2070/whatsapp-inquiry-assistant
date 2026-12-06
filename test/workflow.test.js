const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { workflow, understandCode, verifyCode } = require("../build_workflow.js");

const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "sample_payloads", "text_message.json"), "utf8"));

// Runs a Code node's source the way n8n does: with $input and $getWorkflowStaticData in scope.
function runCodeNode(source, json, staticData = {}) {
  const fn = new Function("$input", "$getWorkflowStaticData", `return (function(){ ${source} })();`);
  return fn({ first: () => ({ json }) }, () => staticData);
}

test("workflow.json on disk matches the generator", () => {
  const onDisk = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "workflow.json"), "utf8"));
  assert.deepStrictEqual(onDisk, JSON.parse(JSON.stringify(workflow)));
});

test("every connection points at a node that exists, and node ids/names are unique", () => {
  const names = workflow.nodes.map((n) => n.name);
  assert.strictEqual(new Set(names).size, names.length);
  assert.strictEqual(new Set(workflow.nodes.map((n) => n.id)).size, names.length);
  for (const [from, c] of Object.entries(workflow.connections)) {
    assert.ok(names.includes(from), from);
    for (const branch of c.main) for (const link of branch) assert.ok(names.includes(link.node), link.node);
  }
});

test("the embedded reply code runs and returns n8n items", () => {
  const items = runCodeNode(understandCode, { body: payload });
  assert.ok(Array.isArray(items) && items.length === 1);
  assert.match(items[0].json.text, /Denim Jacket is Rs 2,499/);
  assert.strictEqual(items[0].json.to, "919876543210");
  assert.match(items[0].json.url, /graph\.facebook\.com\/v21\.0\/1234567890\/messages$/);
});

test("the embedded code remembers message ids between runs (static data)", () => {
  const store = {};
  assert.strictEqual(runCodeNode(understandCode, { body: payload }, store).length, 1);
  assert.strictEqual(runCodeNode(understandCode, { body: payload }, store).length, 0);
});

test("verification code returns the challenge only for the right token", () => {
  const ok = runCodeNode(verifyCode, { query: { "hub.mode": "subscribe", "hub.verify_token": "change-me", "hub.challenge": "12345" } });
  assert.strictEqual(ok[0].json.challenge, "12345");
  assert.throws(() => runCodeNode(verifyCode, { query: { "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "1" } }), /Verification failed/);
});

test("the send node builds a valid WhatsApp Cloud API body", () => {
  const node = workflow.nodes.find((n) => n.name === "Send WhatsApp message");
  const expr = node.parameters.jsonBody.replace(/^=\{\{ /, "").replace(/ \}\}$/, "");
  const body = JSON.parse(new Function("$json", `return ${expr};`)({ to: "919876543210", text: "Hello \"quoted\"\nline" }));
  assert.deepStrictEqual(body, { messaging_product: "whatsapp", to: "919876543210", type: "text", text: { body: "Hello \"quoted\"\nline" } });
});
