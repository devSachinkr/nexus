
import { Children, isValidElement, useState } from "react";
import type { ReactNode } from "react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";

import "highlight.js/styles/github-dark.css";

interface MarkdownMessageProps {
  content: string;
}

interface CodeBlockProps {
  className?: string;
  children?: ReactNode;
}

/**
 * Extracts plain source text from React elements.
 * This preserves code even after rehype-highlight
 * wraps tokens inside nested span elements.
 */
function extractCodeText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (
        typeof child === "string" ||
        typeof child === "number"
      ) {
        return String(child);
      }

      if (isValidElement<{ children?: ReactNode }>(child)) {
        return extractCodeText(child.props.children);
      }

      return "";
    })
    .join("");
}

function CodeBlock({ className, children }: CodeBlockProps) {
  const [copyStatus, setCopyStatus] = useState<
    "idle" | "copied" | "error"
  >("idle");

  const language =
    className?.match(/language-([\w-]+)/)?.[1] ?? "code";

  const code = extractCodeText(children).replace(/\n$/, "");

  const isBlock = Boolean(className) || code.includes("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus("copied");

      window.setTimeout(() => {
        setCopyStatus("idle");
      }, 2000);
    } catch {
      setCopyStatus("error");
    }
  };

  if (!isBlock) {
    return (
      <code className="markdown-inline-code">
        {children}
      </code>
    );
  }

  return (
    <div className="markdown-code-block">
      <div className="markdown-code-header">
        <span className="markdown-code-language">
          {language}
        </span>

        <button
          type="button"
          className="markdown-copy-button"
          onClick={handleCopy}
          aria-label="Copy code"
        >
          {copyStatus === "copied"
            ? "Copied"
            : copyStatus === "error"
              ? "Copy failed"
              : "Copy"}
        </button>
      </div>

      <pre className="markdown-code-pre">
        <code className={className}>
          {children}
        </code>
      </pre>
    </div>
  );
}

export default function MarkdownMessage({
  content,
}: MarkdownMessageProps) {
  return (
    <div className="markdown-message">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          code: ({ className, children }) => (
            <CodeBlock
              className={className}
              children={children}
            />
          ),

          pre: ({ children }) => <>{children}</>,

          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
            </a>
          ),

          img: ({ alt }) => (
            <span className="markdown-image-placeholder">
              [Image: {alt || "Image"}]
            </span>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

