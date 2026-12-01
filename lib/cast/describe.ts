// Module 6, Step 2: what the live commentator is told. Each time it finishes
// a line, the app sums up what happened since (lib/cast/events.ts) and sends
// our text to the commentator, who answers it out loud.
//
// The show plan behind it (specs/module-6/spec.md section 1):
// - Before the game, sell the stakes: each bot's seed, record and points.
// - In the game, lead with the biggest news: a comeback, then a lead change,
//   then a big swing, then bombs and flipped squares, then plain gains.
// - Quiet stretches are tension, not dead air: who is stalled, who has the
//   momentum, the longest lead, how much board is left.
// - Give changes, not totals. The score goes in only when update.showScore.
// - Two lines in a row never start the same way: update.line picks the wording.
// - No spoilers: only update and state, and only "final" and "postgame" say
//   who won.
import { ENERGY_TAGS } from "@/lib/cast/events";
import type { LiveState, LiveUpdate } from "@/lib/cast/events";
import type { Side, Standing } from "@/lib/cast/types";

/** The longest update we send, counting the energy tag. */
export const MAX_WORDS = 60;

const nameOf = (s: LiveState, side: Side) => (side === "red" ? s.red : s.blue);
const otherSide = (side: Side): Side => (side === "red" ? "blue" : "red");
const squares = (n: number) => `${n} ${n === 1 ? "square" : "squares"}`;
const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

/** One of several wordings, chosen by the line number. */
const pick = <T>(options: T[], line: number) => options[line % options.length];

/** "once", "twice" or "5 times". */
const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;

/** "adds 12 squares" or "loses 3 squares". */
const change = (n: number) =>
  n >= 0 ? `adds ${squares(n)}` : `loses ${squares(-n)}`;

/** A record as wins-draws-losses, for example 7-0-2. */
const record = (st: Standing) => `${st.w}-${st.d}-${st.l}`;

/** Who is ahead for a gap (red minus blue), in words. */
function gapWords(s: LiveState, gap: number): string {
  if (gap > 0) return `${s.red} ahead by ${gap}`;
  if (gap < 0) return `${s.blue} ahead by ${-gap}`;
  return "dead level";
}

/** The score now, in one sentence. */
function scoreSentence(s: LiveState, line: number): string {
  const { red, blue } = s.score;
  return pick(
    [
      `${s.red} has ${squares(red)}, ${s.blue} has ${blue}.`,
      `On the board: ${s.red} ${squares(red)}, ${s.blue} ${blue}.`,
    ],
    line,
  );
}

// ---------------------------------------------------------------------------
// Before and after the game
// ---------------------------------------------------------------------------

/** "seed 3 Bot 4 (7-0-2, 21 points)", or just the name with no record. */
function introduce(s: LiveState, side: Side): string {
  const st = s.stakes[side];
  const name = nameOf(s, side);
  return st
    ? `seed ${st.rank} ${name} (${record(st)}, ${st.points} points)`
    : name;
}

function pregame(s: LiveState, line: number): string[] {
  const red = introduce(s, "red");
  const blue = introduce(s, "blue");
  const opener = pick(
    [
      `Up next: ${red} on red against ${blue} on blue.`,
      `${capitalize(red)} takes red. ${capitalize(blue)} takes blue.`,
      `On red, ${red}. On blue, ${blue}.`,
    ],
    line,
  );
  const r = s.stakes.red;
  const b = s.stakes.blue;
  if (!r || !b) return [opener];
  const stakes =
    r.points === b.points
      ? `They come in level on ${r.points} points.`
      : `${r.points > b.points ? s.red : s.blue} has the better record coming in.`;
  return [opener, stakes];
}

/** The side that came out on top: the official result, else the score. */
function winnerOf(s: LiveState): Side | "draw" {
  const w = s.result?.winner;
  if (w === "red" || w === "blue" || w === "draw") return w;
  if (s.score.red === s.score.blue) return "draw";
  return s.score.red > s.score.blue ? "red" : "blue";
}

function finalCall(s: LiveState, line: number): string {
  const w = winnerOf(s);
  if (w === "draw")
    return `It's over: ${s.red} and ${s.blue} finish level. A draw!`;
  const winner = nameOf(s, w);
  const loser = nameOf(s, otherSide(w));
  return pick(
    [
      `It's over! ${winner} wins the game against ${loser}.`,
      `That's the final turn, and ${winner} beats ${loser}.`,
      `Game over: ${winner} has won it against ${loser}.`,
    ],
    line,
  );
}

