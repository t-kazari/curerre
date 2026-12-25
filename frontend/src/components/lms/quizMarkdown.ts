const KNOWN_CODE_LANGUAGES = new Set([
  "js",
  "javascript",
  "ts",
  "typescript",
  "jsx",
  "tsx",
  "py",
  "python",
  "sql",
  "sh",
  "bash",
  "shell",
  "zsh",
  "yml",
  "yaml",
  "json",
  "docker",
  "dockerfile",
  "md",
  "markdown",
  "css",
  "scss",
  "sass",
  "less",
  "html",
  "xml",
  "svg",
  "http",
  "nginx",
  "graphql",
  "gql",
  "c",
  "cpp",
  "c++",
  "cs",
  "csharp",
  "c#",
  "objc",
  "objective-c",
  "go",
  "golang",
  "rust",
  "rs",
  "java",
  "kotlin",
  "kt",
  "swift",
  "ruby",
  "rb",
  "php",
  "perl",
  "lua",
  "r",
  "scala",
  "dart",
  "elixir",
  "erlang",
  "haskell",
  "clojure",
  "powershell",
  "ps1",
  "pwsh",
  "bat",
  "cmd",
  "hcl",
  "terraform",
  "tf",
  "toml",
  "ini",
  "env",
  "csv",
  "makefile",
  "cmake",
  "diff",
  "patch",
  "mermaid",
  "vue",
  "svelte",
  "prisma",
  "proto",
  "protobuf",
  "regex",
  "text",
  "txt",
  "plain",
  "plaintext",
  "console",
  "log",
  "output",
]);

const LANG_TOKEN_PATTERN = /^[A-Za-z][A-Za-z0-9_+#.-]*$/;
const BINARY_OPERATOR_START_PATTERN =
  /^(?:==|!=|<=|>=|\+=|-=|\*=|\/=|%=|=|\+|-(?:\s|$)|\*|\/|%|\.|\[|\(|:|,)/;

/**
 * 連続4個以上のバッククォートを避けつつ、次の正確なトリプルバッククォート(```)の位置を返す
 */
function findTripleBacktick(line: string, fromIndex: number): number {
  let idx = fromIndex;
  while (idx <= line.length - 3) {
    if (
      line[idx] === "`" &&
      line[idx + 1] === "`" &&
      line[idx + 2] === "`"
    ) {
      let runEnd = idx + 3;
      while (runEnd < line.length && line[runEnd] === "`") {
        runEnd += 1;
      }
      const runLength = runEnd - idx;
      if (runLength === 3) {
        return idx;
      }
      idx = runEnd;
      continue;
    }
    idx += 1;
  }
  return -1;
}

/**
 * 改行なしインラインフェンス内部（``` と ``` の間）から言語識別子とコード本体を安全に分離する
 */
function splitInlineFenceContent(inner: string): { lang: string; code: string } {
  // 開始 ``` の直後が空白なら言語指定なし（例: ``` echo hi ```）
  if (inner.length === 0 || /^\s/.test(inner)) {
    return { lang: "", code: inner.trim() };
  }

  const trimmed = inner.trim();
  const spaceMatch = trimmed.match(/^(\S+)\s+([\s\S]*)$/);
  if (!spaceMatch) {
    if (
      LANG_TOKEN_PATTERN.test(trimmed) &&
      KNOWN_CODE_LANGUAGES.has(trimmed.toLowerCase())
    ) {
      return { lang: trimmed, code: "" };
    }
    return { lang: "", code: trimmed };
  }

  const firstToken = spaceMatch[1];
  const rest = spaceMatch[2].trim();

  if (
    LANG_TOKEN_PATTERN.test(firstToken) &&
    KNOWN_CODE_LANGUAGES.has(firstToken.toLowerCase()) &&
    !BINARY_OPERATOR_START_PATTERN.test(rest)
  ) {
    return { lang: firstToken, code: rest };
  }

  return { lang: "", code: trimmed };
}

/**
 * クイズ設問・選択肢・解説テキスト内のコードフェンスを標準 Markdown 形式へ正規化する。
 * - 既存の複数行コードフェンス（```lang\n...\n```）はそのまま維持する
 * - 改行なしのインラインコードフェンス（```python ... ``` / ```bash ... ``` / ``` code ```）を
 *   前後と開始フェンス直後に改行を入れた標準ブロックへ変換する
 * - 単一バッククォート（`a[:]` 等）は変更しない
 */
export function normalizeQuizMarkdown(text: string): string {
  if (!text || !text.includes("```")) {
    return text;
  }

  const normalized = text.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const output: string[] = [];
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();

    if (inFence) {
      if (trimmed === "```") {
        output.push(line);
        inFence = false;
        continue;
      }

      if (trimmed.startsWith("```") && !trimmed.startsWith("````")) {
        const leadingWhitespace = line.slice(0, line.indexOf("```"));
        const trailing = trimmed.slice(3).trim();
        output.push(`${leadingWhitespace}\`\`\``);
        inFence = false;
        if (trailing.length > 0) {
          const normalizedTrailing = normalizeQuizMarkdown(trailing);
          output.push(normalizedTrailing);
        }
        continue;
      }

      output.push(line);
      continue;
    }

    const firstFenceIdx = findTripleBacktick(line, 0);
    if (firstFenceIdx === -1) {
      output.push(line);
      continue;
    }

    // 通常の複数行コードフェンス開始行はそのまま維持する
    if (
      trimmed.startsWith("```") &&
      !trimmed.startsWith("````") &&
      findTripleBacktick(line, firstFenceIdx + 3) === -1
    ) {
      output.push(line);
      inFence = true;
      continue;
    }

    let cursor = 0;
    let openIdx = firstFenceIdx;
    let emittedFence = false;

    while (openIdx !== -1) {
      const before = line.slice(cursor, openIdx);
      const closeIdx = findTripleBacktick(line, openIdx + 3);

      if (closeIdx !== -1) {
        if (before.trim().length > 0) {
          output.push(emittedFence ? before.trim() : before.trimEnd());
        }
        const inner = line.slice(openIdx + 3, closeIdx);
        const { lang, code } = splitInlineFenceContent(inner);
        output.push(`\`\`\`${lang}`);
        if (code.length > 0) {
          output.push(code);
        }
        output.push("```");
        emittedFence = true;
        cursor = closeIdx + 3;
        openIdx = findTripleBacktick(line, cursor);
      } else {
        if (before.trim().length > 0) {
          output.push(emittedFence ? before.trim() : before.trimEnd());
        }
        output.push(line.slice(openIdx));
        inFence = true;
        cursor = line.length;
        break;
      }
    }

    if (cursor < line.length) {
      const tail = line.slice(cursor);
      if (tail.trim().length > 0) {
        output.push(emittedFence ? tail.trimStart() : tail);
      }
    }
  }

  return output.join("\n");
}

/**
 * テキストにコードフェンスブロック（複数行または改行なしインライン形式）が含まれるか判定する
 */
export function hasFencedCodeBlock(text: string): boolean {
  if (!text || !text.includes("```")) {
    return false;
  }

  const normalized = normalizeQuizMarkdown(text);
  const lines = normalized.split("\n");
  let fenceCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```") && !trimmed.startsWith("````")) {
      fenceCount += 1;
      if (fenceCount >= 2) {
        return true;
      }
    }
  }

  return false;
}
