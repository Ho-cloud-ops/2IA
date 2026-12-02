/**
 * Rendu Markdown minimaliste et sûr (échappement HTML systématique).
 * Couvre ce que produisent réellement les LLM : titres, gras/italique, code
 * inline, blocs de code, listes, tableaux, citations, liens et paragraphes.
 */

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inline(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, (_m, c: string) => `<code>${c}</code>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
  );
  return out;
}

export function renderMarkdown(source: string): string {
  const lines = source.split(/\r?\n/);
  const html: string[] = [];
  let i = 0;
  let listType: "ul" | "ol" | null = null;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(" ")).replace(/&lt;br\s*\/?&gt;/g, "<br />")}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };

  while (i < lines.length) {
    const raw = lines[i]!;
    const line = raw.trimEnd();

    // Bloc de code
    const fence = line.trim().match(/^```(\w+)?/);
    if (fence) {
      flushParagraph();
      flushList();
      const lang = fence[1] ?? "";
      const buffer: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i]!.trim())) {
        buffer.push(lines[i]!);
        i++;
      }
      i++;
      html.push(
        `<pre data-lang="${lang}"><code>${escapeHtml(buffer.join("\n"))}</code></pre>`,
      );
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      i++;
      continue;
    }

    // Tableau
    if (/^\|.*\|$/.test(line.trim()) && lines[i + 1] && /^[\s|:-]+$/.test(lines[i + 1]!)) {
      flushParagraph();
      flushList();
      const cells = (row: string) =>
        row
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i]!.trim())) {
        body.push(cells(lines[i]!));
        i++;
      }
      html.push("<table>");
      html.push(`<thead><tr>${head.map((h) => `<th>${inline(h)}</th>`).join("")}</tr></thead>`);
      html.push(
        `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody>`,
      );
      html.push("</table>");
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(4, heading[1]!.length + 2);
      html.push(`<h${level}>${inline(heading[2]!)}</h${level}>`);
      i++;
      continue;
    }

    if (/^>\s?/.test(line)) {
      flushParagraph();
      flushList();
      html.push(`<blockquote>${inline(line.replace(/^>\s?/, ""))}</blockquote>`);
      i++;
      continue;
    }

    const bullet = line.match(/^[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (listType !== "ul") {
        flushList();
        html.push("<ul>");
        listType = "ul";
      }
      html.push(`<li>${inline(bullet[1]!)}</li>`);
      i++;
      continue;
    }

    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (listType !== "ol") {
        flushList();
        html.push("<ol>");
        listType = "ol";
      }
      html.push(`<li>${inline(ordered[1]!)}</li>`);
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      flushParagraph();
      flushList();
      html.push("<hr />");
      i++;
      continue;
    }

    flushList();
    paragraph.push(line.trim());
    i++;
  }

  flushParagraph();
  flushList();
  return html.join("\n");
}