/** One fact about how the game went, for the wrap-up. */
function lookBack(s: LiveState, line: number): string | null {
  const facts: string[] = [];
  if (s.biggestSwing)
    facts.push(
      `The biggest swing was ${s.biggestSwing.amount} squares for ${nameOf(s, s.biggestSwing.side)}.`,
    );
  if (s.leadChanges > 0)
    facts.push(`The lead changed hands ${times(s.leadChanges)}.`);
  if (s.longestLead)
    facts.push(
      `${nameOf(s, s.longestLead.side)} led for ${s.longestLead.turns} turns in a row.`,
    );
  return facts.length ? pick(facts, line) : null;
}

function postgame(s: LiveState, line: number): string[] {
  const w = winnerOf(s);
  const opener =
    w === "draw"
      ? `That's a wrap: ${s.red} and ${s.blue} could not be split.`
      : pick(
          [
            `That's a wrap: ${nameOf(s, w)} won it against ${nameOf(s, otherSide(w))}.`,
            `To sum it up, ${nameOf(s, w)} beat ${nameOf(s, otherSide(w))}.`,
          ],
          line,
        );
  const fact = lookBack(s, line);
  return fact ? [opener, fact] : [opener];
}

// ---------------------------------------------------------------------------
// During the game
// ---------------------------------------------------------------------------

function comebackNews(u: LiveUpdate, s: LiveState): string | null {
  if (!u.comeback) return null;
  const { side, behind } = u.comeback;
  const name = nameOf(s, side);
  const other = nameOf(s, otherSide(side));
  return pick(
    [
      `${name} was ${behind} squares behind and now leads ${other}!`,
      `What a turnaround: ${name} trailed ${other} by ${behind} and is now in front.`,
      `From ${behind} down to the lead: ${name} passes ${other}!`,
    ],
    u.line,
  );
}

function leadNews(u: LiveUpdate, s: LiveState): string | null {
  const changes = u.leadChanges;
  if (changes.length === 0) return null;
  const side = changes[changes.length - 1].side;
  const name = nameOf(s, side);
  const other = nameOf(s, otherSide(side));
  if (changes.length > 1)
    return `The lead changed ${changes.length} times in that stretch, and ${name} has it now over ${other}.`;
  return pick(
    [
      `${name} takes the lead from ${other}.`,
      `New leader: ${name} moves past ${other}.`,
      `Lead change! ${name} edges ahead of ${other}.`,
    ],
    u.line,
  );
}

function swingNews(u: LiveUpdate, s: LiveState): string | null {
  if (!u.swing) return null;
  const { side, amount } = u.swing;
  const name = nameOf(s, side);
  const other = nameOf(s, otherSide(side));
  return pick(
    [
      `${name} moves the gap ${amount} squares its way in a few turns.`,
      `A ${amount}-square swing toward ${name} against ${other}, in a few turns.`,
      `Big move: ${name} turns the gap by ${amount} squares on ${other}.`,
    ],
    u.line,
  );
}

function clashNews(u: LiveUpdate, s: LiveState): string | null {
  const parts: string[] = [];
  if (u.bombs > 0)
    parts.push(`${u.bombs} ${u.bombs === 1 ? "bomb goes" : "bombs go"} off`);
  if (u.flipped > 0) parts.push(`${squares(u.flipped)} change color`);
  if (parts.length === 0) return null;
  const what = parts.join(" and ");
  return pick(
    [
      `Boom: ${what} between ${s.red} and ${s.blue}.`,
      `Contact! ${capitalize(what)} as ${s.red} and ${s.blue} collide.`,
    ],
    u.line,
  );
}

function gainsNews(u: LiveUpdate, s: LiveState): string | null {
  const turns = u.turn - u.fromTurn;
  if (turns <= 0) return null;
  const { red, blue } = u.gained;
  if (red === 0 && blue === 0)
    return pick(
      [
        `Standoff: neither ${s.red} nor ${s.blue} adds a square in ${turns} turns.`,
        `Still nothing: ${s.red} and ${s.blue} are both stuck.`,
        `The board is frozen between ${s.red} and ${s.blue}.`,
      ],
      u.line,
    );
  const gapNow = s.score.red - s.score.blue;
  const moves = pick(
    [
      `In ${turns} turns, ${s.red} ${change(red)} and ${s.blue} ${change(blue)}.`,
      `Since the last call, ${s.red} ${change(red)}, ${s.blue} ${change(blue)}.`,
      `${s.blue} ${change(blue)} while ${s.red} ${change(red)}.`,
    ],
    u.line,
  );
  if (u.gapThen === gapNow) return `${moves} The gap holds.`;
  return `${moves} The gap was ${gapWords(s, u.gapThen)}, now ${gapWords(s, gapNow)}.`;
}

