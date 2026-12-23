import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { framework } from "@/lib/choice";
import { useSetFramework } from "./framework-address";

/**
 * Changes the page below between the React and the Effect version. CSS marks
 * the chosen tab by the html element, which knows it before React does.
 */
export function FrameworkTabs() {
  const setFramework = useSetFramework();
  return (
    <SegmentedControl
      aria-label="Framework"
      value={framework.useKnown()}
      onValueChange={(next) => next && setFramework(next)}
      className="framework-tabs"
    >
      <SegmentedControlItem value="react" data-tab="react">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          {[0, 60, 120].map((turn) => (
            <ellipse
              key={turn}
              cx="12"
              cy="12"
              rx="10.5"
              ry="4.2"
              transform={`rotate(${turn} 12 12)`}
            />
          ))}
        </svg>
        React
      </SegmentedControlItem>
      <SegmentedControlItem value="effect" data-tab="effect">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="m12 2.5 9 4.75L12 12 3 7.25Z" fill="currentColor" />
          <path d="m3 12 9 4.75L21 12M3 16.75l9 4.75 9-4.75" />
        </svg>
        Effect
      </SegmentedControlItem>
    </SegmentedControl>
  );
}
