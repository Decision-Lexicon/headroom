import { describe, expect, it } from "vitest";
import {
  SCORING_MATRIX,
  calculateResults,
  classify,
  getBurnoutRiskFromScores,
  normalize,
} from "./scoring";

describe("deterministic assessment scoring", () => {
  it("keeps the blueprint matrix intact and normalizes the worked example", () => {
    expect(SCORING_MATRIX.Q1?.A).toEqual({ E: 1, I: 2, G: 3 });
    expect(SCORING_MATRIX.Q6?.C).toEqual({ E: 3, I: 3, G: 2 });
    expect(normalize(6)).toBe(0);
    expect(normalize(12)).toBe(5);
    expect(normalize(18)).toBe(10);
    expect(normalize(0)).toBe(0);

    const result = calculateResults(
      { 1: "A", 2: "B", 3: "A", 4: "A", 5: "D", 6: "C", 7: "B" },
      null,
    );
    expect(result.totalScore).toBe(42);
    expect(result.percentage).toBe(78);
    expect(result.archetype.id).toBe("conductor");
    expect(result.dimensionScores.map((score) => score.score)).toEqual([
      5, 7.5, 7.5, 8,
    ]);
    expect(result.aiLoad?.mode).toBe("judge");
  });

  it("resolves the overlapping low-dimensional archetypes in favor of Steady Hand", () => {
    expect(classify(3, 3, 3, {}, null)).toBe("steady_hand");
    expect(classify(4, 3, 3, {}, null)).toBe("ghost");
    expect(classify(3, 4, 3, {}, null)).toBe("conductor");
  });

  it("keeps the archetype cascade precedence deterministic", () => {
    expect(classify(3, 7, 7, {}, null)).toBe("architect");
    expect(classify(7, 6, 3, {}, null)).toBe("firefighter");
    expect(classify(7, 7, 6, {}, null)).toBe("accumulator");
    expect(classify(6, 6, 7, {}, null)).toBe("connector");
    expect(classify(4, 4, 4, {}, null)).toBe("conductor");
    expect(classify(7, 7, 7, {}, null)).toBe("architect");
    expect(classify(5, 5, 5, { 4: "B", 6: "A" }, "A")).toBe("sprinter");
  });

  it("applies the burnout rules and the exact AI verification escalation", () => {
    expect(getBurnoutRiskFromScores("accumulator", 7, 7, 3, null)).toMatchObject({
      level: "high",
      label: "High — Active Risk",
    });
    expect(getBurnoutRiskFromScores("ghost", 3, 3, 2, null).label).toBe(
      "High — Silent Burnout Risk",
    );
    expect(getBurnoutRiskFromScores("sprinter", 5, 5, 5, "A").label).toBe(
      "Moderate — Cycle Collapse Risk",
    );
    expect(getBurnoutRiskFromScores("connector", 5, 5, 7, null).label).toBe(
      "Low — Environment Mismatch Risk",
    );

    const result = calculateResults(
      { 1: "B", 2: "D", 3: "C", 4: "D", 5: "B", 6: "B", 7: "B" },
      null,
    );
    expect(result.aiLoad?.mode).toBe("judge");
    expect(result.burnoutRisk).toMatchObject({
      level: "high",
      label: "High — Verification Overhead",
    });
    expect(result.burnoutRisk.earlyIntervention).toContain(
      "Name one category of AI output you stop verifying this week",
    );
    expect(result.burnoutRisk.earlyIntervention).toContain(
      "hold one block with no AI at all",
    );
  });

  it("supports every AI mode and defaults legacy results to think", () => {
    const expected = [
      ["A", "think", 6, "Moderate"],
      ["B", "judge", 8, "High"],
      ["C", "both", 9.5, "Highest"],
      ["D", "execute", 3.5, "Low"],
    ] as const;
    for (const [answer, mode, score, band] of expected) {
      const result = calculateResults(
        { 1: "A", 2: "A", 3: "A", 4: "A", 5: "A", 6: "A", 7: answer },
        null,
      );
      expect(result.aiLoad).toMatchObject({ mode, score, band });
      expect(result.aiLoad?.split).toBeDefined();
    }
    expect(
      calculateResults(
        { 1: "A", 2: "A", 3: "A", 4: "A", 5: "A", 6: "A" },
        null,
      ).aiLoad?.mode,
    ).toBe("think");
  });
});