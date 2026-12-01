// The watch page keeps the result secret until the replay reaches the end.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Watch } from "@/components/watch";
import { fakeGame } from "./helpers/game";

const game = fakeGame(
  Array.from({ length: 30 }, (_, i) => [5 + i, 5 + 2 * i]),
  { winner: "blue", reason: "territory", territory: { red: 34, blue: 63 } },
);
const slider = () =>
  screen.getByRole("slider", { name: "Turn" }) as HTMLInputElement;

describe("Watch: no spoilers", () => {
  it("hides the result until the last turn, then shows it", () => {
    render(<Watch game={game} aiConfigured={false} />);
    expect(screen.queryByTestId("final-result")).toBeNull();
    expect(document.body.textContent).not.toMatch(/wins|34–63/);

    fireEvent.change(slider(), { target: { value: "29" } });
    expect(screen.getByTestId("final-result")).toHaveTextContent(
      "Final: Bo wins 34–63",
    );

    // Jump back: the result hides again.
    fireEvent.change(slider(), { target: { value: "10" } });
    expect(screen.queryByTestId("final-result")).toBeNull();
  });
});
