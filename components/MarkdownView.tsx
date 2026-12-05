import { Fragment, type ReactNode } from 'react';

import { type Block, type Inline, parseMarkdown } from '@/lib/simple-markdown';

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === 'text') return <Fragment key={index}>{node.text}</Fragment>;
    if (node.type === 'strong') return <strong key={index}>{renderInline(node.children)}</strong>;
    if (node.type === 'code') return <code key={index}>{node.text}</code>;
    const external = node.href.startsWith('https://');
    return (
      <a
        key={index}
        href={node.href}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {renderInline(node.children)}
      </a>
    );
  });
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${block.level}` as 'h2' | 'h3' | 'h4';
      return <Tag key={index}>{renderInline(block.children)}</Tag>;
    }
    case 'paragraph':
      return <p key={index}>{renderInline(block.children)}</p>;
    case 'quote':
      return <blockquote key={index}>{renderInline(block.children)}</blockquote>;
    case 'code':
      return (
        <pre key={index}>
          <code>{block.text}</code>
        </pre>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      return (
        <Tag key={index}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item)}</li>
          ))}
        </Tag>
      );
    }
    case 'table':
      return (
        <div className="markdownTableWrap" key={index}>
          <table>
            <thead>
              <tr>
                {block.header.map((cell, cellIndex) => (
                  <th key={cellIndex}>{renderInline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{renderInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return null;
  }
}

export default function MarkdownView({ source, className }: { source: string; className?: string }) {
  return <div className={className ? `markdownView ${className}` : 'markdownView'}>{parseMarkdown(source).map(renderBlock)}</div>;
}
