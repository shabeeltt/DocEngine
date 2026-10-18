"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";

interface CodeSnippetBlockProps {
  title?: string;
  code: string;
  language?: string;
}

// reusable code snippet container with one-click copy and polished theme styling
export default function CodeSnippetBlock({
  title,
  code,
  language,
}: CodeSnippetBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy code to clipboard:", err);
    }
  };

  return (
    <div className="border border-theme bg-surface rounded-xl overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-4 py-2.5 bg-surface-subtle border-b border-theme text-xs">
        <div className="flex items-center gap-2">
          {title && (
            <span className="font-bold text-primary tracking-tight text-xs">
              {title}
            </span>
          )}
          {language && (
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-surface border border-theme text-muted">
              {language}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-muted hover:text-primary hover:bg-surface border border-transparent hover:border-theme transition-all cursor-pointer"
          title="Copy code snippet"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-green-500" />
              <span className="text-green-500 font-semibold text-[11px]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-muted" />
              <span className="text-[11px]">Copy Code</span>
            </>
          )}
        </button>
      </div>

      <pre className="p-4 font-mono text-xs text-primary overflow-x-auto leading-relaxed bg-canvas/50">
        {code}
      </pre>
    </div>
  );
}
