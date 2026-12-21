import React, { useState } from "react";
import { Check, Copy, Play, Box } from "lucide-react";

interface MessageContentProps {
  content: string;
  onSendToRoblox?: (code: string, label: string) => void;
  onSendToBlender?: (code: string, label: string) => void;
}

type Segment =
  | { type: "text"; text: string }
  | { type: "code"; lang: string; code: string };

function parseSegments(raw: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", text: raw.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "code",
      lang: (match[1] || "text").toLowerCase(),
      code: match[2].replace(/\n$/, ""),
    });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < raw.length) {
    segments.push({ type: "text", text: raw.slice(lastIndex) });
  }
  return segments;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#132544] px-1.5 py-0.5 font-mono text-[12.5px] text-sky-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderProseBlock(block: string, keyPrefix: string) {
  const lines = block.split("\n");
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (idx: number) => {
    if (listItems.length > 0) {
      nodes.push(
        <ul key={`${keyPrefix}-ul-${idx}`} className="my-2 list-disc space-y-1 pl-5 text-slate-200">
          {listItems.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }
    if (/^###\s+/.test(trimmed)) {
      flushList(idx);
      nodes.push(
        <h4 key={`${keyPrefix}-h4-${idx}`} className="mt-4 mb-1.5 text-[15px] font-semibold text-white">
          {renderInline(trimmed.replace(/^###\s+/, ""))}
        </h4>
      );
      return;
    }
    if (/^##\s+/.test(trimmed)) {
      flushList(idx);
      nodes.push(
        <h3 key={`${keyPrefix}-h3-${idx}`} className="mt-4 mb-1.5 text-base font-semibold text-white">
          {renderInline(trimmed.replace(/^##\s+/, ""))}
        </h3>
      );
      return;
    }
    if (/^#\s+/.test(trimmed)) {
      flushList(idx);
      nodes.push(
        <h2 key={`${keyPrefix}-h2-${idx}`} className="mt-4 mb-2 text-lg font-semibold text-white">
          {renderInline(trimmed.replace(/^#\s+/, ""))}
        </h2>
      );
      return;
    }
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^([-*]|\d+\.)\s+/, ""));
      return;
    }
    flushList(idx);
    nodes.push(
      <p key={`${keyPrefix}-p-${idx}`} className="my-2 leading-[1.65] text-slate-200">
        {renderInline(line)}
      </p>
    );
  });

  flushList(lines.length);
  return nodes;
}

export const MessageContent: React.FC<MessageContentProps> = ({
  content,
  onSendToRoblox,
  onSendToBlender,
}) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const segments = parseSegments(content);

  const handleCopy = async (code: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-2 text-[14.5px]">
      {segments.map((seg, idx) => {
        if (seg.type === "text") {
          return <div key={idx}>{renderProseBlock(seg.text, `seg-${idx}`)}</div>;
        }
        const isLuau = ["lua", "luau", "roblox"].includes(seg.lang);
        const isPython = ["py", "python", "bpy", "blender"].includes(seg.lang);
        const displayLang = isLuau ? "Luau" : isPython ? "Python (bpy)" : seg.lang || "code";

        return (
          <div
            key={idx}
            className="my-3 overflow-hidden rounded-xl border border-[#1E355E] bg-[#071020]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#192D52] bg-[#0C182E] px-3.5 py-2">
              <span className="font-mono text-[11.5px] font-medium text-sky-300">
                {displayLang}
              </span>
              <div className="flex items-center gap-1.5">
                {isLuau && onSendToRoblox && (
                  <button
                    type="button"
                    onClick={() => onSendToRoblox(seg.code, "AI Luau Script")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-600/90 px-2.5 py-1 text-[11.5px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="h-3 w-3" />
                    Send to Studio
                  </button>
                )}
                {isPython && onSendToBlender && (
                  <button
                    type="button"
                    onClick={() => onSendToBlender(seg.code, "AI Blender Script")}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-600/90 px-2.5 py-1 text-[11.5px] font-medium text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Box className="h-3 w-3" />
                    Send to Blender
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(seg.code, idx)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-slate-300 transition-colors hover:bg-[#172B4E] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="overflow-x-auto p-3.5 text-[12.5px] leading-relaxed text-slate-100">
              <code>{seg.code}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
};
