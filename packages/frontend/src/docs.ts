import readme from "../../../README.md?raw";
import changelog from "../../../CHANGELOG.md?raw";

const text = "#e6e9ef";
const muted = "#aab4c3";
const border = "#30394a";
const card = "#171c26";
const accent = "#fb923c";

function node<K extends keyof HTMLElementTagNameMap>(tag: K, css: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.style.cssText = css;
  return element;
}

function inline(parent: HTMLElement, source: string): void {
  const token = /(\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/g;
  let offset = 0;
  for (const match of source.matchAll(token)) {
    const index = match.index ?? 0;
    parent.append(document.createTextNode(source.slice(offset, index)));
    if (match[2]) {
      const strong = node("strong", `color:${text};font-weight:700`);
      strong.textContent = match[2];
      parent.append(strong);
    } else if (match[3]) {
      const code = node("code", `color:${accent};background:#242b38;padding:1px 5px;border-radius:4px`);
      code.textContent = match[3];
      parent.append(code);
    } else if (match[4] && match[5]) {
      const url = match[5];
      if (/^https:\/\/[^\s]+$/i.test(url)) {
        const link = node("a", `color:#93c5fd;text-decoration:none`);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = match[4];
        parent.append(link);
      } else {
        parent.append(document.createTextNode(match[4]));
      }
    }
    offset = index + match[0].length;
  }
  parent.append(document.createTextNode(source.slice(offset)));
}

function renderMarkdown(source: string): HTMLElement {
  const article = node("article", `color:${muted};font-size:12.5px;line-height:1.65;overflow-wrap:anywhere`);
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith("```")) {
      const code = node("pre", `white-space:pre-wrap;overflow-wrap:anywhere;background:#10151f;border:1px solid ${border};border-radius:9px;padding:12px;color:#cbd5e1;font-size:11.5px`);
      const body: string[] = [];
      while (++i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i]);
      code.textContent = body.join("\n");
      article.append(code);
      continue;
    }
    if (line === "---") {
      article.append(node("hr", `border:0;border-top:1px solid ${border};margin:20px 0`));
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const element = node(level === 1 ? "h2" : level === 2 ? "h3" : "h4",
        `color:${text};font-size:${level === 1 ? 22 : level === 2 ? 16 : 13}px;margin:${level === 1 ? 0 : 20}px 0 10px;line-height:1.3`);
      inline(element, heading[2]);
      article.append(element);
      continue;
    }
    if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().slice(1, -1).split("|").map((v) => v.trim());
        if (!cells.every((v) => /^:?-{3,}:?$/.test(v))) rows.push(cells);
        i++;
      }
      i--;
      const wrap = node("div", "overflow-x:auto;margin:14px 0");
      const table = node("table", `border-collapse:collapse;width:100%;min-width:500px;color:${muted}`);
      rows.forEach((row, rowIndex) => {
        const tr = document.createElement("tr");
        row.forEach((value) => {
          const cell = node(rowIndex === 0 ? "th" : "td", `border-bottom:1px solid ${border};padding:9px;text-align:left;vertical-align:top;${rowIndex === 0 ? `color:${text};background:#202838` : ""}`);
          inline(cell, value);
          tr.append(cell);
        });
        table.append(tr);
      });
      wrap.append(table);
      article.append(wrap);
      continue;
    }
    const list = /^([-*]|\d+\.)\s+(.+)$/.exec(line);
    if (list) {
      const ordered = /^\d/.test(list[1]);
      const group = node(ordered ? "ol" : "ul", "margin:9px 0 14px;padding-left:22px");
      while (i < lines.length) {
        const item = /^([-*]|\d+\.)\s+(.+)$/.exec(lines[i].trim());
        if (!item || /^\d/.test(item[1]) !== ordered) break;
        const li = node("li", "margin:4px 0");
        inline(li, item[2]);
        group.append(li);
        i++;
      }
      i--;
      article.append(group);
      continue;
    }
    const quote = line.startsWith(">");
    const paragraph = node(quote ? "blockquote" : "p", quote
      ? `margin:14px 0;padding:10px 14px;background:#202838;border-left:3px solid ${accent};border-radius:6px`
      : "margin:0 0 12px");
    inline(paragraph, quote ? line.slice(1).trim() : line);
    article.append(paragraph);
  }
  return article;
}

export function createDocsPanel(): HTMLElement {
  const panel = node("section", `background:${card};border:1px solid ${border};border-radius:12px;padding:18px 20px;max-height:min(62vh,700px);overflow-y:auto`);
  const bar = node("div", "display:flex;gap:8px;margin-bottom:18px");
  const body = document.createElement("div");
  const show = (kind: "README" | "Changelog") => {
    body.replaceChildren(renderMarkdown(kind === "README" ? readme : changelog));
    for (const button of Array.from(bar.querySelectorAll("button"))) {
      button.style.background = button.textContent === kind ? "#f97316" : "#202838";
      button.style.color = button.textContent === kind ? "#111721" : muted;
    }
  };
  for (const kind of ["README", "Changelog"] as const) {
    const button = node("button", `border:1px solid ${border};border-radius:8px;padding:7px 14px;cursor:pointer;font-size:12px;font-weight:700`);
    button.type = "button";
    button.textContent = kind;
    button.addEventListener("click", () => show(kind));
    bar.append(button);
  }
  panel.append(bar, body);
  show("README");
  return panel;
}
