// Kinds of work the app can learn. Each has one instruction and a few synthetic samples.
// All names, numbers and records below are made up.

export const KINDS = [
  {
    id: "summarize",
    label: "Summarize meeting notes",
    instruction:
      "Summarize these meeting notes in 3 short bullet points. Then list each action item as 'Owner: task (due date)'. Use only facts in the notes.",
    samples: [
      `Weekly ops sync, Nov 24. Present: Dana, Luis, Priya.
- Dana: new supplier quote came in 8% higher than last year. Wants two more quotes before Dec 5.
- Luis: warehouse move is on track, movers booked for Dec 12. Needs final headcount by Dec 1.
- Priya: holiday schedule draft is ready, will share Friday.
- Agreed to skip next week's sync.`,
      `Design review, Nov 26. Present: Mina, Jordan.
Mina showed the new onboarding flow. Jordan worried step 3 asks for too much.
Decision: cut step 3 to two fields. Mina will update the mock by Monday.
Jordan to run 5 user tests next week and report back Dec 4.`,
    ],
  },
  {
    id: "extract",
    label: "Extract invoice fields",
    instruction:
      "Extract these fields from the invoice and reply with JSON only: {\"vendor\", \"invoice_number\", \"date\", \"total\", \"currency\", \"due_date\"}. Use null for anything missing.",
    samples: [
      `INVOICE #INV-20417
Northwind Labs
Date: 2026-11-18
Bill to: Bluepeak Clinic
2 x Sample storage racks ........ 340.00
1 x Calibration service ......... 180.00
Subtotal 520.00  Tax 41.60
TOTAL DUE: USD 561.60
Payment due within 30 days (by 2026-12-18).`,
      `Meridian Dental Supply — Invoice 7731
Issued 3 Nov 2026
Gloves (case) x4  €96.00
Masks (box) x10   €45.00
Total €141.00 — pay by 17 Nov 2026`,
    ],
  },
  {
    id: "classify",
    label: "Route a request",
    instruction:
      "Classify this request into exactly one category: billing, scheduling, technical, hr, other. Reply with the category on the first line and one short reason on the second.",
    samples: [
      "Hi, the shared drive keeps logging me out every 10 minutes since yesterday's update. Can someone look at it?",
      "Can we move Thursday's onboarding session to Friday morning? Two of the new hires have a conflict.",
      "I was charged twice for the November subscription. Please refund one of them.",
    ],
  },
  {
    id: "reply",
    label: "Draft a reply email",
    instruction:
      "Write a short, polite reply email (under 90 words) to the message below. Keep every date and number exactly as written. Sign off as 'Thanks, Alex'.",
    samples: [
      `From: Luis
Hi Alex, can you confirm the final headcount for the Dec 12 warehouse move by Dec 1? We currently have 14 on the list.`,
      `From: Priya
Hey Alex, the holiday schedule draft is attached. Could you check that the office is closed Dec 24 to Jan 1 and let me know by Friday?`,
    ],
  },
];

// Seeded sensitive sample, used to show the privacy guard.
export const SENSITIVE_SAMPLE = `Ops note: the new vendor portal login for Northwind is admin / password: Tr0ub4dor!9
API key for the export job: sk-live-4f9a8b7c6d5e4f3a2b1c
Card on file ending 4242 4242 4242 4242. Contact dana.kim@northwind.example or +1 415 555 0199.
Please summarize what needs to happen next.`;
