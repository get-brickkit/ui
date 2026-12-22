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
  | { type: "code"; sample: CodeSample }
  /** Run with the shadcn CLI, or with the package manager itself. */
  | { type: "command"; tool: "shadcn" | "add"; args: string }
  | { type: "preview"; item: string }
  /** The agent run whose connection can be broken. */
  | { type: "demo" }
  | { type: "install"; item: string }
  | {
      type: "states";
      rows: Array<{ title: string; meaning: string; cause: string }>;
    }
  | { type: "props"; rows: PropRow[] }
  | { type: "gallery"; items: GalleryItem[] };

export type GalleryItem = {
  name: string;
  path: string;
  title: string;
  description: string;
};

export type DocPage = {
  path: string;
  title: string;
  description: string;
  headings: Heading[];
  blocks: Block[];
  previous: DocLink | null;
  next: DocLink | null;
  /** The code under a preview, by state. */
  samples: Record<string, CodeSample>;
  /** npm packages and files for a manual install. */
  manual: { npm: string[]; files: string[] };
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
