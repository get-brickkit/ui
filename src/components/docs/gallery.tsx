import { Link } from "@tanstack/react-router";
import { Suspense } from "react";
import { useExample } from "@/lib/examples";
import type { GalleryItem } from "@/lib/docs-types";

/** One card per item, with the real component in its first state. */
export function Gallery({ items }: { items: GalleryItem[] }) {
  return (
    <div className="gallery">
      {items.map((item) => (
        <Link key={item.name} to={item.path} className="card">
          <Suspense>
            <Miniature item={item.name} />
          </Suspense>
          <span className="font-medium">{item.title}</span>
          <span className="text-sm text-muted-foreground">
            {item.description}
          </span>
        </Link>
      ))}
    </div>
  );
}

/** A picture of the item, as far as a keyboard or a screen reader can tell. */
function Miniature({ item }: { item: string }) {
  const { states, View } = useExample(item);
  return (
    <span className="miniature" data-example={item} aria-hidden="true" inert>
      <span>
        <View {...states[0]!.props} />
      </span>
    </span>
  );
}
