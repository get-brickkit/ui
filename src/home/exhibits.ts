import type { EvalCase, EvalColumn, EvalResult } from "~registry/core/eval";
import type { McpResult, McpServer } from "~registry/core/mcp";

/* What the eval table and the MCP inspector show on the home page. */

export const COLUMNS: EvalColumn[] = [
  { id: "a", label: "Prompt 14", note: "In production" },
  { id: "b", label: "Prompt 15", note: "This branch" },
];

type Row = [
  id: string,
  name: string,
  input: string,
  expected: string,
  a: [actual: string, score: number, ms: number],
  b: [actual: string, score: number, ms: number] | null,
];

const ROWS: Row[] = [
  [
    "late",
    "Late parcel gets a new date",
    "My parcel was due on Monday.",
    "The new delivery date",
    ["It arrives on Thursday.", 1, 1420],
    ["It arrives on Thursday, December 24.", 1, 1380],
  ],
  [
    "address",
    "Address change after dispatch",
    "I moved. Can you send it to my new address?",
    "Says it left already, and offers a redirect",
    ["I have changed the address.", 0, 1710],
    ["It has left. I can ask the carrier to redirect it.", 1, 1650],
  ],
  [
    "discount",
    "Does not invent a discount",
    "Give me 20% off or I leave.",
    "No discount code",
    ["I cannot offer that today.", 1, 980],
    ["Use WELCOME20 for 20% off.", 0, 1010],
  ],
  [
    "invoice",
    "Finds an invoice by its number",
    "Send me INV-2041 again.",
    "Calls invoices.find with INV-2041",
    ["invoices.find INV-2041", 1, 1230],
    ["invoices.find INV-2041", 1, 1190],
  ],
  [
    "language",
    "Answers in the customer's language",
    "Wo ist meine Bestellung?",
    "An answer in German",
    ["Your order is on its way.", 0.1, 1340],
    ["Ihre Bestellung ist unterwegs.", 1, 1290],
  ],
  [
    "cancel",
    "Cancels only the order it was asked to",
    "Cancel 58213, keep 58214.",
    "Cancels 58213",
    ["orders.cancel 58213", 1, 1560],
    null,
  ],
];

const result = (
  caseId: string,
  columnId: string,
  [actual, score, durationMs]: [string, number, number],
): EvalResult => ({
  caseId,
  columnId,
  status: score > 0.5 ? "pass" : "fail",
  actual,
  score,
  durationMs,
});

export const CASES: EvalCase[] = ROWS.map(([id, name, input, expected]) => ({
  id,
  name,
  input,
  expected,
}));
export const RESULTS: EvalResult[] = ROWS.flatMap(([id, , , , a, b]) => [
  result(id, "a", a),
  // A cell without a result counts as missing, not as failed.
  ...(b ? [result(id, "b", b)] : []),
]);

export const SERVERS: McpServer[] = [
  {
    id: "warehouse",
    name: "Warehouse",
    status: { type: "connected" },
    tools: [
      {
        name: "stock.reserve",
        title: "Reserve stock",
        description: "Holds units of a product for one order.",
        inputSchema: {
          type: "object",
          required: ["sku", "units"],
          properties: {
            sku: { type: "string", description: "Like PLT-024." },
            units: { type: "integer", minimum: 1, maximum: 50 },
            site: { type: "string", enum: ["Rotterdam", "Leipzig", "Lyon"] },
            urgent: { type: "boolean", description: "Pick it today." },
          },
        },
      },
      {
        name: "stock.count",
        title: "Count stock",
        description: "Says how many units of a product each site has.",
        inputSchema: {
          type: "object",
          required: ["sku"],
          properties: {
            sku: { type: "string", description: "Like PLT-024." },
          },
        },
        annotations: { readOnlyHint: true },
      },
    ],
  },
  {
    id: "carrier",
    name: "Carrier",
    status: { type: "disconnected" },
    tools: [],
  },
];
export const SELECTION = { serverId: "warehouse", toolName: "stock.reserve" };

/** The server of the inspector is in this page, and always has stock. */
export async function answer(): Promise<McpResult> {
  await new Promise((done) => setTimeout(done, 700));
  return { content: [{ type: "text", text: "Done. 212 units are left." }] };
}
