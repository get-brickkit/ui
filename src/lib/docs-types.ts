/** What scripts/generate.ts writes and the docs pages draw. */

export type Heading = { id: string; text: string; level: 2 | 3 };

export type CodeSample = { title: string; html: string; text: string };

export type PropRow = {
  name: string;
  /** Highlighted TypeScript. */
  type: string;
  required: boolean;
  /** The default as code, when the component has one. */
  initial: string | null;
  html: string;
};

export type Block =
  | { type: "html"; html: string }
  | {
      type: "code";
      sample: CodeSample;
      /** Shows the first lines, and the rest when somebody asks. */
      fold?: "peek";
    }
  /** Run with the shadcn CLI, or with the package manager itself. */
  | { type: "command"; tool: "shadcn" | "add"; args: string }
  | { type: "preview"; item: string }
  | { type: "install"; item: string }
  | {
      type: "states";
      rows: Array<{ title: string; meaning: string; cause: string }>;
    }
  | {
      type: "props";
      /** What the columns are called: props, or the events of an Effect component. */
      head: [name: string, type: string, description: string];
      rows: PropRow[];
    }
  | { type: "gallery"; items: GalleryItem[] };

export type GalleryItem = {
  name: string;
  path: string;
  title: string;
  description: string;
};

/** Which version of the components a page is about. */
export type Framework = "react" | "effect";

export type DocPage = {
  framework: Framework;
  /** The page is not the same in both, so it has the tabs to change it. */
  versions: boolean;
  /** The catalog of that framework, as the shadcn CLI knows it: `@brick`. */
  namespace: string;
  path: string;
  /** The address of the page as Markdown. */
  markdown: string;
  title: string;
  description: string;
  headings: Heading[];
  blocks: Block[];
  previous: DocLink | null;
  next: DocLink | null;
  /** The code under a preview, by state. */
  samples: Record<string, CodeSample>;
  /** For the page of an item, what a manual install takes. */
  manual: {
    npm: string[];
    /** Addresses of items in other registries. */
    registries: string[];
    colours: CodeSample;
    files: string[];
  } | null;
  /** The item that the page is about. */
  item: string | null;
  /** Something on it has a texture, which can be turned off. */
  dithered: boolean;
  /** For the page of a kit, the components on its screen. */
  parts: GalleryItem[] | null;
};

export type DocLink = { path: string; title: string };

export type DocNav = Array<{ title: string; pages: DocLink[] }>;

export type SearchEntry = {
  path: string;
  title: string;
  description: string;
  group: string;
  /** The prose before the first heading, and under each one. */
  body: string;
  headings: Array<{ id: string; text: string; body: string }>;
};
