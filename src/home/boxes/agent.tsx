import { useSyncExternalStore } from "react";
import { uptimeFeed } from "~registry/core/uptime-example";
import { ServiceList } from "~registry/react/service-list";
import { BARE } from "../bare";

export default function AgentBox() {
  const { services } = useSyncExternalStore(
    uptimeFeed.subscribe,
    uptimeFeed.get,
    () => uptimeFeed.first,
  );
  return (
    <div className="agent">
      <ol>
        <li className="asked">
          Show our services on the admin page, with their last 90 days.
        </li>
        <li>
          Searches <code>@brick</code> for a list of services
        </li>
        <li>
          Runs <code>npx shadcn@latest add @brick/service-list</code>
        </li>
        <li>
          Adds it to <code>routes/admin.tsx</code>
        </li>
      </ol>
      <ServiceList services={services} className={BARE} />
    </div>
  );
}
