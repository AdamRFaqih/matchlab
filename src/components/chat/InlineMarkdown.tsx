import { Fragment, type ReactNode } from "react";

const TOKEN = /(\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*?\*|`[^`\n]+`)/g;

/**
 * Renders the small subset of Markdown the AI interviewer emits (**bold**, *italic* and `code`)
 * as React nodes. No HTML is ever injected, so untrusted text stays safe; anything that
 * isn't a recognised token is rendered verbatim. Line breaks are kept by the caller's
 * `whitespace-pre-wrap`.
 */
export function InlineMarkdown({ text }: { text: string }) {
  const nodes: ReactNode[] = text.split(TOKEN).map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
      return <em key={i}>{part.slice(1, -1)}</em>;
    }
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
  return <>{nodes}</>;
}
