import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

/**
 * Renders text with proper math notation support.
 * Supports LaTeX inline ($...$) and block ($$...$$), plus
 * markdown for **bold**, *italics*, and _underline_-style emphasis.
 */
export function MathText({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`math-text ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <span>{children}</span>,
          // render underscores as underline when using <u> tag
        }}
      >
        {children}
      </ReactMarkdown>
    </span>
  );
}
