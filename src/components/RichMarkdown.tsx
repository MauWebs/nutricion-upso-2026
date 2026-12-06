import React from 'react';

interface RichMarkdownProps {
  content: string;
  variant?: 'light' | 'dark';
}

function renderInlineTokens(text: string, variant: 'light' | 'dark'): React.ReactNode[] {
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(regex);

  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className={
            variant === 'dark'
              ? "inline rounded-[6px] border border-[#282a2c] bg-[#282a2c] px-[6px] py-[1px] font-['Inter',sans-serif] text-[12px] font-medium text-[#bcbcbc]"
              : "inline rounded-[6px] border border-[#DDE2E7] bg-[#EEF1F4] px-[6px] py-[1px] font-['Inter',sans-serif] text-[12px] font-medium text-[#1F2328]"
          }
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={idx}
          className={variant === 'dark' ? 'font-semibold text-white' : 'font-semibold text-[#1f1f1f]'}
        >
          {renderInlineTokens(part.slice(2, -2), variant)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {renderInlineTokens(part.slice(1, -1), variant)}
        </em>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('|');
}

function isTableSeparator(line: string): boolean {
  const cells = line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|');
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c.trim()));
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/** Renderizador limpio en React JSX con jerarquía marcada (h1 grande), respiro amplio entre párrafos y chips con backticks. */
export function RichMarkdown({ content, variant = 'dark' }: RichMarkdownProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];

  let paragraphBuf: string[] = [];
  let listBuf: Array<{ text: string; indent: number }> = [];
  let listOrdered = false;
  let tableBuf: string[] = [];
  let quoteBuf: string[] = [];
  let codeBuf: string[] | null = null;
  let k = 0;

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = paragraphBuf.join(' ').trim();
    if (joined) {
      nodes.push(
        <p key={`p-${k++}`} className="leading-[1.72] tracking-[0.005em]">
          {renderInlineTokens(joined, variant)}
        </p>,
      );
    }
    paragraphBuf = [];
  };

  const flushQuote = () => {
    if (quoteBuf.length === 0) return;
    const joined = quoteBuf.join(' ').trim();
    if (joined) {
      nodes.push(
        <blockquote
          key={`q-${k++}`}
          className={`my-3 border-l-[3px] pl-3 py-2 rounded-r-[8px] text-[12.5px] leading-[1.68] ${
            variant === 'dark'
              ? 'border-[#A8C7FA] bg-[#1E1F20] text-[#E3E3E3]'
              : 'border-[#2B8A7E] bg-[#f4f7fb] text-[#303030]'
          }`}
        >
          {renderInlineTokens(joined, variant)}
        </blockquote>,
      );
    }
    quoteBuf = [];
  };

  const flushList = () => {
    if (listBuf.length === 0) return;
    const Tag = listOrdered ? 'ol' : 'ul';
    nodes.push(
      <Tag
        key={`l-${k++}`}
        className={`my-2 space-y-2.5 pl-4 ${listOrdered ? 'list-decimal' : 'list-disc'}`}
      >
        {listBuf.map((item, idx) => (
          <li
            key={idx}
            className={`leading-[1.68] ${item.indent > 0 ? 'ml-3.5' : ''}`}
          >
            {renderInlineTokens(item.text, variant)}
          </li>
        ))}
      </Tag>,
    );
    listBuf = [];
  };

  const flushTable = () => {
    if (tableBuf.length === 0) return;
    const dataRows = tableBuf.filter((r) => !isTableSeparator(r));
    if (dataRows.length === 0) {
      tableBuf = [];
      return;
    }
    const headers = parseTableCells(dataRows[0]);
    const body = dataRows.slice(1).map(parseTableCells);
    nodes.push(
      <div
        key={`t-${k++}`}
        className={`w-full overflow-x-auto rounded-[8px] border my-3 ${
          variant === 'dark' ? 'border-[#333537] bg-[#1E1F20]' : 'border-[#e3e3e3] bg-white'
        }`}
      >
        <table className="w-full border-collapse text-left text-[12.5px] leading-[1.55]">
          <thead>
            <tr className={variant === 'dark' ? 'bg-[#282A2C]' : 'bg-[#f7f7f7]'}>
              {headers.map((h, i) => (
                <th
                  key={i}
                  className={`px-3 py-2 font-semibold border-b ${
                    variant === 'dark'
                      ? 'text-white border-[#333537]'
                      : 'text-[#303030] border-[#e3e3e3]'
                  }`}
                >
                  {renderInlineTokens(h, variant)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={`px-3 py-2 border-b last:border-b-0 align-top ${
                      variant === 'dark'
                        ? 'text-[#CECECE] border-[#282A2C]'
                        : 'text-[#4a4a4a] border-[#f1f1f1]'
                    }`}
                  >
                    {renderInlineTokens(cell, variant)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
    tableBuf = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      flushParagraph();
      flushQuote();
      flushList();
      flushTable();
      if (codeBuf === null) {
        codeBuf = [];
      } else {
        nodes.push(
          <pre
            key={`pre-${k++}`}
            className={`my-3 overflow-x-auto rounded-[8px] border p-3 font-mono text-[12px] leading-[1.55] ${
              variant === 'dark'
                ? 'border-[#333537] bg-[#1E1F20] text-[#bcbcbc]'
                : 'border-[#dde2e7] bg-[#f4f6f8] text-[#1f2328]'
            }`}
          >
            <code>{codeBuf.join('\n')}</code>
          </pre>,
        );
        codeBuf = null;
      }
      continue;
    }

    if (codeBuf !== null) {
      codeBuf.push(rawLine);
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      flushQuote();
      flushList();
      flushTable();
      continue;
    }

    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushParagraph();
      flushQuote();
      flushList();
      flushTable();
      nodes.push(
        <hr
          key={`hr-${k++}`}
          className={variant === 'dark' ? 'border-[#282A2C] my-4' : 'border-[#ececec] my-4'}
        />,
      );
      continue;
    }

    if (trimmed.startsWith('> ')) {
      flushParagraph();
      flushList();
      flushTable();
      quoteBuf.push(trimmed.slice(2));
      continue;
    }
    flushQuote();

    if (isTableRow(trimmed)) {
      flushParagraph();
      flushList();
      tableBuf.push(trimmed);
      continue;
    }
    flushTable();

    if (trimmed.startsWith('### ')) {
      flushParagraph();
      flushList();
      nodes.push(
        <h3
          key={`h3-${k++}`}
          className={`pt-2.5 text-[13.5px] font-semibold leading-[1.4] ${
            variant === 'dark' ? 'text-[#A8C7FA]' : 'text-[#2B8A7E]'
          }`}
        >
          {renderInlineTokens(trimmed.slice(4), variant)}
        </h3>,
      );
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      flushList();
      nodes.push(
        <h2
          key={`h2-${k++}`}
          className={`pt-3.5 text-[15px] font-semibold leading-[1.35] tracking-[-0.01em] ${
            variant === 'dark' ? 'text-white' : 'text-[#1f1f1f]'
          }`}
        >
          {renderInlineTokens(trimmed.slice(3), variant)}
        </h2>,
      );
      continue;
    }

    if (trimmed.startsWith('# ')) {
      flushParagraph();
      flushList();
      nodes.push(
        <h1
          key={`h1-${k++}`}
          className={`pt-2 pb-2 text-[17.5px] font-bold leading-[1.28] tracking-[-0.015em] border-b ${
            variant === 'dark'
              ? 'text-white border-[#282A2C]'
              : 'text-[#1f1f1f] border-[#e3e3e3]'
          }`}
        >
          {renderInlineTokens(trimmed.slice(2), variant)}
        </h1>,
      );
      continue;
    }

    const leadingSpaces = rawLine.match(/^(\s*)/)?.[1].length ?? 0;
    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph();
      if (listBuf.length > 0 && listOrdered) flushList();
      listOrdered = false;
      listBuf.push({ text: bulletMatch[1], indent: leadingSpaces >= 2 ? 1 : 0 });
      continue;
    }

    const orderedMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (orderedMatch) {
      flushParagraph();
      if (listBuf.length > 0 && !listOrdered) flushList();
      listOrdered = true;
      listBuf.push({ text: orderedMatch[1], indent: leadingSpaces >= 2 ? 1 : 0 });
      continue;
    }

    flushList();
    paragraphBuf.push(trimmed);
  }

  flushParagraph();
  flushQuote();
  flushList();
  flushTable();

  if (codeBuf !== null && codeBuf.length > 0) {
    nodes.push(
      <pre
        key={`pre-${k++}`}
        className={`my-3 overflow-x-auto rounded-[8px] border p-3 font-mono text-[12px] leading-[1.55] ${
          variant === 'dark'
            ? 'border-[#333537] bg-[#1E1F20] text-[#bcbcbc]'
            : 'border-[#dde2e7] bg-[#f4f6f8] text-[#1f2328]'
        }`}
      >
        <code>{codeBuf.join('\n')}</code>
      </pre>,
    );
  }

  return (
    <div
      className={`flex flex-col gap-3.5 text-[13px] leading-[1.72] ${
        variant === 'dark' ? 'text-[#CECECE]' : 'text-[#303030]'
      }`}
    >
      {nodes}
    </div>
  );
}
