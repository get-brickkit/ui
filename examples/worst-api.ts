import { readOperation } from "../registry/core/api";
import { startDraft } from "../registry/core/api-draft";

const LONG = "a-very-long-name-without-any-place-to-break-it-".repeat(6);
const EVIL = '<img src=x onerror="alert(1)">\u202e\u200b';

const document = {
  paths: {
    [`/${LONG}/{${LONG}}`]: {
      post: {
        summary: `${LONG}${EVIL}`,
        description: `${EVIL} ${LONG}`,
        tags: [LONG],
        deprecated: true,
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: [LONG],
                properties: {
                  [LONG]: { type: "string", description: LONG, example: LONG },
                  choice: { enum: [LONG, EVIL], example: LONG },
                  deep: {
                    type: "object",
                    required: ["a"],
                    properties: {
                      a: {
                        type: "object",
                        required: ["b"],
                        properties: {
                          b: {
                            type: "array",
                            items: {
                              type: "object",
                              required: ["c"],
                              properties: {
                                c: { type: "string", pattern: LONG },
                              },
                            },
                          },
                        },
                      },
                    },
                    example: { a: { b: [{ c: LONG }, { c: "2" }] } },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
};
const id = `POST ${Object.keys(document.paths)[0]}`;
const operation = readOperation(document, id)!;
const deep = (levels: number): unknown =>
  levels === 0 ? LONG : { level: levels, inside: deep(levels - 1) };
const answer = (body: unknown) => ({
  response: {
    status: 299,
    headers: [
      [LONG, LONG],
      ["x", EVIL],
    ],
    body: JSON.stringify(body),
    durationMs: 123_456_789,
    timing: { connect: 0, wait: 123_456_789, receive: 0 },
  },
});

/** Props that no design has in mind: long, deep, hostile and very many. */
export const WORST_API: Record<string, Record<string, unknown>> = {
  "endpoint-list": {
    "long names": {
      groups: [
        {
          title: LONG,
          endpoints: [
            {
              id,
              method: "OPTIONS",
              path: `/${LONG}`,
              title: EVIL,
              deprecated: true,
            },
          ],
        },
      ],
      first: id,
    },
    "1000 endpoints": {
      groups: Array.from({ length: 20 }, (_, group) => ({
        title: `Group ${group}`,
        endpoints: Array.from({ length: 50 }, (_, index) => ({
          id: `GET /${group}/${index}`,
          method: "GET",
          path: `/${group}/${index}`,
          title: `Endpoint ${index}`,
          deprecated: false,
        })),
      })),
    },
  },
  "request-form": {
    "long names": { operation, first: startDraft(operation) },
  },
  "code-samples": {
    "long names": {
      operation,
      call: {
        path: { [LONG]: EVIL },
        query: {},
        header: {},
        cookie: {},
        body: { [LONG]: EVIL, deep: deep(12) },
      },
    },
  },
  "response-viewer": {
    "long and deep": answer({ [LONG]: LONG.repeat(20), deep: deep(30) }),
    "20000 values": answer(Array.from({ length: 20_000 }, (_, index) => index)),
  },
  "schema-viewer": {
    "long names": { schema: operation.body!.schema },
  },
  "copy-type": {
    "long names": { schema: operation.body!.schema, name: `${LONG}${EVIL}` },
  },
};
