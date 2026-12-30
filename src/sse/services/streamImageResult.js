const imageEvents = {
  async done(write, response) { write(`event: done\ndata: ${await response.text()}\n\n`); },
  error(write, status) { write(`event: error\ndata: ${JSON.stringify({ status })}\n\n`); },
};

// Image requests can take longer than a reverse proxy's idle timeout.
// SSE comments keep the connection alive without inventing progress percentages.
// Errors are HTTP responses. A successful result is either the Images API
// response or an already validated completion, encoded by the matching writer.
export function streamImageResult(generate, requestSignal, events = imageEvents) {
  const encoder = new TextEncoder();
  const controller = new AbortController();
  const signal = requestSignal ? AbortSignal.any([requestSignal, controller.signal]) : controller.signal;
  const body = new ReadableStream({
    async start(stream) {
      const write = (text) => {
        if (!signal.aborted) stream.enqueue(encoder.encode(text));
      };
      const heartbeat = () => write(": generating\n\n");
      heartbeat();
      const timer = setInterval(heartbeat, 15000);
      try {
        const response = await generate(signal);
        if (signal.aborted) return;
        if (response instanceof Response && !response.ok) events.error(write, response.status);
        else await events.done(write, response);
      } catch {
        events.error(write, 502);
      } finally {
        clearInterval(timer);
        if (!controller.signal.aborted) stream.close();
      }
    },
    cancel() { controller.abort(); },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
