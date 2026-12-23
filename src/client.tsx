import { StartClient } from "@tanstack/react-start/client";
import { startTransition, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { loadExamplesHere } from "@/lib/examples";

// React has to start with what the HTML has, which includes the examples. When
// one does not come, the page waits for it in its own place.
void loadExamplesHere()
  .catch(() => {})
  .then(() =>
    startTransition(() => {
      hydrateRoot(
        document,
        <StrictMode>
          <StartClient />
        </StrictMode>,
      );
    }),
  );
