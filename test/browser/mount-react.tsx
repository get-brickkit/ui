import { StrictMode, type ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { StatefulItem } from "../../examples/states";
import { STATE_VIEWS } from "../../examples/react";
import type { Mount } from "./main";

export const mount: Mount = (root, item: StatefulItem, props) => {
  const View = STATE_VIEWS[item] as ComponentType<{ state: unknown }>;
  const react = createRoot(root);
  const draw = (state: unknown) =>
    // At once, so that scripts/measure.ts can time it.
    flushSync(() =>
      react.render(
        <StrictMode>
          <View state={state} />
        </StrictMode>,
      ),
    );
  draw(props);
  return draw;
};
