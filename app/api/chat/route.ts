import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  let payload: { message?: unknown } = {};

  try {
    const body = await request.text();
    payload = body ? JSON.parse(body) : {};
  } catch {
    return new NextResponse("The chat message payload was invalid.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const message = payload.message;

  if (!message || typeof message !== "string") {
    return new NextResponse("Please provide a message to send to the assistant.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return new NextResponse(
      "OpenAI is not configured yet. Add your OPENAI_API_KEY to the local environment file.",
      {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      },
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const upstreamResponse = await fetch(
          process.env.OPENAI_BASE_URL || "https://openai.vocareum.com/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL || "gpt-4o-mini",
              messages: [
                {
                  role: "system",
                  content:
                    "You are a helpful assistant for a simple Next.js chat demo. Reply warmly and concisely.",
                },
                { role: "user", content: message },
              ],
              temperature: 0.7,
              stream: true,
            }),
          },
        );

        if (!upstreamResponse.ok) {
          const errorText = await upstreamResponse.text();
          let errorMessage = "The model rejected the request. Please check your OpenAI credentials.";

          try {
            const parsed = JSON.parse(errorText);
            errorMessage = parsed?.error?.message || errorMessage;
          } catch {
            errorMessage = errorText || errorMessage;
          }

          controller.enqueue(
            encoder.encode(
              errorMessage.includes("Incorrect API key")
                ? "The OpenAI API key appears to be invalid. Please verify OPENAI_API_KEY in your local environment file."
                : errorMessage,
            ),
          );
          controller.close();
          return;
        }

        const decoder = new TextDecoder();
        const reader = upstreamResponse.body?.getReader();

        if (!reader) {
          controller.enqueue(encoder.encode("I could not generate a reply right now."));
          controller.close();
          return;
        }

        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n");
          buffer = parts.pop() ?? "";

          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith("data:")) {
              continue;
            }

            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") {
              continue;
            }

            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content;
              if (typeof delta === "string" && delta) {
                controller.enqueue(encoder.encode(delta));
              }
            } catch {
              // Ignore malformed chunk payloads.
            }
          }
        }

        buffer += decoder.decode();
        const parts = buffer.split("\n");
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) {
            continue;
          }

          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") {
            continue;
          }

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta) {
              controller.enqueue(encoder.encode(delta));
            }
          } catch {
            // Ignore malformed chunk payloads.
          }
        }
      } catch (error) {
        console.error("OpenAI request failed", error);
        controller.enqueue(encoder.encode("I hit a snag while contacting the model. Please try again in a moment."));
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
