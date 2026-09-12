import Prism from "prismjs";

// 主要言語の構文定義をロード
import "prismjs/components/prism-javascript";
import "prismjs/components/prism-typescript";
import "prismjs/components/prism-jsx";
import "prismjs/components/prism-tsx";
import "prismjs/components/prism-python";
import "prismjs/components/prism-sql";
import "prismjs/components/prism-bash";
import "prismjs/components/prism-yaml";
import "prismjs/components/prism-json";
import "prismjs/components/prism-docker";
import "prismjs/components/prism-markdown";
import "prismjs/components/prism-css";

const LANG_MAP: Record<string, string> = {
  js: "javascript",
  javascript: "javascript",
  ts: "typescript",
  typescript: "typescript",
  jsx: "jsx",
  tsx: "tsx",
  py: "python",
  python: "python",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  yaml: "yaml",
  json: "json",
  docker: "docker",
  dockerfile: "docker",
  md: "markdown",
  markdown: "markdown",
  css: "css",
  html: "markup",
  xml: "markup",
};

/**
 * コードを指定言語でシンタックスハイライトして HTML 文字列を返す
 */
export function highlightCode(code: string, rawLang?: string): { html: string; language: string } {
  if (!code) return { html: "", language: "text" };

  const normalized = (rawLang || "").toLowerCase().trim();
  const langKey = LANG_MAP[normalized] || normalized;

  if (langKey && Prism.languages[langKey]) {
    try {
      const highlighted = Prism.highlight(code, Prism.languages[langKey], langKey);
      return { html: highlighted, language: langKey };
    } catch (e) {
      console.warn("Failed to highlight code with Prism:", e);
    }
  }

  // フォールバック: HTMLエスケープしてそのまま返す
  const escaped = code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return { html: escaped, language: rawLang || "text" };
}
