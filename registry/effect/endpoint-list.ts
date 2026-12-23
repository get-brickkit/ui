import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import type { ApiEndpoint } from "../core/api";
import { methodClass } from "../core/api-styles";
import { findEndpoints, markFound, walkEndpoints } from "../core/endpoint-list";
import { endpointClass } from "../core/endpoint-list-styles";
import { formatCount, revealHidden } from "../core/format";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { ApiGroup } from "./api-schema";
import { attach } from "./attach";
import { Button } from "./button";
import { Kbd } from "./kbd";
import { Notice } from "./notice";

export const EndpointListProps = Schema.Struct({
  /** The endpoints in their groups. `readEndpoints` makes them from an OpenAPI document. */
  groups: Schema.Array(ApiGroup),
  /** The id of the endpoint that is open. */
  selectedId: Schema.optional(Schema.NullOr(Schema.String)),
  /** Shows a placeholder while the document loads. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the document could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load it again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const EndpointListEvents = UiSchema.TaggedEnum({
  /** Somebody opened an endpoint. */
  RequestedSelection: { id: Schema.String },
  /** Somebody wants to load the document again. */
  RequestedRetry: {},
});

const EndpointListMessage = UiSchema.TaggedEnum({
  UpdatedQuery: { query: Schema.String },
  ClickedEndpoint: { id: Schema.String },
  ClickedRetry: {},
});

const Search = Html.ref("EndpointListSearch", "input");

const FollowKeys = attach("FollowKeys", (root) => {
  const search = root.querySelector("input")!;
  const stopWalking = walkEndpoints(root);
  const stopFinding = onShortcut(search, "find", () => {
    search.focus();
    search.select();
  });
  return () => {
    stopWalking();
    stopFinding();
  };
});

const found = <M>(h: Html.H<M>, text: string, query: string) =>
  markFound(revealHidden(text), query).map((piece, index) =>
    piece.found
      ? h.mark
          .key(String(index))
          .class(endpointClass.found)
          .children(piece.text)
      : piece.text,
  );

const endpointOf = <M>(
  h: Html.H<M>,
  endpoint: ApiEndpoint,
  selected: boolean,
  query: string,
  message: M,
) =>
  h.button
    .key(endpoint.id)
    .class(endpointClass.endpoint)
    .attrs({
      type: "button",
      "data-endpoint": "",
      title: revealHidden(endpoint.title),
      "aria-current": selected ? "true" : undefined,
    })
    .on("click", message)
    .children(
      h.span
        .key("method")
        .class(methodClass(endpoint.method))
        .children(revealHidden(endpoint.method)),
      h.span
        .key("path")
        .class(endpointClass.path)
        .children(
          h.span
            .key("path")
            .class(endpoint.deprecated ? endpointClass.old : "")
            .children(found(h, endpoint.path, query)),
          endpoint.deprecated
            ? h.span.key("old").class("sr-only").children(" (deprecated)")
            : null,
          query.trim() && endpoint.title !== endpoint.path
            ? h.span
                .key("title")
                .class(endpointClass.title)
                .children("  ", found(h, endpoint.title, query))
            : null,
        ),
    );

const WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5", "w-1/2"];

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .class("pt-4")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the endpoints"),
      WIDTHS.map((width, index) =>
        h.div
          .key(String(index))
          .class("flex h-8 items-center px-5")
          .children(h.span.class(endpointClass.loading, width)),
      ),
    );

/** The endpoints of an API, with a search. */
export const EndpointList = Html.component({
  name: "EndpointList",
  props: EndpointListProps,
  model: Schema.Struct({ query: Schema.String }),
  message: EndpointListMessage,
  events: EndpointListEvents,
}).make({
  init: () => ({ query: "" }),
  update: {
    UpdatedQuery: ($, { query }) => $.evolve({ query }),
    ClickedEndpoint: ($, { id }) =>
      $.emit(EndpointListEvents.RequestedSelection({ id })),
    ClickedRetry: ($) =>
      $.emit(EndpointListEvents.RequestedRetry()).run(
        // The button goes away, and the focus would go with it.
        HtmlCommand.focus(Search, () => Component.noop, {
          preventScroll: true,
        }),
      ),
  },
  view: (h, { query }) => {
    const {
      groups,
      selectedId = null,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const shown = findEndpoints(groups, query);
    return h.section
      .class(endpointClass.root, className)
      .attrs({ "data-brick": "endpoint-list", "aria-label": "Endpoints" })
      .onMount(FollowKeys())
      .children(
        h.div
          .key("find")
          .class(endpointClass.find)
          .children(
            h.input
              .ref(Search)
              .class("peer", endpointClass.search)
              .attrs({
                type: "search",
                placeholder: "Find an endpoint",
                "aria-label": "Find an endpoint",
                "aria-keyshortcuts": SHORTCUTS.find.aria,
              })
              .value(query)
              .on("input", ({ value }) =>
                EndpointListMessage.UpdatedQuery({ query: value }),
              ),
            Kbd(h, {
              props: { name: "/", silent: true, className: endpointClass.key },
            }),
          ),
        h.div
          .key("list")
          .class(endpointClass.list)
          .children(
            error
              ? Notice(h, {
                  alert: true,
                  title: "Could not load the endpoints",
                  text: error,
                  action: canRetry
                    ? [
                        Button(h)
                          .on("click", EndpointListMessage.ClickedRetry())
                          .children("Try again"),
                      ]
                    : [],
                })
              : loading
                ? placeholder(h)
                : groups.length === 0
                  ? Notice(h, {
                      title: "No endpoints yet",
                      text: "This API does not describe any.",
                    })
                  : shown.length === 0
                    ? Notice(h, { title: "No endpoint matches" })
                    : shown.map((group) =>
                        h.div.key(`group ${group.title}`).children(
                          h.h2
                            .class(endpointClass.group)
                            .children(
                              h.span
                                .key("title")
                                .children(revealHidden(group.title) || "Other"),
                              h.span
                                .key("count")
                                .children(formatCount(group.endpoints.length)),
                            ),
                          group.endpoints.map((endpoint) =>
                            endpointOf(
                              h,
                              endpoint,
                              endpoint.id === selectedId,
                              query,
                              EndpointListMessage.ClickedEndpoint({
                                id: endpoint.id,
                              }),
                            ),
                          ),
                        ),
                      ),
          ),
      );
  },
});
