// @vitest-environment node
// traceLine(): each commentator line goes to Langfuse as a generation, one
// trace per broadcast. Langfuse is faked: no keys, no network.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TracedLine } from "@/lib/live/report";

type Body = Record<string, unknown> & {
  traceId?: string;
  trace?: Record<string, unknown>;
  endTime?: Date;
};
const sent: Body[] = [];

// A fake @langfuse/tracing: records every observation and the trace
// attributes set by propagateAttributes(), sends nothing.
vi.mock("@langfuse/tracing", async () => {
  const { AsyncLocalStorage } = await import("node:async_hooks");
  const { createHash } = await import("node:crypto");
  const attrs = new AsyncLocalStorage<Record<string, unknown>>();
  return {
    createTraceId: async (seed: string) =>
      createHash("sha256").update(seed).digest("hex").slice(0, 32),
    propagateAttributes: <T>(params: Record<string, unknown>, fn: () => T) =>
      attrs.run({ ...attrs.getStore(), ...params }, fn),
    startObservation: (
      name: string,
      attributes: Record<string, unknown>,
      opts: {
        asType?: string;
        startTime?: Date;
        parentSpanContext?: { traceId: string };
      },
    ) => {
      const body: Body = {
        name,
        type: opts.asType,
        startTime: opts.startTime,
        traceId: opts.parentSpanContext?.traceId,
        trace: { ...attrs.getStore() },
        ...attributes,
      };
      sent.push(body);
      return { end: (t?: Date) => void (body.endTime = t) };
    },
  };
});

const { traceLine } = await import("@/lib/cast/trace");

function tracedLine(broadcastId: string, line: number): TracedLine {
  return {
    broadcastId,
    gameId: "r01-s02",
    line,
    kind: "play",
    energy: "HUGE",
    update:
      "[HUGE MOMENT, go wild] Bot 7 was 44 squares behind and now leads Bot 4!",
    transcript: "Oh, he's done it!",
    usage: {},
    sentAt: "2026-12-01T10:00:00.000Z",
    firstAudioAt: "2026-12-01T10:00:00.900Z",
    endedAt: "2026-12-01T10:00:08.000Z",
    latencyMs: 900,
    audioSeconds: 7.1,
    model: "gemini-3.8-live",
    voice: "Fenrir",
    persona: "Barnaby Knox",
    tokens: {
      input: 1570,
      output: 207,
      total: 1777,
      input_text: 1200,
      input_audio: 370,
      output_text: 0,
      output_audio: 170,
      thoughts: 37,
    },
    cost: { input: 0.0021, output: 0.0045, total: 0.0066 },
  };
}

beforeEach(() => {
  sent.length = 0;
  vi.stubEnv("LANGFUSE_PUBLIC_KEY", "pk-lf-test");
  vi.stubEnv("LANGFUSE_SECRET_KEY", "sk-lf-test");
});
afterEach(() => vi.unstubAllEnvs());

describe("traceLine", () => {
  it("sends nothing without the Langfuse keys", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", "");
    vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    await traceLine(tracedLine("b-1", 1));
    expect(sent).toHaveLength(0);
  });

  it("sends one commentary-line generation per line, one trace per broadcast", async () => {
    await traceLine(tracedLine("b-1", 1));
    await traceLine(tracedLine("b-1", 2));
    await traceLine(tracedLine("b-2", 1));
    expect(sent).toHaveLength(3);
    for (const g of sent) {
      expect(g.name).toBe("commentary-line");
      expect(g.type).toBe("generation");
    }
    expect(sent[0].traceId).toBeTruthy();
    expect(sent[1].traceId, "same broadcast, same trace").toBe(sent[0].traceId);
    expect(sent[2].traceId, "new broadcast, new trace").not.toBe(
      sent[0].traceId,
    );
    expect(sent[0].trace).toEqual({ sessionId: "b-1", traceName: "broadcast" });
    expect(sent[2].trace).toEqual({ sessionId: "b-2", traceName: "broadcast" });
  });

  it("records the model, what was said, tokens, cost, times and metadata", async () => {
    const line = tracedLine("b-1", 3);
    await traceLine(line);
    const g = sent[0];
    expect(g.model).toBe("gemini-3.8-live");
    expect(g.input).toBe(line.update);
    expect(g.output).toBe(line.transcript);
    expect(g.usageDetails).toEqual(line.tokens);
    expect(g.costDetails).toEqual(line.cost);
    expect(g.startTime).toEqual(new Date(line.sentAt));
    expect(g.completionStartTime).toEqual(new Date(line.firstAudioAt!));
    expect(g.endTime).toEqual(new Date(line.endedAt));
    expect(g.metadata).toEqual({
      gameId: "r01-s02",
      line: 3,
      energy: "HUGE",
      persona: "Barnaby Knox",
      voice: "Fenrir",
      latencyMs: 900,
      audioSeconds: 7.1,
    });
  });

  it("leaves out the first-audio time when no audio came", async () => {
    await traceLine({
      ...tracedLine("b-1", 4),
      firstAudioAt: null,
      latencyMs: null,
    });
    expect(sent[0]).not.toHaveProperty("completionStartTime");
    expect((sent[0].metadata as Record<string, unknown>).latencyMs).toBeNull();
  });
});
