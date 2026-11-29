import React from "react";

/*
 * Shows page text written in Admin > Website Pages. Supported formatting:
 *   ## Heading        ### Sub-heading      - bullet       1. numbered item
 *   **bold**   *italic*   [link text](https://address or /page)
 * A blank line starts a new paragraph. Everything is rendered as plain React
 * elements (no raw HTML), so typed text can never run as code on the website.
 */

const SAFE_URL = /^(?:\/(?!\/)|https?:\/\/|mailto:|tel:)/i;
const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g;

export const renderInline = (text, keyPrefix = "i") =>
  String(text || "")
    .split(INLINE)
    .filter((part) => part !== "")
    .map((part, index) => {
      const key = `${keyPrefix}-${index}`;
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return <strong key={key} className="font-semibold text-[#1A1D64]">{part.slice(2, -2)}</strong>;
      }
      const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (link) {
        const [, label, url] = link;
        if (!SAFE_URL.test(url)) return <span key={key}>{label}</span>;
        const external = /^https?:\/\//i.test(url);
        return (
          <a key={key} href={url} className="font-medium text-[#2E3192] underline underline-offset-2" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {label}
          </a>
        );
      }
      if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }
      return <React.Fragment key={key}>{part}</React.Fragment>;
    });

export const parseBlocks = (source) => {
  const blocks = [];
  let paragraph = [];
  let list = null;
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: "p", text: paragraph.join(" ") });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };
  for (const raw of String(source || "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    const bullet = line.match(/^[-*]\s+(.*)$/);
    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (heading) {
      flushParagraph(); flushList();
      blocks.push({ type: heading[1].length === 2 ? "h2" : "h3", text: heading[2] });
    } else if (bullet || numbered) {
      flushParagraph();
      const type = bullet ? "ul" : "ol";
      if (!list || list.type !== type) { flushList(); list = { type, items: [] }; }
      list.items.push((bullet || numbered)[1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return blocks;
};

const RichText = ({ source, className = "" }) => (
  <div className={`space-y-4 text-[15px] leading-7 text-gray-700 sm:text-base ${className}`}>
    {parseBlocks(source).map((block, index) => {
      const key = `b-${index}`;
      if (block.type === "h2") return <h2 key={key} className="pt-4 text-2xl font-semibold text-[#2E3192]">{renderInline(block.text, key)}</h2>;
      if (block.type === "h3") return <h3 key={key} className="pt-2 text-lg font-semibold text-[#1A1D64]">{renderInline(block.text, key)}</h3>;
      if (block.type === "ul" || block.type === "ol") {
        const Tag = block.type;
        return (
          <Tag key={key} className={`space-y-2 pl-6 ${block.type === "ul" ? "list-disc marker:text-[#F9B233]" : "list-decimal marker:font-semibold marker:text-[#2E3192]"}`}>
            {block.items.map((item, i) => <li key={`${key}-${i}`}>{renderInline(item, `${key}-${i}`)}</li>)}
          </Tag>
        );
      }
      return <p key={key}>{renderInline(block.text, key)}</p>;
    })}
  </div>
);

export default RichText;
