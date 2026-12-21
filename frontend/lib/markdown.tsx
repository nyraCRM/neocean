import { Blockquote } from "@astryxdesign/core/Blockquote";
import { Code } from "@astryxdesign/core/Code";
import { CodeBlock } from "@astryxdesign/core/CodeBlock";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { Link } from "@astryxdesign/core/Link";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { objectHref } from "./api";
import {
  type InlinePiece,
  type ListItem as ParsedListItem,
  parseBlocks,
  parseInline,
  slug,
} from "./markdown-blocks";

/** `page:<uuid>` and friends resolve to the in-app object route. */
function resolveHref(href: string): string {
  const neo = /^(page|record|file|database):([0-9a-f-]{36})$/i.exec(href);
  return neo ? objectHref(neo[1], neo[2]) : href;
}

function Inline({ text }: { text: string }) {
  const pieces: InlinePiece[] = parseInline(text);
  if (pieces.length === 1 && pieces[0].kind === "text") {
    return <>{pieces[0].text}</>;
  }
  return (
    <>
      {pieces.map((piece, i) => {
        if (piece.kind === "link") {
          return (
            <Link key={i} href={resolveHref(piece.href)}>
              {piece.text}
            </Link>
          );
        }
        if (piece.kind === "code") {
          return (
            <Code key={i} size="inherit">
              {piece.text}
            </Code>
          );
        }
        if (piece.kind === "strong") {
          return (
            <Text key={i} type="inherit" weight="bold">
              {piece.text}
            </Text>
          );
        }
        if (piece.kind === "em") {
          return (
            <Text key={i} type="inherit" style={{ fontStyle: "italic" }}>
              {piece.text}
            </Text>
          );
        }
        return <Text key={i} type="inherit">{piece.text}</Text>;
      })}
    </>
  );
}

/**
 * One list item plus, indented beneath it, the child list it contains.
 * `paddingInlineStart` is the indent; nested items recurse through the same
 * structure, so depth is unbounded without a raw layout element.
 */
function ListItems({ items, ordered }: { items: ParsedListItem[]; ordered: boolean }) {
  return (
    <VStack gap={1}>
      {items.map((item, i) => (
        <VStack key={i} gap={1}>
          <List listStyle={ordered ? "decimal" : "disc"}>
            <ListItem label={<Inline text={item.text} />} />
          </List>
          {item.children.length ? (
            <VStack paddingInlineStart={4}>
              <ListItems items={item.children} ordered={ordered} />
            </VStack>
          ) : null}
        </VStack>
      ))}
    </VStack>
  );
}

export function Markdown({ source }: { source: string }) {
  const blocks = parseBlocks(source);
  return (
    <VStack gap={3}>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading": {
            // Page title is h1, so a body's `#` starts at h2.
            const level = Math.min(block.level + 1, 6) as 2 | 3 | 4 | 5 | 6;
            return (
              <Heading key={i} id={slug(block.text)} level={level}>
                {block.text}
              </Heading>
            );
          }
          case "code":
            return (
              <CodeBlock
                key={i}
                code={block.code}
                language={block.language}
                hasLineNumbers={block.code.split("\n").length > 3}
                isCollapsible={block.code.split("\n").length > 24}
              />
            );
          case "quote":
            return (
              <Blockquote key={i}>
                <Inline text={block.text} />
              </Blockquote>
            );
          case "rule":
            return <Divider key={i} />;
          case "list":
            return <ListItems key={i} items={block.items} ordered={block.ordered} />;
          case "paragraph":
            return (
              <Text key={i} as="p">
                <Inline text={block.text} />
              </Text>
            );
        }
      })}
    </VStack>
  );
}
