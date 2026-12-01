// @vitest-environment node
// describeUpdate(): what the live commentator is told. First each situation
// on its own, then every update of all 45 real games, as the player sends them.
import { describe, expect, it } from "vitest";
import { MAX_WORDS, describeUpdate } from "@/lib/cast/describe";
import {
  ENERGY_TAGS,
  postgameUpdate,
  pregameUpdate,
  stateAt,
  summarizeSince,
} from "@/lib/cast/events";
import type { LiveState, LiveUpdate } from "@/lib/cast/events";
import { listGames, loadGame } from "@/lib/cast/game";
import type { Game } from "@/lib/cast/types";
import { evenGame } from "./helpers/game";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const body = (s: string) => s.replace(/^\[[^\]]*\]\s*/, "");
const opening = (s: string) => body(s).split(/\s+/).slice(0, 3).join(" ");
const SPOILERS = /\bwins?\b|\bwon\b|\bfinal\b|\bbeats?\b/i;
/** "Bot 1" must not match inside "Bot 10". */
const named = (text: string, name: string) =>
  new RegExp(`\\b${name}\\b`).test(text);

/** A quiet state for Ada (red) and Bo (blue), with some fields changed. */
function state(extra: Partial<LiveState> = {}): LiveState {
  return { ...stateAt(evenGame(200), 150), ...extra };
}

/** A play update with nothing in it, with some fields changed. */
function update(extra: Partial<LiveUpdate> = {}): LiveUpdate {
  return {
    kind: "play",
    line: 4,
    showScore: false,
    fromTurn: 100,
    turn: 150,
    energy: "CALM",
    gained: { red: 50, blue: 50 },
    gapThen: 0,
    leadChanges: [],
    swing: null,
    comeback: null,
    flipped: 0,
    bombs: 0,
    ...extra,
  };
}

/** The checks every update must pass. */
function expectGoodUpdate(text: string, u: LiveUpdate, s: LiveState) {
  const label = `${u.kind} line ${u.line} at turn ${u.turn}: ${text}`;
  expect(text.startsWith(ENERGY_TAGS[u.energy] + " "), label).toBe(true);
  expect(words(text), label).toBeLessThanOrEqual(MAX_WORDS);
  expect(body(text), label).not.toMatch(/[{}[\]]/);
  expect(named(text, s.red), label).toBe(true);
  expect(named(text, s.blue), label).toBe(true);
  if (u.showScore) {
    expect(text, label).toContain(String(s.score.red));
    expect(text, label).toContain(String(s.score.blue));
  }
  if (u.swing) expect(text, label).toContain(String(u.swing.amount));
  if (u.kind !== "final" && u.kind !== "postgame")
    expect(text, label).not.toMatch(SPOILERS);
}

