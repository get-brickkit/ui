import { LiveDemo } from "@/components/live-demo";
import type { Block, DocPage } from "@/lib/docs-types";
import { CodeBlock, Command } from "./code";
import { Gallery } from "./gallery";
import { Install } from "./install";
import { Preview } from "./preview";

export function Blocks({ page }: { page: DocPage }) {
  return page.blocks.map((block, index) => (
    <Content key={index} block={block} page={page} />
  ));
}

function Content({ block, page }: { block: Block; page: DocPage }) {
  switch (block.type) {
    case "html":
      return (
        <div
          className="prose"
          dangerouslySetInnerHTML={{ __html: block.html }}
        />
      );
    case "code":
      return <CodeBlock sample={block.sample} />;
    case "command":
      return <Command tool={block.tool} args={block.args} />;
    case "preview":
      return <Preview item={block.item} page={page} />;
    case "demo":
      return <LiveDemo />;
    case "install":
      return <Install item={block.item} page={page} />;
    case "gallery":
      return <Gallery items={block.items} />;
    case "states":
      return (
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">State</th>
              <th scope="col">What it means</th>
              <th scope="col">What leads to it</th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => (
              <tr key={row.title}>
                <th scope="row">{row.title}</th>
                <td dangerouslySetInnerHTML={{ __html: row.meaning }} />
                <td
                  data-label="Comes from:"
                  dangerouslySetInnerHTML={{ __html: row.cause }}
                />
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "props":
      return (
        <table className="doc-table">
          <thead>
            <tr>
              <th scope="col">Prop</th>
              <th scope="col">Type</th>
              <th scope="col">Description</th>
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row) => (
              <tr key={row.name}>
                <th scope="row">
                  <code>{row.name}</code>
                  {row.required ? <span>Required</span> : null}
                </th>
                <td>
                  <code dangerouslySetInnerHTML={{ __html: row.type }} />
                </td>
                <td>
                  <span dangerouslySetInnerHTML={{ __html: row.html }} />
                  {row.initial ? (
                    <>
                      {" "}
                      Default: <code>{row.initial}</code>.
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      );
  }
}
