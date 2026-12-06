// Builds workflow.json (import it in n8n: Workflows > Import from file).
// The Code node contains reply_logic.js verbatim, so what the tests check is what runs in n8n.
const fs = require("node:fs");
const path = require("node:path");

const logic = fs.readFileSync(path.join(__dirname, "reply_logic.js"), "utf8");

const understandCode = `${logic}
// ---- n8n glue ----
const seen = $getWorkflowStaticData('global');            // remembers message ids so repeat deliveries are ignored
const sends = buildReplies($input.first().json.body, seen);
return sends.map((s) => ({ json: s }));
`;

const verifyCode = `// Meta calls this URL once with GET to check you own it. Change the token, then use the same one in Meta's dashboard.
const VERIFY_TOKEN = "change-me";
const q = $input.first().json.query || {};
if (q["hub.mode"] !== "subscribe" || q["hub.verify_token"] !== VERIFY_TOKEN) {
  throw new Error("Verification failed: token does not match");
}
return [{ json: { challenge: q["hub.challenge"] } }];
`;

const workflow = {
  name: "WhatsApp inquiry assistant (demo)",
  nodes: [
    {
      id: "a1b2c3d4-0001-4000-8000-000000000001", name: "WhatsApp webhook (messages)",
      type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0, 0],
      webhookId: "a1b2c3d4-1001-4000-8000-000000000001",
      parameters: { httpMethod: "POST", path: "whatsapp-inquiry", responseMode: "onReceived", options: {} },
    },
    {
      id: "a1b2c3d4-0002-4000-8000-000000000002", name: "Understand and reply",
      type: "n8n-nodes-base.code", typeVersion: 2, position: [260, 0],
      parameters: { language: "javaScript", mode: "runOnceForAllItems", jsCode: understandCode },
    },
    {
      id: "a1b2c3d4-0003-4000-8000-000000000003", name: "Send WhatsApp message",
      type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position: [520, 0],
      parameters: {
        method: "POST", url: "={{ $json.url }}",
        authentication: "genericCredentialType", genericAuthType: "httpHeaderAuth",
        sendBody: true, specifyBody: "json",
        jsonBody: "={{ JSON.stringify({ messaging_product: 'whatsapp', to: $json.to, type: 'text', text: { body: $json.text } }) }}",
        options: {},
      },
    },
    {
      id: "a1b2c3d4-0004-4000-8000-000000000004", name: "WhatsApp webhook (verify)",
      type: "n8n-nodes-base.webhook", typeVersion: 2, position: [0, 220],
      webhookId: "a1b2c3d4-1004-4000-8000-000000000004",
      parameters: { httpMethod: "GET", path: "whatsapp-inquiry", responseMode: "responseNode", options: {} },
    },
    {
      id: "a1b2c3d4-0005-4000-8000-000000000005", name: "Check verify token",
      type: "n8n-nodes-base.code", typeVersion: 2, position: [260, 220],
      parameters: { language: "javaScript", mode: "runOnceForAllItems", jsCode: verifyCode },
    },
    {
      id: "a1b2c3d4-0006-4000-8000-000000000006", name: "Answer verification",
      type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.1, position: [520, 220],
      parameters: { respondWith: "text", responseBody: "={{ $json.challenge }}", options: {} },
    },
  ],
  connections: {
    "WhatsApp webhook (messages)": { main: [[{ node: "Understand and reply", type: "main", index: 0 }]] },
    "Understand and reply": { main: [[{ node: "Send WhatsApp message", type: "main", index: 0 }]] },
    "WhatsApp webhook (verify)": { main: [[{ node: "Check verify token", type: "main", index: 0 }]] },
    "Check verify token": { main: [[{ node: "Answer verification", type: "main", index: 0 }]] },
  },
  active: false,
  settings: { executionOrder: "v1" },
  pinData: {},
};

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, "workflow.json"), JSON.stringify(workflow, null, 2) + "\n");
  console.log("Wrote workflow.json with", workflow.nodes.length, "nodes");
}
module.exports = { workflow, understandCode, verifyCode };
