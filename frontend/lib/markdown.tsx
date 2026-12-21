import { objectHref } from "./api";

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function Markdown({ source }: { source: string }) {
  const blocks = source.split(/\n{2,}/);
  return (
    <div className="markdown">
      {blocks.map((block, i) => {
        const heading = /^(#{1,6})\s+(.*)$/.exec(block.trim());
        if (heading) {
          const level = heading[1].length;
          const text = heading[2].trim();
          const Tag = (`h${Math.min(level + 1, 6)}` as "h2");
          return (
            <Tag key={i} id={slug(text)}>
              {text}
            </Tag>
          );
        }
        return <p key={i}>{renderInline(block)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return <span key={i}>{part}</span>;
    const href = link[2];
    const neo = /^(page|record|file|database):([0-9a-f-]{36})$/i.exec(href);
    return (
      <a key={i} href={neo ? objectHref(neo[1], neo[2]) : href}>
        {link[1]}
      </a>
    );
  });
}
