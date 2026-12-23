import { describe, expect, it } from "vitest";
import {
  analyzeCalendar,
  analyzeCalendarDay,
  calendarAiFactor,
  calculateDailyLoadScore,
  classifyCalendarBlock,
  type CalendarBlock,
} from "../../../api-server/src/lib/calendarScoring";
import {
  calendarAnalysisRange,
  toCalendarAnalysisPayload,
  toPersistedCalendarAnalyses,
} from "../../../api-server/src/lib/calendarPersistence";
import {
  calendarDateKey,
  calendarCivilDateToInstant,
  displayCalendarTitle,
  googleCalendarWindow,
  normalizeCalendarTitle,
  parseIcsEvents,
  providerCalendarInstant,
} from "../../../api-server/src/lib/calendarImport";

const block = (
  id: string,
  title: string | null,
  start: string,
  end: string,
  attendeeCount = 0,
): CalendarBlock => ({
  id,
  title,
  startsAt: new Date(`2026-08-31T${start}:00Z`),
  endsAt: new Date(`2026-08-31T${end}:00Z`),
  attendeeCount,
});

describe("deterministic calendar scoring", () => {
  it("classifies title classes and keeps independent large/focus flags", () => {
    expect(classifyCalendarBlock(block("complex", "Roadmap review", "09:00", "10:00", 6))).toMatchObject({
      className: "complex",
      isComplex: true,
      isReview: true,
      isLarge: true,
    });
    expect(classifyCalendarBlock(block("routine", "Weekly sync", "09:00", "09:30", 2)).className).toBe(
      "routine",
    );
    expect(classifyCalendarBlock(block("large", "Partner call", "09:00", "09:30", 6)).className).toBe(
      "large",
    );
    expect(classifyCalendarBlock(block("focus", "Build", "09:00", "10:30", 1)).className).toBe(
      "focus",
    );
    expect(classifyCalendarBlock(block("untitled", "   ", "09:00", "09:30")).className).toBe(
      "untitled",
    );
  });

  it("applies duration saturation, attendee load, adjacency, off-hours, and routine triggers", () => {
    const result = analyzeCalendarDay(
      "2026-08-31",
      [
        block("a", "Planning", "07:30", "10:30", 6),
        block("b", "Long sync", "10:35", "11:15", 2),
      ],
      "think",
    );
    expect(result.intrinsicLoad).toBe(15);
    expect(result.extraneousLoad).toBe(14);
    expect(result.perBlockTips.map((tip) => tip.trigger)).toEqual([
      "off_hours",
      "large_complex",
      "adjacency",
      "long_routine",
    ]);
    expect(result.interventions.map((item) => item.kind)).toEqual([
      "defer",
      "chunk",
      "add_buffer",
      "batch",
    ]);
  });

  it("adds focus and small-group complex growth, fragmentation, and AI multipliers", () => {
    const events = [
      block("focus", "Focus", "09:00", "10:30", 1),
      block("research", "Research", "11:00", "12:00", 3),
      block("three", "Status", "13:00", "13:15"),
      block("four", "Status", "13:30", "13:45"),
      block("five", "Status", "14:00", "14:15"),
      block("six", "Status", "14:30", "14:45"),
    ];
    const standard = analyzeCalendarDay("2026-08-31", events, "think");
    const judge = analyzeCalendarDay(
      "2026-08-31",
      [...events, block("seven", "Status", "15:00", "15:15")],
      "judge",
    );
    expect(standard.germaneLoad).toBe(9);
    expect(standard.extraneousLoad).toBe(2);
    expect(judge.extraneousLoad).toBe(4);
    expect(judge.dailyLoadScore).toBeGreaterThan(standard.dailyLoadScore);
    expect(calendarAiFactor("both")).toBe(1.2);
    expect(calendarAiFactor("judge")).toBe(1.12);
    expect(calendarAiFactor("execute")).toBe(1);
  });

  it("uses AI review batching, focus defense ordering, bands, and recommendation precedence", () => {
    const result = analyzeCalendarDay(
      "2026-08-31",
      [
        block("focus", "Focus", "09:00", "10:30", 1),
        block("review", "Review", "10:30", "11:00", 3),
        block("review2", "Review", "11:00", "11:30", 3),
      ],
      "both",
    );
    expect(result.perBlockTips[0]?.trigger).toBe("focus");
    expect(result.perBlockTips.filter((tip) => tip.trigger === "ai_review")).toHaveLength(2);
    expect(result.recommendations[0]).toBe(
      "Your AI Load is high — verification all day with no protected thinking block. Claim 90 minutes with AI closed.",
    );
    expect(result.summary).toContain("Light");

    const healthy = analyzeCalendarDay(
      "2026-08-31",
      [
        block("focus1", "Focus", "08:00", "09:30", 1),
        block("focus2", "Focus", "11:00", "12:30", 1),
        block("focus3", "Focus", "14:00", "15:30", 1),
        block("focus4", "Focus", "17:00", "18:30", 1),
      ],
      "think",
    );
    expect(healthy.recommendations[0]).toBe("Healthy balance — keep this pattern.");
    expect(healthy.summary).toContain("Light");

    const empty = analyzeCalendarDay("2026-08-31", [], "judge");
    expect(empty).toMatchObject({
      dailyLoadScore: 0,
      intrinsicLoad: 0,
      extraneousLoad: 0,
      germaneLoad: 0,
      recommendations: [
        "Open day — schedule one 90-minute focus block before the day fills up.",
      ],
    });
  });

  it("matches the blueprint calendar example and each recommendation branch", () => {
    // The blueprint's displayed no-AI example says 47, but its stated
    // formula evaluates to 46; the formula is the authoritative rule.
    expect(calculateDailyLoadScore(40, 30, 20, "unknown")).toBe(46);
    expect(calculateDailyLoadScore(40, 30, 20, "judge")).toBe(49);

    const fragmented = analyzeCalendarDay(
      "2026-08-31",
      Array.from({ length: 10 }, (_, index) =>
        block(
          `fragment-${index}`,
          "Task",
          `${String(8 + Math.floor(index / 4)).padStart(2, "0")}:${String((index % 4) * 15).padStart(2, "0")}`,
          `${String(8 + Math.floor((index + 1) / 4)).padStart(2, "0")}:${String(((index + 1) % 4) * 15).padStart(2, "0")}`,
        ),
      ),
      "think",
    );
    expect(fragmented.extraneousLoad).toBeGreaterThan(40);
    expect(fragmented.recommendations[0]).toBe(
      "Reduce context switching: batch similar meetings into one block.",
    );

    const complex = analyzeCalendarDay(
      "2026-08-31",
      [
        block("c1", "Planning", "08:00", "10:00", 6),
        block("c2", "Planning", "10:30", "12:30", 6),
        block("c3", "Planning", "13:00", "15:00", 6),
        block("c4", "Planning", "15:30", "17:30", 6),
        block("c5", "Planning", "18:00", "20:00", 6),
      ],
      "think",
    );
    expect(complex.intrinsicLoad).toBeGreaterThan(50);
    expect(complex.germaneLoad).toBe(0);
    expect(complex.recommendations[0]).toBe(
      "High-complexity day with no deep-work block — carve out 90 minutes.",
    );

    const aiEmptyThinking = analyzeCalendarDay(
      "2026-08-31",
      [block("review", "Review", "09:00", "09:30", 3)],
      "judge",
    );
    expect(aiEmptyThinking.recommendations[0]).toContain(
      "Your AI Load is high",
    );

    const overload = analyzeCalendarDay(
      "2026-08-31",
      Array.from({ length: 7 }, (_, index) =>
        block(`overlap-${index}`, "Planning", "09:00", "11:00", 3),
      ),
      "think",
    );
    expect(overload.extraneousLoad).toBe(34);
    expect(overload.dailyLoadScore).toBeGreaterThanOrEqual(70);
    expect(overload.recommendations[0]).toContain("Overload risk");
  });

  it("honors exact threshold boundaries", () => {
    const boundary = analyzeCalendarDay(
      "2026-08-31",
      [
        block("first", "Sync", "08:00", "08:30", 2),
        block("second", "Sync", "08:40", "09:10", 2),
        block("third", "Sync", "19:00", "19:30", 2),
      ],
      "think",
    );
    expect(boundary.perBlockTips.map((tip) => tip.trigger)).toEqual([
      "off_hours",
    ]);
    expect(boundary.extraneousLoad).toBe(4);
  });

  it("groups multiple dates deterministically", () => {
    const days = analyzeCalendar([
      block("monday", "Planning", "09:00", "10:00"),
      {
        ...block("tuesday", "Sync", "09:00", "09:30"),
        startsAt: new Date("2026-09-01T09:00:00Z"),
        endsAt: new Date("2026-09-01T09:30:00Z"),
      },
    ]);
    expect(days.map((day) => day.analysisDate)).toEqual(["2026-08-31", "2026-09-01"]);
  });

  it("persists and returns Open rows for empty and gap days", () => {
    const emptyRange = calendarAnalysisRange([], new Date("2026-08-31T12:00:00Z"));
    expect(emptyRange).toEqual({
      startDate: "2026-08-31",
      endDate: "2026-09-13",
    });
    const emptyDays = analyzeCalendar([], "unknown", emptyRange);
    const persisted = toPersistedCalendarAnalyses("api-test@example.com", emptyDays);
    expect(persisted).toHaveLength(14);
    expect(persisted.every((row) => row.dailyLoadScore === 0)).toBe(true);
    expect(persisted[0]?.recommendations).toEqual([
      "Open day — schedule one 90-minute focus block before the day fills up.",
    ]);

    const gapRange = calendarAnalysisRange(["2026-08-31", "2026-09-02"]);
    const gapDays = analyzeCalendar([], "unknown", gapRange);
    expect(gapDays.map((day) => day.analysisDate)).toEqual([
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
    ]);
    const payload = toCalendarAnalysisPayload(persisted[0]!);
    expect(payload).toMatchObject({
      analysis_date: "2026-08-31",
      daily_load_score: 0,
      intrinsic_load: 0,
      extraneous_load: 0,
      germane_load: 0,
      recommendations: [
        "Open day — schedule one 90-minute focus block before the day fills up.",
      ],
    });
    expect(payload).not.toHaveProperty("email");
  });

  it("keeps provider-empty titles unnamed while using a UI fallback, and bounds Google to two weeks", () => {
    expect(normalizeCalendarTitle("   ")).toBeNull();
    expect(displayCalendarTitle(null)).toBe("Untitled");
    expect(displayCalendarTitle("  Planning  ")).toBe("Planning");

    const reference = new Date("2026-09-03T15:30:00Z");
    const googleWindow = googleCalendarWindow(reference);
    expect(googleWindow.timeMin.toISOString()).toBe("2026-08-31T00:00:00.000Z");
    expect(googleWindow.timeMax.toISOString()).toBe("2026-09-14T00:00:00.000Z");
    expect(googleWindow.analysisRange).toEqual({
      startDate: "2026-08-31",
      endDate: "2026-09-13",
    });
    expect(
      calendarAnalysisRange(["2026-07-01"], reference, "google"),
    ).toEqual(googleWindow.analysisRange);
  });

  it("scores local dates and core hours from the supplied IANA zone", () => {
    const midnightInKualaLumpur = {
      ...block("midnight", "Planning", "00:30", "01:30"),
      startsAt: new Date("2026-08-31T16:30:00Z"),
      endsAt: new Date("2026-08-31T17:30:00Z"),
    };
    const morningInKualaLumpur = {
      ...block("morning", "Planning", "07:30", "08:30"),
      startsAt: new Date("2026-09-01T00:30:00Z"),
      endsAt: new Date("2026-09-01T01:30:00Z"),
    };
    const days = analyzeCalendar(
      [midnightInKualaLumpur, morningInKualaLumpur],
      "think",
      undefined,
      "Asia/Kuala_Lumpur",
    );
    expect(days.map((day) => day.analysisDate)).toEqual(["2026-09-01"]);
    expect(days[0]?.perBlockTips.filter((tip) => tip.trigger === "off_hours")).toHaveLength(1);
    expect(
      analyzeCalendarDay("2026-09-01", [morningInKualaLumpur], "think", "Asia/Kuala_Lumpur")
        .perBlockTips.filter((tip) => tip.trigger === "off_hours"),
    ).toHaveLength(0);

    const evening = {
      ...block("evening", "Planning", "19:30", "20:30"),
      startsAt: new Date("2026-09-01T11:30:00Z"),
      endsAt: new Date("2026-09-01T12:30:00Z"),
    };
    expect(
      analyzeCalendarDay("2026-09-01", [evening], "think", "Asia/Kuala_Lumpur")
        .perBlockTips.map((tip) => tip.trigger),
    ).toContain("off_hours");
  });

  it("holds one AI-free block per day when judgment-heavy AI has no focus block", () => {
    const result = analyzeCalendarDay(
      "2026-09-01",
      [block("review", "Review", "09:00", "09:30", 3)],
      "judge",
    );
    expect(result.interventions.filter((item) => item.kind === "ai_free_block")).toEqual([
      expect.objectContaining({
        eventId: null,
        title: "Hold one AI-free block",
        actionLabel: "Hold one AI-free block per day.",
      }),
    ]);

    const focus = analyzeCalendarDay(
      "2026-09-01",
      [block("focus", "Focus", "09:00", "10:30", 1)],
      "judge",
    );
    expect(focus.interventions.filter((item) => item.kind === "ai_free_block")).toHaveLength(0);
  });

  it("uses local midnight boundaries for a DST-changing Google window", () => {
    const window = googleCalendarWindow(
      new Date("2026-11-05T12:00:00Z"),
      "America/Los_Angeles",
    );
    expect(window.analysisRange).toEqual({
      startDate: "2026-11-02",
      endDate: "2026-11-15",
    });
    expect(window.timeMin.toISOString()).toBe("2026-11-02T08:00:00.000Z");
    expect(window.timeMax.toISOString()).toBe("2026-11-16T08:00:00.000Z");
  });

  it("interprets ICS TZID, floating, and all-day values as civil times", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:tzid",
      "DTSTART;TZID=America/New_York:20260901T090000",
      "DTEND;TZID=America/New_York:20260901T100000",
      "SUMMARY:New York planning",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:floating",
      "DTSTART:20260901T090000",
      "DTEND:20260901T100000",
      "SUMMARY:Floating planning",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:all-day",
      "DTSTART;VALUE=DATE:20260901",
      "DTEND;VALUE=DATE:20260902",
      "SUMMARY:Company holiday",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const events = parseIcsEvents(ics, "America/New_York");
    expect(events).toHaveLength(3);
    expect(events[0]?.startsAt.toISOString()).toBe("2026-09-01T13:00:00.000Z");
    expect(events[1]?.startsAt.toISOString()).toBe("2026-09-01T13:00:00.000Z");
    expect(events[2]?.startsAt.toISOString()).toBe("2026-09-01T04:00:00.000Z");
    expect(calendarDateKey(events[2]!.startsAt, "America/New_York")).toBe("2026-09-01");
  });

  it("keeps ICS events that use DURATION or an all-day start without DTEND", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:duration",
      "DTSTART;TZID=America/New_York:20260901T090000",
      "DURATION:PT45M",
      "SUMMARY:Duration planning",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:all-day-open",
      "DTSTART;VALUE=DATE:20260901",
      "SUMMARY:All-day offsite",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const events = parseIcsEvents(ics, "America/New_York");
    expect(events).toHaveLength(2);
    expect(events[0]?.startsAt.toISOString()).toBe("2026-09-01T13:00:00.000Z");
    expect(events[0]?.endsAt.toISOString()).toBe("2026-09-01T13:45:00.000Z");
    expect(events[1]?.startsAt.toISOString()).toBe("2026-09-01T04:00:00.000Z");
    expect(events[1]?.endsAt.toISOString()).toBe("2026-09-02T04:00:00.000Z");
  });

  it("interprets Google-style all-day dates at local midnight in both offset directions", () => {
    const newYork = providerCalendarInstant(
      "2026-09-01",
      "America/New_York",
      true,
    );
    const kualaLumpur = providerCalendarInstant(
      "2026-09-01",
      "Asia/Kuala_Lumpur",
      true,
    );
    expect(newYork.toISOString()).toBe("2026-09-01T04:00:00.000Z");
    expect(kualaLumpur.toISOString()).toBe("2026-08-31T16:00:00.000Z");
    expect(calendarCivilDateToInstant("2026-09-01", "America/New_York")).toEqual(
      newYork,
    );
  });
});