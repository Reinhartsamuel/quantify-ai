import { describe, expect, it } from "vitest";
import { parseSseBuffer } from "./generate-stream";

describe("parseSseBuffer", () => {
  it("parses complete events and keeps a partial tail", () => {
    const buffer =
      'event: start\ndata: {"mode":"openai-compatible"}\n\n' +
      'event: delta\ndata: {"text":"{\\"status\\""}\n\n' +
      'event: de';
    const { events, rest } = parseSseBuffer(buffer);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ event: "start", data: '{"mode":"openai-compatible"}' });
    expect(JSON.parse(events[1]!.data)).toEqual({ text: '{"status"' });
    expect(rest).toBe("event: de");
  });

  it("joins multiple data lines in one event", () => {
    const { events } = parseSseBuffer("event: x\ndata: a\ndata: b\n\n");
    expect(events[0]).toEqual({ event: "x", data: "a\nb" });
  });
});
