# WhatsApp inquiry assistant (n8n)

An n8n workflow that answers the questions small shops get all day on WhatsApp (price, size availability, delivery, payment, timings, exchanges) and passes everything else to a person, with an alert so nothing is missed.

All data in this repository is fictional.

## What a customer sees

| Customer writes | Assistant does |
| --- | --- |
| "Hi" | Welcome message listing what it can help with |
| "Price of denim jacket?" | Gives the price and asks for the size |
| "Is hoodie available in M?" | Confirms size and price, or says it is out of stock and lists the sizes that are |
| "delivery kab tak" | Sends the delivery and COD information |
| "I want to order 2 shirts" | Asks for items, name, address with pincode, phone and COD or UPI, and alerts the owner |
| "wrong item received" | Apologises, promises nothing, alerts the owner |
| A photo | Acknowledges it and alerts the owner |
| "STOP" | Confirms it will not message again |
| Anything it does not understand | Says a person will reply, and alerts the owner |

It does not use AI. Replies come from keyword rules and your product list, so it never invents a price or promises a refund. Works with English and common Hinglish words.

## How it works

```
WhatsApp Cloud API webhook  ->  Understand and reply (Code node)  ->  Send WhatsApp message (HTTP Request)
Meta's one-time GET check   ->  Check verify token                ->  Answer verification
```

- Messages that Meta delivers twice are ignored (message ids are kept in the workflow's static data).
- Delivery and read receipts are ignored.
- The reply rules are plain JavaScript in `reply_logic.js`. The Code node contains the same file, so the tests check what actually runs.

## Set it up

1. In n8n choose Import from file and select `workflow.json`.
2. Edit the `CONFIG` block at the top of the Code node: shop name, hours, delivery, return policy, product list with prices and sizes, and the owner's number for alerts.
3. In the `Send WhatsApp message` node, create a Header Auth credential: name `Authorization`, value `Bearer YOUR_TOKEN`.
4. In the `Check verify token` node, change `change-me` to a secret of your own.
5. In Meta's developer dashboard, set the webhook URL to the n8n production URL of the `whatsapp-inquiry` webhook, enter the same verify token, and subscribe to `messages`. Meta's current WhatsApp Cloud API documentation has the exact screens.
6. Activate the workflow.

To change the rules, edit `reply_logic.js`, then run `npm run build` to regenerate `workflow.json`.

## Test it

```bash
npm test      # 21 tests, Node 18 or newer, no packages to install
```

They cover intent detection in English and Hinglish, product and size matching, handoffs, duplicate webhooks, malformed payloads, and running the workflow's embedded code with n8n's variables.

## Limits

- **Not yet run inside a live n8n instance or against a live WhatsApp number.** The workflow file follows n8n's documented node formats and its code is tested, but if an import warning appears (n8n versions differ), re-select the credential or node version and it should carry on.
- **The 24-hour window.** WhatsApp only allows free-form replies within 24 hours of the customer's last message. Replies to customers are fine. The alert to the owner is also a free-form message, so it only arrives if the owner has messaged the business number in the last 24 hours. For reliable alerts, send them by email or Telegram, or use an approved template message.
- **Costs.** Meta charges per message under its pricing rules, which change. Check its current rate card.
- **Keyword rules, not understanding.** Unusual wording goes to a person, which is the intended failure mode. There is no memory of earlier messages, so each message is answered on its own.
- **Stock is a list you edit.** It does not read live inventory. Replace the product list with a Google Sheets or database lookup for that.
- **Opt-outs** are acknowledged but not stored. Keep your own do-not-contact list if you send broadcasts.
- **Meta's AI rule.** Since 15 January 2026 the WhatsApp Business API bans general-purpose AI chatbots. This assistant is a rule-based business tool, so that ban does not apply to it.

## Files

| File | Purpose |
| --- | --- |
| `workflow.json` | The importable n8n workflow |
| `reply_logic.js` | Reply rules, product list and webhook parsing |
| `build_workflow.js` | Builds `workflow.json` from `reply_logic.js` |
| `sample_payloads/` | Example webhook bodies in Meta's format |
| `test/` | Automated tests |

## Licence

MIT
