import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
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
    <VStack gap={3}>
      {blocks.map((block, i) => {
        const heading = /^(#{1,6})\s+(.*)$/.exec(block.trim());
        if (heading) {
          const level = Math.min(heading[1].length + 1, 6) as 2 | 3 | 4 | 5 | 6;
          const text = heading[2].trim();
          return (
            <Heading key={i} id={slug(text)} level={level}>
              {text}
            </Heading>
          );
        }
        return (
          <Text key={i} as="p">
            {renderInline(block)}
          </Text>
        );
      })}
    </VStack>
  );
}

function renderInline(text: string) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return part;
    const href = link[2];
    const neo = /^(page|record|file|database):([0-9a-f-]{36})$/i.exec(href);
    return (
      <Link key={i} href={neo ? objectHref(neo[1], neo[2]) : href}>
        {link[1]}
      </Link>
    );
  });
}
