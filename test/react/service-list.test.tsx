import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { FIRST_UPTIME_AT, uptimeAt } from "~registry/core/uptime-example";
import { ServiceList } from "~registry/react/service-list";

afterEach(cleanup);

it("leaves Escape to what is open, when that has a use for it", () => {
  const onOpenChange = vi.fn();
  const { now, services } = uptimeAt(FIRST_UPTIME_AT, FIRST_UPTIME_AT);
  render(
    <ServiceList
      services={services}
      now={now}
      openId="payments"
      onOpenChange={onOpenChange}
      detail={
        <>
          <input
            aria-label="uses it"
            onKeyDown={(event) => event.preventDefault()}
          />
          <input aria-label="does not" />
        </>
      }
    />,
  );
  fireEvent.keyDown(screen.getByLabelText("uses it"), { key: "Escape" });
  expect(onOpenChange).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByLabelText("does not"), { key: "Escape" });
  expect(onOpenChange).toHaveBeenCalledWith(null);
});
