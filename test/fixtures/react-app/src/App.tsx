import { FilterPanel } from "@/components/brick/filter-panel";
import { MetricCard } from "@/components/brick/metric-card";
import { NO_FILTERS } from "@/components/brick/core/requests";
import { TrafficChart } from "@/components/brick/traffic-chart";

export default function App() {
  return (
    <main>
      <TrafficChart buckets={[]} bucketMs={1000} />
      <FilterPanel groups={[]} filters={NO_FILTERS} onFiltersChange={() => {}} />
      <MetricCard label="Errors" value={null} />
    </main>
  );
}
