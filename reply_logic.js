// Reply logic for the WhatsApp inquiry assistant.
// Pure JavaScript, no dependencies. The same code runs inside the n8n Code node (see build_workflow.js)
// and in the tests (node --test). All sample data is fictional.

const CONFIG = {
  shopName: "Style Outlet",
  ownerNumber: "919000000000",            // gets a heads-up when a human is needed (country code, no +)
  graphVersion: "v21.0",                  // use the current version shown in Meta's developer docs
  hours: "We are open 10 am to 7 pm, Monday to Saturday.",
  delivery: "We ship across India. Delivery usually takes 3 to 7 working days. Cash on delivery is available on most pincodes.",
  returns: "Exchanges are accepted within 7 days if the tags are on. Please send a photo of the item and your order number.",
  payment: "You can pay by UPI or choose cash on delivery. For some orders we ask for a small advance by UPI.",
  products: [
    { name: "Cotton Shirt", aliases: ["shirt", "cotton shirt"], price: 999, sizes: { M: true, L: true, XL: false } },
    { name: "Denim Jacket", aliases: ["jacket", "denim jacket"], price: 2499, sizes: { M: false, L: true } },
    { name: "Hoodie", aliases: ["hoodie", "hoodies"], price: 1499, sizes: { M: true, L: true } },
    { name: "Track Pants", aliases: ["track pant", "track pants", "trackpant", "joggers"], price: 699, sizes: { M: true, L: true } },
  ],
};

