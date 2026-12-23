import type { BuiltRequest } from "@/components/brick/core/api-request";
import type { ApiResponse } from "@/components/brick/core/api-response";
import openapi from "./openapi.json";

export const apiDocument: unknown = openapi;

export async function sendRequest(request: BuiltRequest): Promise<ApiResponse> {
  const { url, headers, ...rest } = request;
  const token = localStorage.getItem("token");
  const start = performance.now();
  const answer = await fetch(url, {
    ...rest,
    headers: { ...headers, Authorization: `Bearer ${token}` },
  });
  return {
    status: answer.status,
    headers: [...answer.headers],
    body: await answer.text(),
    durationMs: performance.now() - start,
  };
}
