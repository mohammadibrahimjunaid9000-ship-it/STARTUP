"use client";

import katex from "katex";
import { useMemo } from "react";

interface MathTextProps {
  text: string | null | undefined;
  className?: string;
}

type Segment =
  | { type: "text"; content: string }
  | { type: "math"; content: string; display: boolean };

const MATH_TOKEN_REGEX =
  /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\\])+\$)/g;

function parseSegments(input: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(MATH_TOKEN_REGEX)) {
    const index = match.index ?? 0;
    const token = match[0];

    if (index > lastIndex) {
      segments.push({
        type: "text",
        content: input.slice(lastIndex, index),
      });
    }

    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({
        type: "math",
        content: token.slice(2, -2).trim(),
        display: true,
      });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({
        type: "math",
        content: token.slice(2, -2).trim(),
        display: true,
      });
    } else if (token.startsWith("\\(") && token.endsWith("\\)")) {
      segments.push({
        type: "math",
        content: token.slice(2, -2).trim(),
        display: false,
      });
    } else if (token.startsWith("$") && token.endsWith("$")) {
      segments.push({
        type: "math",
        content: token.slice(1, -1).trim(),
        display: false,
      });
    }

    lastIndex = index + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: "text",
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

function renderLatex(latex: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return null;
  }
}

export function MathText({ text, className = "" }: MathTextProps) {
  const segments = useMemo(() => {
    if (!text) return [];
    return parseSegments(text);
  }, [text]);

  if (!text) return null;

  return (
    <span className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>
      {segments.map((segment, idx) => {
        if (segment.type === "text") {
          return <span key={idx}>{segment.content}</span>;
        }

        const html = renderLatex(segment.content, segment.display);
        if (!html) {
          return (
            <code key={idx} className="font-mono text-xs px-1">
              {segment.content}
            </code>
          );
        }

        if (segment.display) {
          return (
            <span
              key={idx}
              className="block my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        return (
          <span
            key={idx}
            className="inline-block align-middle mx-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
