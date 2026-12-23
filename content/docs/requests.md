---
title: Build a requests screen
description: Connect the six request components, so that a filter, a window of time or a chosen request changes all of them.
---

::only react
The request components do not know each other. You hold the filters, the order and the chosen request, and each component gets its part as props. That is the whole connection.
::end
::only effect
The request components do not know each other. Your component holds the filters, the order and the chosen request in its Model. Each child gets its part as props, and asks for a change with an event. That is the whole connection.
::end

## Install the parts

::only react
::shadcn add @brick/traffic-chart @brick/request-log @brick/filter-panel @brick/trace-waterfall @brick/request-details @brick/metric-card
::end
::only effect
::shadcn add @brick-effect/traffic-chart @brick-effect/request-log @brick-effect/filter-panel @brick-effect/trace-waterfall @brick-effect/request-details @brick-effect/metric-card
::end

## Bring your requests

Turn what your API records into an `ApiRequest`. `durationMs` is null while the request runs, and `status` is null when it ended without an answer.

```ts
const request: ApiRequest = {
  id: "req_58232",
  startedAt: 1766447981000,
  durationMs: 1102,
  method: "POST",
  route: "/api/orders",
  status: 500,
  service: "orders",
  handler: "orders.place",
  error: { message: "payments took too long to answer" },
};
```

::only effect
To read requests that your server sends as JSON, decode them with the `ApiRequest` Schema of `request-schema.ts`. The Schemas for spans, log lines, buckets and filters are in the same file.

::end

Use the route and not the address, so `/api/orders/:id` and not `/api/orders/58232`. Otherwise every order looks like a route of its own.

## Connect them

This is a complete screen. It filters and counts in the browser, which is fine for some ten thousand requests.

::only react
::code react/requests-screen.tsx
::end
::only effect
::code effect/requests-screen.ts

It is a component like any other, with `requests` and `now` as props. Load and stream them in the component around it, with a query or a Subscription.
::end

Keep the requests of the range that the chart holds on to, also when they are older than what you would show live. `filters.window.within` is that range.

`now` is a prop, because it says how far your data goes. When your connection drops, leave it as it is. The chart then stops, instead of showing a quiet time that did not happen.

## Count on the server

With more requests than that, let your database count. Each component takes the result and not the requests, so nothing else changes. Return the same shapes: `TrafficBucket` for the chart, `FilterGroup` for the filters, a page of `ApiRequest` for the log.

A count in the filter panel ignores its own group. For the outcomes, apply the service, the method, the search and the window, and leave out the chosen outcomes. For the chart, leave out the window.

## Say what is missing

If nothing was recorded for a while, pass that time to `bucketRequests` as a gap. The chart draws it as missing and not as zero.

```ts
const buckets = bucketRequests(requests, range, bucketMs, [
  { from: droppedAt, to: reconnectedAt },
]);
```
