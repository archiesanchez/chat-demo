"use client";

import type { FormEvent } from "react";
import { useState } from "react";

type Message = {
  id: number;
  sender: "user" | "assistant";
  text: string;
};

const starterMessages: Message[] = [
  {
    id: 1,
    sender: "assistant",
    text: "Hello! I’m your demo chat assistant. Ask me anything or try one of the quick replies.",
  },
];

const quickReplies = [
  "Tell me a joke",
  "Help me plan a project",
  "Give me a product idea",
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>(starterMessages);
  const [draft, setDraft] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();

    if (!text) {
      return;
    }

    const userMessage: Message = { id: Date.now(), sender: "user", text };
    const assistantMessageId = Date.now() + 1;
    setMessages((current) => [
      ...current,
      userMessage,
      {
        id: assistantMessageId,
        sender: "assistant",
        text: "",
      },
    ]);
    setDraft("");
    setIsTyping(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ message: text }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? { ...message, text: errorText || "I could not generate a reply right now." }
              : message,
          ),
        );
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("No response stream available");
      }

      const decoder = new TextDecoder();
      let streamedText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        streamedText += chunk;
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? { ...message, text: streamedText }
              : message,
          ),
        );
      }

      const finalText = decoder.decode();
      if (finalText) {
        streamedText += finalText;
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? { ...message, text: streamedText }
              : message,
          ),
        );
      }
    } catch {
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantMessageId
            ? {
                ...message,
                text: "I hit a snag while contacting the model. Please try again in a moment.",
              }
            : message,
        ),
      );
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(59,130,246,0.16),_transparent_32%),linear-gradient(135deg,_#f8fafc,_#eef2ff)] px-4 py-6 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 rounded-[32px] border border-slate-200/80 bg-white/80 p-4 shadow-2xl shadow-slate-200/60 backdrop-blur sm:p-6">
        <header className="flex flex-col gap-2 rounded-2xl bg-slate-950 px-5 py-4 text-white sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.3em] text-sky-300">
              Next.js demo
            </p>
            <h1 className="text-2xl font-semibold">Simple chat experience</h1>
          </div>
          <p className="text-sm text-slate-300">
            A polished front-end chat UI with instant replies.
          </p>
        </header>

        <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
          <div className="flex h-[60vh] flex-col gap-3 overflow-y-auto rounded-2xl bg-slate-950 p-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${
                  message.sender === "user"
                    ? "self-end bg-sky-500 text-white"
                    : "self-start bg-slate-800 text-slate-200"
                }`}
              >
                {message.text}
              </div>
            ))}
            {isTyping ? (
              <div className="self-start rounded-2xl bg-slate-800 px-4 py-3 text-sm text-slate-200">
                Typing...
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {quickReplies.map((reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => setDraft(reply)}
                className="rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-sky-400 hover:text-sky-600"
              >
                {reply}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Type your message..."
              className="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none ring-0 transition focus:border-sky-500"
            />
            <button
              type="submit"
              className="rounded-2xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Send
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
