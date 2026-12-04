"use client";

import { useRef, useState } from "react";

interface VariableFieldProps {
  value: string;
  onChange: (value: string) => void;
  // variable names to suggest after "{{"
  variables: string[];
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  className?: string;
}

// text input that suggests variable names after typing "{{".
// arrow keys pick, enter or tab inserts, escape closes the list.
export default function VariableField({
  value,
  onChange,
  variables,
  multiline,
  rows = 3,
  placeholder,
  className = "",
}: VariableFieldProps) {
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // text typed after "{{", null when no list should show
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const matches =
    query === null
      ? []
      : variables.filter((v) => v.toLowerCase().startsWith(query.toLowerCase())).slice(0, 6);

  const handleChange = (text: string, caret: number) => {
    onChange(text);
    const open = text.slice(0, caret).match(/\{\{\s*([\w-]*)$/);
    setQuery(open ? open[1] : null);
    setActiveIndex(0);
  };

  const insert = (name: string) => {
    const input = inputRef.current;
    const caret = input?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/\{\{\s*[\w-]*$/, `{{${name}}}`);
    // drop the rest of a half typed name and an existing closing "}}"
    const after = value.slice(caret).replace(/^[\w-]*\s*\}\}/, "");
    onChange(before + after);
    setQuery(null);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(before.length, before.length);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (matches.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + step + matches.length) % matches.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      insert(matches[activeIndex]);
    } else if (e.key === "Escape") {
      // close the list only, not the panel or dialog around it
      e.stopPropagation();
      setQuery(null);
    }
  };

  const shared = {
    ref: inputRef,
    value,
    placeholder,
    spellCheck: false,
    onKeyDown: handleKeyDown,
    onBlur: () => setQuery(null),
    className,
  };

  return (
    <div className="relative">
      {multiline ? (
        <textarea
          {...shared}
          rows={rows}
          onChange={(e) => handleChange(e.target.value, e.target.selectionStart)}
        />
      ) : (
        <input
          {...shared}
          type="text"
          onChange={(e) => handleChange(e.target.value, e.target.selectionStart ?? e.target.value.length)}
        />
      )}

      {matches.length > 0 && (
        <ul className="absolute z-20 left-0 right-0 mt-1 py-1 rounded-md border border-theme bg-surface shadow-lg text-xs">
          {matches.map((name, i) => (
            <li key={name}>
              <button
                type="button"
                // mouse down keeps the focus in the field, so blur does not close the list first
                onMouseDown={(e) => {
                  e.preventDefault();
                  insert(name);
                }}
                className={`w-full text-left px-2.5 py-1 font-mono cursor-pointer ${
                  i === activeIndex ? "bg-surface-subtle text-primary" : "text-muted"
                }`}
              >
                {`{{${name}}}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
