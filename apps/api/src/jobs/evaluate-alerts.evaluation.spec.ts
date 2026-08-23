import { trailingBreachDurationS } from "./evaluate-alerts.evaluation";

function reading(secondsAgo: number, value: number | null) {
  return { collectedAt: new Date(Date.now() - secondsAgo * 1000), value };
}

describe("trailingBreachDurationS", () => {
  it("returns 0 for a single breaching reading (no history yet)", () => {
    const readings = [reading(0, 95)];
    expect(trailingBreachDurationS(readings, 90)).toBe(0);
  });

  it("returns 0 when the latest reading is below threshold", () => {
    const readings = [reading(300, 95), reading(150, 95), reading(0, 50)];
    expect(trailingBreachDurationS(readings, 90)).toBe(0);
  });

  it("measures the full duration when every reading breaches", () => {
    const readings = [reading(300, 95), reading(150, 96), reading(0, 97)];
    expect(trailingBreachDurationS(readings, 90)).toBe(300);
  });

  it("only counts the trailing run after a dip back above threshold", () => {
    const readings = [reading(600, 99), reading(400, 50), reading(200, 95), reading(0, 96)];
    // the dip at 400s ago resets the run -- only the last two count.
    expect(trailingBreachDurationS(readings, 90)).toBe(200);
  });

  it("treats a null reading as breaking the run, same as a low reading", () => {
    const readings = [reading(300, 95), reading(150, null), reading(0, 96)];
    expect(trailingBreachDurationS(readings, 90)).toBe(0);
  });

  it("returns 0 for an empty reading list", () => {
    expect(trailingBreachDurationS([], 90)).toBe(0);
  });
});