describe("describeUpdate: each situation", () => {
  it("sells the stakes before the game: seeds, records and points", () => {
    const s = state({
      turn: 0,
      stakes: {
        red: { rank: 3, points: 21, w: 7, d: 0, l: 2 },
        blue: { rank: 6, points: 15, w: 5, d: 0, l: 4 },
      },
    });
    const u = {
      ...update(),
      kind: "pregame" as const,
      line: 1,
      energy: "EXCITED" as const,
    };
    const text = describeUpdate(u, s);
    expectGoodUpdate(text, u, s);
    expect(text).toMatch(/seed 3 Ada \(7-0-2, 21 points\)/i);
    expect(text).toMatch(/seed 6 Bo \(5-0-4, 15 points\)/i);
    expect(text).toContain("Ada has the better record");
  });

  it("still introduces both players when their records are unknown", () => {
    const s = state({ stakes: { red: null, blue: null } });
    const u = {
      ...update(),
      kind: "pregame" as const,
      line: 1,
      energy: "EXCITED" as const,
    };
    const text = describeUpdate(u, s);
    expectGoodUpdate(text, u, s);
    expect(text).not.toContain("seed");
  });

  it("leads with a comeback and still gives the swing number", () => {
    const u = update({
      energy: "HUGE",
      comeback: { side: "blue", behind: 18 },
      leadChanges: [{ turn: 140, side: "blue" }],
      swing: { side: "blue", amount: 23 },
    });
    const s = state();
    const text = describeUpdate(u, s);
    expectGoodUpdate(text, u, s);
    expect(text).toContain("18");
    expect(body(text)).toMatch(/^(Bo |What a turnaround|From 18)/);
  });

  it("calls a lead change, and several in one stretch", () => {
    const one = update({
      energy: "EXCITED",
      leadChanges: [{ turn: 120, side: "red" }],
    });
    expect(describeUpdate(one, state())).toMatch(
      /Ada (takes the lead|moves past|edges ahead)/,
    );
    const three = update({
      energy: "EXCITED",
      leadChanges: [
        { turn: 110, side: "red" },
        { turn: 120, side: "blue" },
        { turn: 130, side: "red" },
      ],
    });
    expect(describeUpdate(three, state())).toContain("changed 3 times");
  });

  it("gives the score only when showScore is true", () => {
    const s = state({ score: { red: 321, blue: 123 } });
    expect(describeUpdate(update({ showScore: false }), s)).not.toContain(
      "321",
    );
    const scored = update({ showScore: true });
    const text = describeUpdate(scored, s);
    expectGoodUpdate(text, scored, s);
  });

  it("reports bombs and flipped squares", () => {
    const u = update({ energy: "EXCITED", bombs: 2, flipped: 14 });
    expect(describeUpdate(u, state())).toMatch(
      /2 bombs go off and 14 squares change color/i,
    );
  });

  it("says when a side loses squares, and how the gap moved", () => {
    const u = update({ gained: { red: -3, blue: 12 }, gapThen: 9 });
    const text = describeUpdate(u, state({ score: { red: 100, blue: 106 } }));
    expect(text).toContain("Ada loses 3 squares");
    expect(text).toContain("The gap was Ada ahead by 9, now Bo ahead by 6");
  });

  it("tells a story in a quiet stretch with nothing new", () => {
    const u = update({ fromTurn: 150, turn: 150, gained: { red: 0, blue: 0 } });
    const s = state({
      stalled: { side: "red", turns: 60 },
      momentum: { red: 0, blue: 40 },
    });
    const texts = [0, 1, 2, 3, 4, 5].map((line) =>
      describeUpdate({ ...u, line }, s),
    );
    for (const text of texts) expectGoodUpdate(text, u, s);
    expect(texts.join(" ")).toContain("60 turns");
    expect(texts.join(" ")).toMatch(/40/);
  });

  it("keeps the busiest update under the word limit", () => {
    const u = update({
      energy: "HUGE",
      showScore: true,
      comeback: { side: "red", behind: 30 },
      leadChanges: [
        { turn: 110, side: "blue" },
        { turn: 140, side: "red" },
      ],
      swing: { side: "red", amount: 41 },
      bombs: 3,
      flipped: 55,
      gained: { red: 80, blue: -12 },
      gapThen: -25,
    });
    const s = state({ stalled: { side: "blue", turns: 45 } });
    expectGoodUpdate(describeUpdate(u, s), u, s);
  });

  it("calls the winner at the end, or a draw, and wraps up", () => {
    const game = evenGame(100);
    const last = 99;
    const finalUpdate = summarizeSince(game, 90, last, 8);
    const s = stateAt(game, last);
    const won = {
      ...s,
      result: { winner: "blue" as const, reason: "territory", territory: null },
    };
    expect(describeUpdate(finalUpdate, won)).toMatch(/Bo (wins|beats|has won)/);
    const draw = {
      ...s,
      result: { winner: "draw" as const, reason: "territory", territory: null },
    };
    expect(describeUpdate(finalUpdate, draw)).toMatch(/finish level/);
    // No official result: the score decides who is named.
    const noResult = { ...s, result: undefined, score: { red: 70, blue: 60 } };
    expect(describeUpdate(finalUpdate, noResult)).toMatch(
      /Ada (wins|beats|has won)/,
    );
    const wrap = describeUpdate(postgameUpdate(game, 9), won);
    expectGoodUpdate(wrap, postgameUpdate(game, 9), won);
    expect(wrap).toMatch(/Bo (won|beat)/);
  });

  it("starts two lines in a row differently in every situation", () => {
    const cases: Partial<LiveUpdate>[] = [
      {},
      { leadChanges: [{ turn: 120, side: "red" }] },
      { swing: { side: "blue", amount: 25 } },
      { comeback: { side: "blue", behind: 20 } },
      { bombs: 1, flipped: 3, gained: { red: 0, blue: 0 }, fromTurn: 150 },
      { fromTurn: 150, gained: { red: 0, blue: 0 } },
    ];
    for (const extra of cases)
      for (let line = 1; line < 12; line++) {
        const a = describeUpdate(update({ ...extra, line }), state());
        const b = describeUpdate(update({ ...extra, line: line + 1 }), state());
        expect(opening(a), `${a} / ${b}`).not.toBe(opening(b));
      }
  });
});

/**
 * Every update the commentator would get for one game: the pre-game, the
 * start, one update about every `step` turns, the final and the wrap-up.
 */
function broadcast(game: Game, step: number): [LiveUpdate, LiveState][] {
  const last = game.turns.length - 1;
  const out: [LiveUpdate, LiveState][] = [
    [pregameUpdate(game), stateAt(game, 0)],
  ];
  // As components/live-commentator.tsx does: each update covers the turns
  // since the last one, starting at turn 0 (so the first is the "start").
  let from = 0;
  let line = 2;
  while (from < last) {
    const to = Math.min(last, from + step);
    out.push([summarizeSince(game, from, to, line++), stateAt(game, to)]);
    from = to;
  }
  out.push([postgameUpdate(game, line), stateAt(game, last)]);
  return out;
}

describe("describeUpdate: all 45 real games", () => {
  it("every update is good, varied and spoiler-free, and the final names the winner", async () => {
    const games = listGames();
    expect(games).toHaveLength(45);
    for (const summary of games) {
      const game = await loadGame(summary.id);
      // About 70 turns a line, as at 1x (10 turns a second, 7-second lines).
      for (const step of [70]) {
        const lines = broadcast(game, step);
        let previous = "";
        for (const [u, s] of lines) {
          const text = describeUpdate(u, s);
          expectGoodUpdate(text, u, s);
          expect(
            opening(text),
            `${game.id} line ${u.line}: ${previous} / ${text}`,
          ).not.toBe(opening(previous));
          if (
            u.kind === "final" &&
            (summary.winner === "red" || summary.winner === "blue")
          )
            expect(
              named(text, summary.winner === "red" ? game.red : game.blue),
              text,
            ).toBe(true);
          previous = text;
        }
      }
    }
  }, 60_000);
});