const INTENTS = [
  ["optout",   /\b(stop|unsubscribe|opt ?out)\b/],
  ["complaint", /\b(complain\w*|wrong|damaged|broken|defective|not received|didn'?t receive|never came|fake|cheat\w*|refund)\b/],
  ["order",    /\b(order|buy|book|purchase|lena hai|lene hai|chahiye|chahie|le lunga|le lungi)\b/],
  ["returns",  /\b(return|exchange|replace\w*|badalna|wapas)\b/],
  ["price",    /\b(price|prices|rate|cost|kitna|kitne|how much|kya rate|mrp)\b/],
  ["availability", /\b(available|availability|in stock|stock|hai kya|milega|milegi|size)\b/],
  ["delivery", /\b(delivery|deliver|shipping|ship|courier|kab tak|how long|kitne din|tracking)\b/],
  ["payment",  /\b(cod|cash on delivery|upi|payment|pay|advance)\b/],
  ["hours",    /\b(timing|timings|open|close|hours|kab khulta|location|where|kahan|address of (the )?shop)\b/],
  ["greeting", /^(hi+|hello+|hey+|namaste|namaskar|good (morning|afternoon|evening)|hii+)\b/],
];

const normalise = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const money = (n) => "Rs " + Number(n).toLocaleString("en-IN");

function classify(text) {
  const t = normalise(text);
  for (const [intent, re] of INTENTS) if (re.test(t)) return intent;
  return "unknown";
}

function findProduct(text, products) {
  const t = " " + normalise(text).replace(/[^a-z0-9 ]/g, " ") + " ";
  let best = null;
  for (const p of products) {
    for (const alias of p.aliases.concat([p.name.toLowerCase()])) {
      if (t.includes(" " + alias + " ") && (!best || alias.length > best.len)) best = { product: p, len: alias.length };
    }
  }
  return best ? best.product : null;
}

function findSize(text) {
  const m = normalise(text).toUpperCase().match(/\b(?:SIZE )?(XXS|XS|S|M|L|XL|XXL|XXXL)\b/);
  return m ? m[1] : "";
}

const MENU = (c) =>
  `Hi! Welcome to ${c.shopName}. I can help with prices, availability, delivery, payment and exchanges. ` +
  `To place an order, just type the items and sizes you want. What would you like to know?`;

const ORDER_PROMPT =
  "Great! To place your order please send: 1) items and sizes, 2) your name, 3) full delivery address with pincode, " +
  "4) mobile number, 5) COD or UPI. Our team will confirm it shortly.";

// Returns { intent, reply, handoff } for one customer message.
function answer(text, config) {
  const c = config || CONFIG;
  const intent = classify(text);
  const product = findProduct(text, c.products);
  const size = findSize(text);
  switch (intent) {
    case "optout":
      return { intent, reply: "Okay, we will not message you further. Message us any time if you need help.", handoff: false };
    case "complaint":
      return { intent, reply: "Sorry about that. I have passed this to our team and someone will reply to you personally. Please share your order number and a photo if you have one.", handoff: true };
    case "order":
      return { intent, reply: ORDER_PROMPT, handoff: true };
    case "returns":
      return { intent, reply: c.returns, handoff: true };
    case "price":
      if (product) return { intent, reply: `${product.name} is ${money(product.price)}. Tell me your size and I will check it for you.`, handoff: false };
      return { intent, reply: "Which product would you like the price of? For example: Cotton Shirt, Denim Jacket, Hoodie or Track Pants.", handoff: false };
    case "availability":
      if (!product) return { intent, reply: "Which product are you asking about? For example: Cotton Shirt, Denim Jacket, Hoodie or Track Pants.", handoff: false };
      if (size && size in product.sizes) {
        return product.sizes[size]
          ? { intent, reply: `Yes, ${product.name} in ${size} is available at ${money(product.price)}. Reply with your details if you would like to order.`, handoff: false }
          : { intent, reply: `Sorry, ${product.name} in ${size} is out of stock right now. Sizes available: ${Object.keys(product.sizes).filter((s) => product.sizes[s]).join(", ") || "none at the moment"}.`, handoff: false };
      }
      return { intent, reply: `${product.name} is ${money(product.price)}. Sizes available: ${Object.keys(product.sizes).filter((s) => product.sizes[s]).join(", ") || "none at the moment"}.`, handoff: false };
    case "delivery":
      return { intent, reply: c.delivery, handoff: false };
    case "payment":
      return { intent, reply: c.payment, handoff: false };
    case "hours":
      return { intent, reply: c.hours, handoff: false };
    case "greeting":
      return { intent, reply: MENU(c), handoff: false };
    default:
      return { intent: "unknown", reply: "Thanks for your message. I have passed it to our team and someone will get back to you soon.", handoff: true };
  }
}

// Pull the messages out of a Meta WhatsApp Cloud API webhook body.
function extractMessages(body) {
  const out = [];
  for (const entry of (body && body.entry) || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      const names = {};
      for (const ct of v.contacts || []) names[ct.wa_id] = (ct.profile && ct.profile.name) || "";
      for (const m of v.messages || []) {
        out.push({
          id: m.id, from: m.from, name: names[m.from] || "", type: m.type,
          text: m.type === "text" ? (m.text && m.text.body) || "" : "",
          phoneNumberId: v.metadata && v.metadata.phone_number_id,
        });
      }
    }
  }
  return out;   // status updates (sent, delivered, read) have no "messages" and are ignored
}

// Main entry: webhook body in, list of WhatsApp messages to send out.
// `seen` is an object used to ignore messages Meta delivers twice (kept in n8n static data).
function buildReplies(body, seen, config) {
  const c = config || CONFIG;
  const store = seen || {};
  store.ids = store.ids || [];
  const sends = [];
  for (const msg of extractMessages(body)) {
    if (msg.id && store.ids.includes(msg.id)) continue;
    if (msg.id) store.ids = store.ids.concat(msg.id).slice(-500);
    let res;
    if (msg.type === "text") res = answer(msg.text, c);
    else res = { intent: "media", reply: "Thanks, we have received your message. Our team will check it and reply soon.", handoff: true };
    const url = `https://graph.facebook.com/${c.graphVersion}/${msg.phoneNumberId}/messages`;
    sends.push({ kind: "customer", to: msg.from, text: res.reply, intent: res.intent, url });
    if (res.handoff && c.ownerNumber) {
      const who = msg.name ? `${msg.name} (+${msg.from})` : `+${msg.from}`;
      const what = msg.type === "text" ? `"${msg.text.slice(0, 200)}"` : `a ${msg.type} message`;
      sends.push({ kind: "owner", to: c.ownerNumber, text: `Needs a human: ${who} sent ${what} [${res.intent}]. Reply to them on WhatsApp.`, intent: res.intent, url });
    }
  }
  return sends;
}

if (typeof module !== "undefined") module.exports = { CONFIG, classify, findProduct, findSize, answer, extractMessages, buildReplies };
