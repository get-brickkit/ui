import { Link } from "@tanstack/react-router";
import { exampleOf } from "@/lib/examples";
import type { Framework, GalleryItem } from "@/lib/docs-types";
import { ItemView } from "./item-view";

/** One card per item, with the real component in its first state. */
export function Gallery({
  items,
  framework,
}: {
  items: GalleryItem[];
  framework: Framework;
}) {
  return (
    <div className="gallery">
      {items.map((item) => (
        <Link key={item.name} to={item.path} className="card">
          <Miniature item={item.name} framework={framework} />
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
function Miniature({
  item,
  framework,
}: {
  item: string;
  framework: Framework;
}) {
  const { states } = exampleOf(item);
  return (
    <span className="miniature" aria-hidden="true" inert>
      <span>
        <ItemView item={item} props={states[0]!.props} framework={framework} />
      </span>
    </span>
  );
}