/** A story from the running stats, for a quiet stretch. */
function storyNews(u: LiveUpdate, s: LiveState): string | null {
  const v = u.line;
  const stories: string[] = [];
  if (s.stalled) {
    const name = nameOf(s, s.stalled.side);
    stories.push(
      pick(
        [
          `${name} has not added a square in ${s.stalled.turns} turns.`,
          `Stuck: ${name} is frozen for ${s.stalled.turns} turns now.`,
        ],
        v,
      ),
    );
  }
  const m = s.momentum;
  if (m.red !== m.blue) {
    const side: Side = m.red > m.blue ? "red" : "blue";
    stories.push(
      pick(
        [
          `Lately ${nameOf(s, side)} is outpacing ${nameOf(s, otherSide(side))}, ${m[side]} squares to ${m[otherSide(side)]}.`,
          `Momentum is with ${nameOf(s, side)}: ${m[side]} new squares to ${m[otherSide(side)]} recently.`,
        ],
        v,
      ),
    );
  }
  if (s.longestLead)
    stories.push(
      pick(
        [
          `The longest lead so far: ${nameOf(s, s.longestLead.side)}, ${s.longestLead.turns} turns in front.`,
          `No one has led longer than ${nameOf(s, s.longestLead.side)}, at ${s.longestLead.turns} turns.`,
        ],
        v,
      ),
    );
  if (s.leadChanges > 0)
    stories.push(`The lead has changed hands ${times(s.leadChanges)} so far.`);
  const toGo = s.lastTurn - s.turn;
  stories.push(
    pick(
      [
        `${s.painted} percent of the board is painted, with ${toGo} turns to go.`,
        `${toGo} turns left, and ${s.painted} percent of the board is taken.`,
      ],
      v,
    ),
  );
  // The line number picks the story, so a long quiet stretch keeps moving.
  return pick(stories, Math.floor(v / 2));
}

/** Sentences for an update in the game, best news first. */
function inPlay(u: LiveUpdate, s: LiveState): string[] {
  const news = [
    comebackNews(u, s),
    leadNews(u, s),
    swingNews(u, s),
    clashNews(u, s),
    gainsNews(u, s),
  ].filter((n): n is string => n !== null);
  const story = storyNews(u, s);
  const out: string[] = [];
  out.push(news[0] ?? story ?? `${s.red} and ${s.blue} trade blows.`);
  // The swing number always goes in, even when bigger news leads.
  const swing = swingNews(u, s);
  if (swing && !out.includes(swing)) out.push(swing);
  if (news[1] && !out.includes(news[1])) out.push(news[1]);
  if (story && !out.includes(story) && u.energy === "CALM") out.push(story);
  return out;
}

// ---------------------------------------------------------------------------
// Putting it together
// ---------------------------------------------------------------------------

/**
 * One short update about `update`, in plain English, starting with its
 * energy tag. Uses only `update` and `state` (what has happened so far).
 */
export function describeUpdate(update: LiveUpdate, state: LiveState): string {
  const s = state;
  const u = update;
  const tag = ENERGY_TAGS[u.energy];

  // Must-have sentences first, then nice-to-have ones while they fit.
  let must: string[];
  let nice: string[] = [];
  switch (u.kind) {
    case "pregame":
      must = pregame(s, u.line);
      break;
    case "start": {
      // The first game update can already cover some turns, with news in it.
      must = [
        pick(
          [
            `The game is on: ${s.red} against ${s.blue}.`,
            `And they're off: ${s.red} on red, ${s.blue} on blue.`,
          ],
          u.line,
        ),
      ];
      const swing = swingNews(u, s);
      if (swing) must.push(swing);
      const news = u.turn > u.fromTurn ? inPlay(u, s) : [];
      nice = [
        ...news.filter((n) => n !== swing),
        `${s.lastTurn - s.turn} turns to play.`,
      ];
      break;
    }
    case "final": {
      must = [finalCall(s, u.line)];
      const swing = swingNews(u, s);
      if (swing) must.push(swing);
      break;
    }
    case "postgame":
      must = postgame(s, u.line);
      break;
    default: {
      const [first, ...rest] = inPlay(u, s);
      must = [first];
      // The swing is a must: the commentator needs the number.
      const swing = swingNews(u, s);
      if (swing && first !== swing) must.push(swing);
      nice = rest.filter((r) => r !== swing);
    }
  }
  // The news first, the score last, and extras only while they fit.
  const score = u.showScore ? ` ${scoreSentence(s, u.line)}` : "";
  let text = [tag, ...must].join(" ");
  for (const extra of nice) {
    const longer = `${text} ${extra}`;
    if (wordCount(longer + score) <= MAX_WORDS) text = longer;
  }
  text += score;
  // Both players are named on every line.
  if (!text.includes(s.red) || !text.includes(s.blue))
    text = `${text} ${s.red} against ${s.blue}.`;
  return text;
}
