// @vitest-environment node
// The commentator's persona and voice: the spec's shape (3 to 5 sentences,
// "You are" and a name) and a name Langfuse can read.
import { describe, expect, it } from "vitest";
import { COMMENTATOR_PERSONA, VOICE } from "@/lib/cast/persona";
import { VOICES, voiceName } from "@/lib/live/config";
import { personaName } from "@/lib/live/report";

const sentences = COMMENTATOR_PERSONA.split(/[.!?]+(?:\s|$)/).filter(
  (s) => s.trim().split(/\s+/).length >= 3,
);

describe("persona and voice", () => {
  it("is 3 to 5 sentences and starts with You are and a name", () => {
    expect(sentences.length).toBeGreaterThanOrEqual(3);
    expect(sentences.length).toBeLessThanOrEqual(5);
    expect(COMMENTATOR_PERSONA).toMatch(/^You are [A-Z]/);
    expect(COMMENTATOR_PERSONA).not.toMatch(/TODO/i);
  });

  it("gives Langfuse a name, not Unnamed", () => {
    expect(personaName(COMMENTATOR_PERSONA)).toBe("Barnaby Knox");
  });

  it("says how the energy changes on big and calm moments", () => {
    expect(COMMENTATOR_PERSONA).toMatch(/huge moment/i);
    expect(COMMENTATOR_PERSONA).toMatch(/calm stretch/i);
  });

  it("uses one of Gemini's voices, so the default never takes over", () => {
    expect(VOICES as readonly string[]).toContain(VOICE);
    expect(voiceName(VOICE)).toBe(VOICE);
  });
});
