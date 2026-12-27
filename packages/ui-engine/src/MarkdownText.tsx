import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy } from 'lucide-react';
import { SYNTAX_TOKEN_CLASS, tokenizeCode } from './syntaxHighlight.js';

interface MarkdownTextProps {
  content: string;
}

const CodeBlock: React.FC<{ language?: string; code: string }> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);
  const tokens = useMemo(() => tokenizeCode(code, language), [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.08] bg-[#141519] text-zinc-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.03] px-3.5 py-2 text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100 transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-400">已复制</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>复制</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[12.5px] leading-relaxed font-mono m-0 bg-transparent">
        <code>
          {tokens.map((tok, idx) =>
            tok.kind === 'plain' ? (
              <React.Fragment key={idx}>{tok.text}</React.Fragment>
            ) : (
              <span key={idx} className={SYNTAX_TOKEN_CLASS[tok.kind]}>
                {tok.text}
              </span>
            ),
          )}
        </code>
      </pre>
    </div>
  );
};

export const MarkdownText: React.FC<MarkdownTextProps> = ({ content }) => {
  return (
    <div className="forma-markdown prose prose-zinc max-w-none dark:prose-invert prose-p:my-2.5 prose-p:leading-[1.75] prose-p:text-[14.5px] prose-headings:tracking-[-0.02em] prose-headings:font-semibold prose-h2:text-base prose-h3:text-[15px] prose-h2:mt-5 prose-h2:mb-2 prose-h3:mt-4 prose-h3:mb-1.5 prose-ul:my-2.5 prose-ol:my-2.5 prose-li:my-1 prose-li:text-[14.5px] prose-blockquote:border-l-2 prose-blockquote:border-zinc-300 dark:prose-blockquote:border-zinc-700 prose-blockquote:bg-black/[0.02] dark:prose-blockquote:bg-white/[0.02] prose-blockquote:py-1 prose-blockquote:px-3.5 prose-blockquote:rounded-r-lg prose-pre:p-0 prose-pre:bg-transparent break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-sky-400 underline decoration-blue-600/30 dark:decoration-sky-400/30 underline-offset-4 hover:decoration-current transition-colors"
            />
          ),
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children, ...props }) => {
            const match = /language-([\w-]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || text.includes('\n');
            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={text} />;
            }
            return (
              <code
                className="rounded-md border border-black/[0.06] dark:border-white/[0.08] bg-black/[0.04] dark:bg-white/[0.06] px-1.5 py-0.5 text-[0.84em] font-mono text-zinc-800 dark:text-zinc-200 before:content-none after:content-none"
                {...props}
              >
                {children}
              </code>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto my-4 rounded-xl border border-black/[0.07] dark:border-white/[0.08]">
              <table className="min-w-full divide-y divide-black/[0.06] dark:divide-white/[0.07] text-sm m-0">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="bg-[#FAFAF8] dark:bg-white/[0.03] px-3.5 py-2.5 text-left text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-t border-black/[0.05] dark:border-white/[0.05] text-zinc-700 dark:text-zinc-200">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
