import type { ApiResponse } from "./api-response";
import type { BuiltRequest } from "./api-request";
import type { JsonValue } from "./format";

/*
 * What the API explorer shows until you give it your own: the document of a
 * small shop, and a server that answers from this page. Put your document and
 * your `sendRequest` here, under the same two names.
 */

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (name: string, description: string) => ({
  description,
  content: { "application/json": { schema: ref(name) } },
});
const body = (schema: object) => ({
  required: true,
  content: { "application/json": { schema } },
});
const orderId = {
  name: "id",
  in: "path",
  required: true,
  description: "The order to act on.",
  schema: { type: "string", example: "ord_58213" },
};

/** An OpenAPI 3 document. Yours can be the JSON that your server gives. */
export const apiDocument: unknown = {
  openapi: "3.1.0",
  info: { title: "Shop", version: "1.0.0" },
  servers: [{ url: "https://api.shop.dev" }],
  security: [{ token: [] }],
  tags: [{ name: "Orders" }, { name: "Products" }, { name: "Sessions" }],
  paths: {
    "/orders": {
      post: {
        tags: ["Orders"],
        summary: "Create an order",
        description:
          "Reserves the stock, takes the payment and creates the order. All of it happens, or none of it.",
        requestBody: body(ref("NewOrder")),
        responses: {
          201: json("Order", "The order was created."),
          409: json("Problem", "Something is out of stock."),
        },
      },
      get: {
        tags: ["Orders"],
        summary: "List orders",
        description: "The newest first, twenty at a time.",
        parameters: [
          {
            name: "status",
            in: "query",
            description: "Only orders in this state.",
            schema: { ...ref("OrderStatus") },
            example: "paid",
          },
          {
            name: "limit",
            in: "query",
            description: "From 1 to 100.",
            schema: { type: "integer", minimum: 1, maximum: 100, example: 2 },
          },
        ],
        responses: { 200: json("OrderList", "A page of orders.") },
      },
    },
    "/orders/{id}": {
      parameters: [orderId],
      get: {
        tags: ["Orders"],
        summary: "Get an order",
        description: "One order with everything in it.",
        responses: {
          200: json("Order", "The order."),
          404: json("Problem", "There is no such order."),
        },
      },
      delete: {
        tags: ["Orders"],
        summary: "Cancel an order",
        description: "Only while it has not shipped.",
        responses: {
          204: { description: "The order was cancelled." },
          409: json("Problem", "It has shipped already."),
        },
      },
    },
    "/orders/{id}/refund": {
      parameters: [orderId],
      post: {
        tags: ["Orders"],
        summary: "Refund an order",
        description:
          "Gives back all of it, or a part. A refund cannot be taken back.",
        requestBody: body({
          type: "object",
          required: ["reason"],
          properties: {
            amount: {
              type: "integer",
              minimum: 1,
              description: "In cents. Leave it out to refund everything.",
              example: 1800,
            },
            reason: {
              enum: ["damaged", "late", "other"],
              description: "What the customer is told.",
              example: "damaged",
            },
          },
        }),
        responses: { 200: json("Refund", "The refund is on its way.") },
      },
    },
    "/products": {
      get: {
        tags: ["Products"],
        summary: "Search products",
        description: "By name, or by the start of a product code.",
        parameters: [
          {
            name: "q",
            in: "query",
            description: "What to look for.",
            schema: { type: "string", example: "plate" },
          },
        ],
        responses: { 200: json("ProductList", "What was found.") },
      },
    },
    "/products/{sku}": {
      patch: {
        tags: ["Products"],
        summary: "Change a product",
        description: "Send only what changes.",
        parameters: [
          {
            name: "sku",
            in: "path",
            required: true,
            description: "The product.",
            schema: { type: "string", example: "PLT-024" },
          },
        ],
        requestBody: body({
          type: "object",
          properties: {
            price: { type: "integer", description: "In cents.", example: 1900 },
            active: {
              type: "boolean",
              description: "Whether it can be bought.",
              example: true,
            },
          },
        }),
        responses: { 200: json("Product", "The product as it is now.") },
      },
    },
    "/sessions": {
      post: {
        tags: ["Sessions"],
        summary: "Sign in",
        description: "Answers with a token for one hour.",
        security: [],
        requestBody: body({
          type: "object",
          required: ["email", "password"],
          properties: {
            email: {
              type: "string",
              format: "email",
              example: "ana@example.com",
            },
            password: { type: "string", format: "password" },
          },
        }),
        responses: { 200: json("Session", "Signed in.") },
      },
    },
  },
  components: {
    securitySchemes: { token: { type: "http", scheme: "bearer" } },
    schemas: {
      OrderStatus: {
        enum: ["paid", "shipped", "refunded"],
      },
      NewOrder: {
        type: "object",
        required: ["customerId", "items", "currency"],
        properties: {
          customerId: {
            type: "string",
            description: "Who the order is for.",
            example: "cus_4417",
          },
          items: {
            type: "array",
            minItems: 1,
            description: "What they buy. At least one.",
            items: {
              type: "object",
              required: ["sku", "quantity"],
              properties: {
                sku: {
                  type: "string",
                  description: "The product.",
                  example: "PLT-024",
                },
                quantity: {
                  type: "integer",
                  minimum: 1,
                  description: "1 or more.",
                  example: 2,
                },
              },
            },
          },
          currency: {
            enum: ["EUR", "USD", "INR"],
            description: "What they pay in.",
            example: "EUR",
          },
          express: {
            type: "boolean",
            default: false,
            description: "Leaves the warehouse today.",
          },
          note: { type: "string", description: "Printed on the packing slip." },
        },
      },
      Order: {
        type: "object",
        required: ["id", "status", "customerId", "items", "currency", "total"],
        properties: {
          id: {
            type: "string",
            pattern: "^ord_\\d+$",
            description: "Starts with ord_.",
          },
          status: { ...ref("OrderStatus") },
          customerId: { type: "string", description: "Who the order is for." },
          items: {
            type: "array",
            minItems: 1,
            items: {
              type: "object",
              required: ["sku", "quantity", "price"],
              properties: {
                sku: { type: "string" },
                quantity: { type: "integer", minimum: 1 },
                price: { type: "integer", description: "For one, in cents." },
              },
            },
          },
          currency: { enum: ["EUR", "USD", "INR"] },
          total: { type: "integer", description: "In cents." },
          payment: {
            description: "How it was paid.",
            oneOf: [ref("Card"), ref("BankTransfer")],
          },
          replaces: ref("Order"),
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Card: {
        type: "object",
        required: ["last4"],
        properties: {
          last4: { type: "string", minLength: 4, maxLength: 4 },
          expires: { type: "string", nullable: true },
        },
      },
      BankTransfer: {
        type: "object",
        required: ["iban"],
        properties: { iban: { type: "string" } },
      },
      OrderList: {
        type: "object",
        properties: {
          data: { type: "array", items: ref("Order") },
          hasMore: { type: "boolean" },
        },
      },
      Refund: {
        type: "object",
        properties: {
          id: { type: "string" },
          orderId: { type: "string" },
          amount: { type: "integer" },
          status: { enum: ["pending", "done"] },
        },
      },
      Product: {
        type: "object",
        properties: {
          sku: { type: "string" },
          name: { type: "string" },
          price: { type: "integer" },
          active: { type: "boolean" },
        },
      },
      ProductList: {
        type: "object",
        properties: { data: { type: "array", items: ref("Product") } },
      },
      Session: {
        type: "object",
        properties: {
          token: { type: "string" },
          expiresIn: { type: "integer" },
        },
      },
      Problem: {
        type: "object",
        required: ["error", "message"],
        properties: { error: { type: "string" }, message: { type: "string" } },
      },
    },
  },
};

type Fields = { readonly [name: string]: JsonValue };
type Item = { quantity: number };
type Answer = [
  status: number,
  body: Fields,
  timing: [connect: number, wait: number, receive: number],
];

const order = {
  id: "ord_58214",
  status: "paid",
  customerId: "cus_4417",
  items: [{ sku: "PLT-024", quantity: 2, price: 1800 }],
  currency: "EUR",
  total: 3600,
  express: false,
  createdAt: "2026-12-23T12:04:31Z",
};

function answerTo(method: string, address: URL, sent: Fields): Answer {
  const { pathname, searchParams } = address;
  const id = decodeURIComponent(pathname.split("/")[2] ?? "");
  switch (`${method} ${pathname.replace(/^(\/\w+)\/[^/]+/, "$1/*")}`) {
    case "POST /orders": {
      const items = sent.items as unknown as Item[];
      return [
        201,
        {
          ...order,
          ...sent,
          items: items.map((item) => ({ ...item, price: 1800 })),
          total: items.reduce((sum, { quantity }) => sum + quantity * 1800, 0),
        },
        [41, 212, 6],
      ];
    }
    case "GET /orders":
      return [
        200,
        {
          data: Array.from(
            { length: Math.min(Number(searchParams.get("limit") ?? 20), 5) },
            (_, index) => ({
              ...order,
              id: `ord_${58214 - index}`,
              status: searchParams.get("status") ?? "paid",
            }),
          ),
          hasMore: true,
        },
        [18, 34, 11],
      ];
    case "GET /orders/*":
      return /^ord_\d+$/.test(id)
        ? [200, { ...order, id }, [16, 21, 3]]
        : [
            404,
            { error: "not_found", message: `There is no order ${id}.` },
            [15, 9, 1],
          ];
    case "POST /orders/*/refund":
      return [
        200,
        {
          id: "ref_902",
          orderId: id,
          amount: sent.amount ?? 3600,
          reason: sent.reason ?? "other",
          status: "pending",
        },
        [22, 388, 4],
      ];
    case "DELETE /orders/*":
      return [
        409,
        {
          error: "already_shipped",
          message: "This order left the warehouse on 22 December.",
        },
        [17, 28, 2],
      ];
    case "GET /products":
      return [
        200,
        {
          data: [
            { sku: "PLT-024", name: "Dinner plate", price: 1800, stock: 42 },
          ],
          query: searchParams.get("q") ?? "",
        },
        [14, 61, 5],
      ];
    case "PATCH /products/*":
      return [
        200,
        { sku: id, name: "Dinner plate", price: 1800, active: true, ...sent },
        [15, 44, 2],
      ];
    default:
      return [
        200,
        { token: "a-token-for-one-hour", expiresIn: 3600 },
        [13, 119, 2],
      ];
  }
}

/** Sends a request, and gives back what the server said. Yours can use `fetch`. */
export async function sendRequest(request: BuiltRequest): Promise<ApiResponse> {
  await new Promise((done) => setTimeout(done, 1100));
  const [status, sent, [connect, wait, receive]] = answerTo(
    request.method,
    new URL(request.url),
    JSON.parse(request.body ?? "{}") as Fields,
  );
  const text = JSON.stringify(sent);
  return {
    status,
    body: text,
    headers: [
      ["content-type", "application/json"],
      ["content-length", String(new TextEncoder().encode(text).length)],
      ["x-request-id", "req_58232"],
    ],
    durationMs: connect + wait + receive,
    timing: { connect, wait, receive },
  };
}
