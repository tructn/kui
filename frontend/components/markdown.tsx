import { useMemo } from "react";

import { type Block, type Inline, parseMarkdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";

/**
 * Renders Markdown as React text nodes. Links show their URL on hover but don't navigate: the app has
 * no opener plugin, and following one would take the webview off the app.
 */
export function Markdown({ source, className }: { source: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div data-slot="markdown" className={cn("flex flex-col gap-2 text-sm leading-relaxed", className)}>
      {blocks.map((block, i) => (
        <BlockNode key={i} block={block} />
      ))}
    </div>
  );
}

function BlockNode({ block }: { block: Block }) {
  switch (block.kind) {
    case "heading": {
      // Sits under a dialog or page title, so even `#` stays a sub-heading.
      const Tag = block.level <= 2 ? "h3" : "h4";
      return (
        <Tag className={cn("font-semibold first:mt-0", block.level <= 2 ? "mt-2 text-base" : "mt-1 text-sm")}>
          <Inlines nodes={block.children} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p>
          <Inlines nodes={block.children} />
        </p>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className={cn("flex flex-col gap-1 pl-5", block.ordered ? "list-decimal" : "list-disc")}>
          {block.items.map((item, i) => (
            <li key={i}>
              <Inlines nodes={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case "code":
      return (
        <pre className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs">
          <code>{block.text}</code>
        </pre>
      );
    case "rule":
      return <hr className="border-border" />;
  }
}

function Inlines({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, i) => <InlineNode key={i} node={node} />);
}

function InlineNode({ node }: { node: Inline }) {
  switch (node.kind) {
    case "text":
      return node.text;
    case "code":
      return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{node.text}</code>;
    case "strong":
      return (
        <strong className="font-semibold">
          <Inlines nodes={node.children} />
        </strong>
      );
    case "em":
      return (
        <em>
          <Inlines nodes={node.children} />
        </em>
      );
    case "link":
      return (
        <span className="text-primary" title={node.href}>
          <Inlines nodes={node.children} />
        </span>
      );
  }
}
