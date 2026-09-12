"use client";

import React, { useState, useMemo } from "react";
import { highlightCode } from "@/lib/prism";
import { Check, Copy } from "lucide-react";

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  className?: string;
}

export default function CodeBlock({
  code,
  language = "text",
  filename,
  showLineNumbers = true,
  className = "",
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  // ハイライト済みHTML
  const { html, language: normalizedLang } = useMemo(() => {
    return highlightCode(code, language);
  }, [code, language]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // 行番号生成
  const lines = useMemo(() => code.split("\n"), [code]);
  const displayLineNumbers = showLineNumbers && lines.length > 2;

  return (
    <div
      style={{ color: "#f8fafc", backgroundColor: "#0d1117" }}
      className={`code-block-root my-5 rounded-2xl bg-[#0d1117] border border-[#30363d] shadow-xl overflow-hidden group text-[#f8fafc] not-prose ${className}`}
    >
      {/* ウィンドウヘッダー */}
      <div className="bg-[#161b22] px-4 py-2 text-[11px] font-mono text-slate-400 border-b border-[#30363d] flex items-center justify-between select-none">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56] inline-block" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e] inline-block" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f] inline-block" />
          <span className="ml-2 font-bold tracking-wider text-slate-300">
            {filename || normalizedLang.toUpperCase()}
          </span>
        </div>

        {/* コピーボタン */}
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-slate-400 hover:text-white px-2.5 py-1 rounded-md bg-[#21262d] hover:bg-[#30363d] transition cursor-pointer text-[11px] font-sans font-medium"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400 font-semibold">コピー完了</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>コードをコピー</span>
            </>
          )}
        </button>
      </div>

      {/* コード表示エリア */}
      <div
        style={{ color: "#f8fafc" }}
        className="p-4 sm:p-5 overflow-x-auto text-xs sm:text-[13px] leading-relaxed font-mono flex text-[#f8fafc]"
      >
        {displayLineNumbers && (
          <div
            style={{ color: "#64748b" }}
            className="line-number-gutter pr-4 mr-4 text-slate-500 text-right select-none font-mono"
            aria-hidden="true"
          >
            {lines.map((_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
        )}
        <pre
          style={{ color: "#f8fafc", backgroundColor: "transparent" }}
          className="flex-1 whitespace-pre m-0 p-0 overflow-visible font-mono text-[#f8fafc]"
        >
          <code
            style={{ color: "#f8fafc", backgroundColor: "transparent" }}
            className={`language-${normalizedLang} text-[#f8fafc]`}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </pre>
      </div>
    </div>
  );
}
