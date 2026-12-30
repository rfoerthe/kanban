"use client";
import { useTranslator } from "@/features/i18n/locale";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Eye, Pencil } from "lucide-react";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";

export function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
          a: ({ children, href }) => (
            <a target="_blank" rel="noopener noreferrer nofollow" href={href}>
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export function MarkdownEditor({
  value,
  onChange,
  mentions = false,
  ...props
}: Omit<React.ComponentProps<"textarea">, "onChange" | "value"> & {
  value: string;
  mentions?: boolean;
  onChange: (value: string) => void;
}) {
  const tr = useTranslator();

  const [preview, setPreview] = useState(false);
  return (
    <div className="space-y-1">
      {preview ? (
        <div className="min-h-20 rounded-lg border p-3">
          <Markdown text={value} />
        </div>
      ) : (
        <Textarea {...props} value={value} onChange={(event) => onChange(event.target.value)} />
      )}
      <div className="flex items-center justify-between">
        <span className="hint">
          {tr(mentions ? "Markdown · **bold** · @username" : "Markdown · **bold**")}
        </span>
        <Button type="button" variant="ghost" size="xs" onClick={() => setPreview(!preview)}>
          {preview ? <Pencil /> : <Eye />}
          {preview ? tr("Write") : tr("Preview")}
        </Button>
      </div>
    </div>
  );
}
