# Color Wars Cast: economics

<!--
Instructor demo. Every number comes from Langfuse project "Color Wars Cast"
(EU cloud) or, where marked, from the server's [ai_calls] log. The voice
choice and the price model are the instructor's decisions; Claude did the
arithmetic and drafted the wording. Prices: lib/ai/pricing.ts.
-->

## 1. What one viewer costs

Where the numbers come from: Langfuse project `Color Wars Cast`, session (broadcast) ids `8e73ad3e-000e-48ea-85f2-c8f81b244a87` (Fenrir) and `6a14cb86-eb79-47d7-b5ff-9f2d4c16a7da` (Charon).
Game: `r01-s02` (red `Bot 7` vs blue `Bot 4`). Voice: `Fenrir`. Persona: `Barnaby Knox`.

I picked r01-s02 because it is the liveliest of the 45 games: 5 lead changes and a 66-square swing.

| Number                                   | Value   | Where I found it                                                 |
| ---------------------------------------- | ------- | ---------------------------------------------------------------- |
| Lines in the broadcast                   | 14      | Langfuse: generations in the trace                               |
| Cost per line (average)                  | $0.0114 | Langfuse: trace cost / lines = $0.160254 / 14                    |
| Cost per game (one broadcast)            | $0.1603 | Langfuse: the session's total cost, $0.160254                    |
| Latency (update to first audio, average) | 959 ms  | Langfuse: the generations' latency (728 to 1,307 ms)             |
| Audio seconds per game                   | 153.5 s | Langfuse metadata `audioSeconds`, summed over the 14 lines       |
| Cost per viewer-hour                     | $3.58   | $0.160254 x (60 / 2.68 game minutes); the session ran 2 min 41 s |

Which part costs the most: text in, audio in, text out (thinking) or audio out?
Audio in: $0.0906 of the $0.1603 (57%), then audio out $0.0471 (29%), text in $0.0160 (10%) and thinking $0.0065 (4%). Audio in grows because the model hears all of its own past lines again on every turn: the first line cost $0.0071 and the last $0.0164, 2.3 times more.

## 2. Two voices or two personas

I compared: two voices, Fenrir ("excitable") and Charon ("informative"), with the same persona, on the same game.

|                               | Option A: Fenrir                                               | Option B: Charon                                       |
| ----------------------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| Cost per game                 | $0.1603                                                        | $0.1826                                                |
| Cost per line                 | $0.0114 (14 lines)                                             | $0.0101 (18 lines)                                     |
| Audio seconds per game        | 153.5 s (about 11 s a line)                                    | 142.0 s (about 7.9 s a line)                           |
| Latency (average)             | 959 ms                                                         | 982 ms                                                 |
| Cost per viewer-hour          | $3.58                                                          | $4.24 ($0.182592 x 60 / 2.58 min)                      |
| Which sounded better, and why | Fenrir: the big, excited delivery fits a Premier League caller | Charon: clear, but too calm for over-the-top reactions |

Which is cheaper? Which is better? Is the better one worth its cost?
Fenrir sounded better, and in these two runs it was also 12% cheaper per game: its longer lines mean fewer updates, so the model re-hears less of its own audio. But one run each is not enough to call Fenrir cheaper: an earlier Fenrir run of the same game had 17 lines and cost $0.1812 (server `[ai_calls]` log; Langfuse did not get it). Either way the better voice costs no more, so it is worth it.

## 3. My price

Model (pick one): **pay per game**.

|                                       | Value                             |
| ------------------------------------- | --------------------------------- |
| Price                                 | $0.99 per game                    |
| Cost to serve that unit               | $0.1603                           |
| Gross margin = (price - cost) / price | 83.8% = ($0.99 - $0.1603) / $0.99 |

How I worked out the cost of one unit:
One game is one broadcast, so the cost to serve is the Langfuse session total for Fenrir, $0.160254. With the dearer runs ($0.18), the margin is still 81.6%.

Why a customer would pay this price:
A player wants to relive their own bot's big game with a full live call, and $0.99 is less than a song download. Pay per game also fits the cost: every game we sell is a game we pay for, so heavy fans cannot make us lose money, as they could on a cheap all-you-can-watch pass ($3.58 an hour).

## 4. One residual risk

The cost of a game is not fixed. The same game with the same voice cost $0.1603 in one run and $0.1812 in another, and each line costs more the longer a session runs, because the model re-hears its own audio. A viewer who pauses, rewinds or watches a long, quiet game pays the same $0.99 but can cost us more. What I would do: watch the cost per broadcast in Langfuse for the first weeks, and if it climbs, cap the lines per game or start a fresh session halfway through a long game.

## 5. My pricing page

How viewers see the price: pay per game.

What a viewer reads on my pricing page:
**Every Color Wars match, called live by our AI commentator Barnaby Knox, for $0.99 a game.** Pick any game, press play, and hear every swing, comeback and collapse as it happens. No subscription, and no spoilers.
