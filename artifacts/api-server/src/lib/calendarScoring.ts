import {
  calendarDateKey,
  calendarStartHour,
} from "./calendarImport";

export type CalendarAiMode = "think" | "judge" | "both" | "execute" | "unknown";

export type CalendarBlockClass =
  | "complex"
  | "routine"
  | "large"
  | "focus"
  | "untitled"
  | "standard";

export interface CalendarBlock {
  id: string;
  title: string | null;
  startsAt: Date;
  endsAt: Date;
  attendeeCount: number;
}

export interface CalendarBlockTip {
  event_id: string;
  category: "intrinsic" | "extraneous" | "germane";
  action: string;
  tip: string;
  load: number;
  risk: "low" | "moderate" | "high";
  trigger: string;
}

export interface CalendarIntervention {
  eventId: string | null;
  kind: string;
  severity: "low" | "moderate" | "high";
  title: string;
  evidence: string;
  actionLabel: string;
  payload: { message: string; decline_note: string };
  expectedDelta: number;
}

export interface CalendarDayAnalysis {
  analysisDate: string;
  dailyLoadScore: number;
  intrinsicLoad: number;
  extraneousLoad: number;
  germaneLoad: number;
  perBlockTips: CalendarBlockTip[];
  recommendations: string[];
  summary: string;
  interventions: CalendarIntervention[];
  classes: Record<string, CalendarBlockClass>;
}

const COMPLEX_TITLE =
  /\b(strategy|design|review|interview|planning|kickoff|architecture|deep|writing|research|presentation|board|roadmap)\b/i;
const ROUTINE_TITLE =
  /\b(standup|sync|catch[- ]up|check[- ]in|1:1|status|update)\b/i;

const clamp = (value: number, minimum = 0, maximum = 100) =>
  Math.max(minimum, Math.min(maximum, value));

const roundAndClamp = (value: number) => clamp(Math.round(value));

function minutesFor(block: CalendarBlock) {
  return Math.max(0, (block.endsAt.getTime() - block.startsAt.getTime()) / 60000);
}

function usableTitle(title: string | null) {
  return title?.trim() ?? "";
}

export function classifyCalendarBlock(block: CalendarBlock): {
  className: CalendarBlockClass;
  isComplex: boolean;
  isReview: boolean;
  isRoutine: boolean;
  isLarge: boolean;
  isFocus: boolean;
  isUntitled: boolean;
  durationMinutes: number;
} {
  const title = usableTitle(block.title);
  const durationMinutes = minutesFor(block);
  const isComplex = Boolean(title && COMPLEX_TITLE.test(title));
  const isReview = Boolean(title && /\breview\b/i.test(title));
  const isRoutine = Boolean(title && ROUTINE_TITLE.test(title));
  const isLarge = block.attendeeCount >= 6;
  const isFocus = block.attendeeCount <= 1 && durationMinutes >= 90;
  const isUntitled = !title;

  // The named classes are descriptive; the scoring rules use the independent
  // flags above so a large review or a complex focus block gets both effects.
  const className: CalendarBlockClass = isUntitled
    ? "untitled"
    : isComplex
      ? "complex"
      : isRoutine
        ? "routine"
        : isLarge
          ? "large"
          : isFocus
            ? "focus"
            : "standard";

  return {
    className,
    isComplex,
    isReview,
    isRoutine,
    isLarge,
    isFocus,
    isUntitled,
    durationMinutes,
  };
}

function aiFactor(mode: CalendarAiMode) {
  return mode === "both" ? 1.2 : mode === "judge" ? 1.12 : 1;
}

function isAiHeavy(mode: CalendarAiMode) {
  return mode === "judge" || mode === "both";
}

function localDayKey(date: Date, timeZone: string) {
  return calendarDateKey(date, timeZone);
}

function localStartHour(date: Date, timeZone: string) {
  return calendarStartHour(date, timeZone);
}

function riskFor(load: number): "low" | "moderate" | "high" {
  return load >= 70 ? "high" : load >= 40 ? "moderate" : "low";
}

function interventionFor(
  block: CalendarBlock,
  date: string,
  kind: string,
  title: string,
  evidence: string,
  actionLabel: string,
  expectedDelta: number,
): CalendarIntervention {
  const message = actionLabel;
  return {
    eventId: block.id,
    kind,
    severity: expectedDelta >= 5 ? "moderate" : "low",
    title,
    evidence,
    actionLabel,
    payload: { message, decline_note: message },
    expectedDelta,
  };
}

function dailyAiFreeIntervention(analysisDate: string): CalendarIntervention {
  const actionLabel = "Hold one AI-free block per day.";
  return {
    eventId: null,
    kind: "ai_free_block",
    severity: "moderate",
    title: "Hold one AI-free block",
    evidence: "No 90-minute AI-free focus block is scheduled on this day.",
    actionLabel,
    payload: { message: actionLabel, decline_note: actionLabel },
    expectedDelta: 6,
  };
}

export function analyzeCalendarDay(
  analysisDate: string,
  inputBlocks: CalendarBlock[],
  mode: CalendarAiMode = "unknown",
  timeZone = "UTC",
): CalendarDayAnalysis {
  const blocks = [...inputBlocks].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
  );

  if (blocks.length === 0) {
    return {
      analysisDate,
      dailyLoadScore: 0,
      intrinsicLoad: 0,
      extraneousLoad: 0,
      germaneLoad: 0,
      perBlockTips: [],
      recommendations: [
        "Open day — schedule one 90-minute focus block before the day fills up.",
      ],
      summary: "Open day — schedule one 90-minute focus block before it fills up.",
      interventions: isAiHeavy(mode)
        ? [dailyAiFreeIntervention(analysisDate)]
        : [],
      classes: {},
    };
  }

  let intrinsic = 0;
  let extraneous = 0;
  let germane = 0;
  const tips: CalendarBlockTip[] = [];
  const interventions: CalendarIntervention[] = [];
  const classes: Record<string, CalendarBlockClass> = {};
  const factor = aiFactor(mode);

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]!;
    const details = classifyCalendarBlock(block);
    const duration = details.durationMinutes;
    classes[block.id] = details.className;

    const base = details.isComplex ? 6 : details.isRoutine ? 2 : 4;
    const intrinsicContribution =
      base * Math.min(2, duration / 60) + (details.isLarge ? 2 : 0);
    intrinsic += intrinsicContribution;

    const blockToxicTriggers: Array<{
      action: string;
      tip: string;
      points: number;
      trigger: string;
      intervention: CalendarIntervention;
    }> = [];

    if (index > 0) {
      const previous = blocks[index - 1]!;
      const gapMinutes =
        (block.startsAt.getTime() - previous.endsAt.getTime()) / 60000;
      if (gapMinutes < 10) {
        const action = "add_buffer";
        const tip =
          "Back-to-back — add a 10-minute buffer to reset working memory.";
        blockToxicTriggers.push({
          action,
          tip,
          points: 5,
          trigger: "adjacency",
          intervention: interventionFor(
            block,
            analysisDate,
            action,
            `Buffer before “${usableTitle(block.title) || "Untitled block"}”`,
            "This block starts less than 10 minutes after the previous block.",
            "Add a 10-minute buffer before this block.",
            5,
          ),
        });
      }
    }

    const startHour = localStartHour(block.startsAt, timeZone);
    if (startHour < 8 || startHour >= 19) {
      const action = "defer";
      const tip =
        "Outside core hours — defer if not urgent; off-hour load compounds fatigue.";
      blockToxicTriggers.push({
        action,
        tip,
        points: 4,
        trigger: "off_hours",
        intervention: interventionFor(
          block,
          analysisDate,
          action,
          `Defer “${usableTitle(block.title) || "Untitled block"}”`,
          "This block starts outside the 08:00–19:00 core-hours window.",
          "Defer this block if it is not urgent.",
          4,
        ),
      });
    }

    if (details.isLarge && details.isComplex) {
      const action = "chunk";
      const tip =
        "Split into a pre-read plus a decision call to lower Toxic Load.";
      blockToxicTriggers.push({
        action,
        tip,
        points: 3,
        trigger: "large_complex",
        intervention: interventionFor(
          block,
          analysisDate,
          action,
          `Chunk “${usableTitle(block.title) || "Untitled block"}”`,
          "This is both a complex block and a meeting with at least six attendees.",
          "Split this into a pre-read plus a decision call.",
          3,
        ),
      });
    }

    if (details.isRoutine && duration > 30) {
      const action = "batch";
      const tip =
        "Cap at 25 minutes and batch with other status meetings.";
      blockToxicTriggers.push({
        action,
        tip,
        points: 2,
        trigger: "long_routine",
        intervention: interventionFor(
          block,
          analysisDate,
          action,
          `Batch “${usableTitle(block.title) || "Untitled block"}”`,
          `This routine block lasts ${Math.round(duration)} minutes.`,
          "Cap this at 25 minutes and batch it with other status meetings.",
          2,
        ),
      });
    }

    const blockToxic = blockToxicTriggers.reduce(
      (sum, trigger) => sum + trigger.points,
      0,
    );
    extraneous += blockToxic;

    if (details.isFocus) {
      germane += 6;
      interventions.push(
        interventionFor(
          block,
          analysisDate,
          "preserve",
          `Protect “${usableTitle(block.title) || "Focus block"}”`,
          "This is a 90-minute focus block with no more than one attendee.",
          "Protect it, silence notifications, and refuse overlaps.",
          6,
        ),
      );
    }
    if (details.isComplex && duration >= 45 && block.attendeeCount <= 3) {
      germane += 3;
    }

    const unadjustedBlockLoad =
      0.5 * intrinsicContribution +
      0.7 * (blockToxic * factor) -
      0.25 * (details.isFocus ? 6 : 0);
    for (const trigger of blockToxicTriggers) {
      tips.push({
        event_id: block.id,
        category: "extraneous",
        action: trigger.action,
        tip: trigger.tip,
        load: roundAndClamp(unadjustedBlockLoad),
        risk: riskFor(roundAndClamp(unadjustedBlockLoad)),
        trigger: trigger.trigger,
      });
      interventions.push(trigger.intervention);
    }
    if (details.isFocus) {
      tips.push({
        event_id: block.id,
        category: "germane",
        action: "preserve",
        tip: "Focus block — protect it, silence notifications, and refuse overlaps.",
        load: roundAndClamp(unadjustedBlockLoad),
        risk: riskFor(roundAndClamp(unadjustedBlockLoad)),
        trigger: "focus",
      });
    }
  }

  if (blocks.length >= 6) {
    extraneous += 2 * (blocks.length - 5);
  }

  if (isAiHeavy(mode)) {
    for (const block of blocks) {
      const details = classifyCalendarBlock(block);
      if (details.isReview && details.durationMinutes >= 30) {
        tips.push({
          event_id: block.id,
          category: "extraneous",
          action: "batch",
          tip: "AI verification block — batch review work to contain checking overhead.",
          load: roundAndClamp(0.5 * 4 + 0.7 * (3 * factor)),
          risk: "moderate",
          trigger: "ai_review",
        });
      }
    }

    // Focus defense is deliberately first when judgment-heavy AI is active.
    const focusTips = tips.filter((tip) => tip.trigger === "focus");
    const otherTips = tips.filter((tip) => tip.trigger !== "focus");
    tips.splice(0, tips.length, ...focusTips, ...otherTips);
    const focusInterventions = interventions.filter(
      (intervention) => intervention.kind === "preserve",
    );
    const otherInterventions = interventions.filter(
      (intervention) => intervention.kind !== "preserve",
    );
    interventions.splice(
      0,
      interventions.length,
      ...focusInterventions,
      ...otherInterventions,
    );
    if (!blocks.some((block) => classifyCalendarBlock(block).isFocus)) {
      interventions.push(dailyAiFreeIntervention(analysisDate));
    }
  }

  const intrinsicValue = roundAndClamp(intrinsic);
  const extraneousValue = roundAndClamp(extraneous);
  const germaneValue = roundAndClamp(germane);
  const raw =
    0.5 * intrinsicValue +
    0.7 * (extraneousValue * factor) -
    0.25 * germaneValue;
  const dailyLoadScore = roundAndClamp(raw + 10);

  const recommendations =
    extraneousValue > 40
      ? ["Reduce context switching: batch similar meetings into one block."]
      : intrinsicValue > 50 && germaneValue < 15
        ? ["High-complexity day with no deep-work block — carve out 90 minutes."]
        : isAiHeavy(mode) && germaneValue < 15
          ? [
              "Your AI Load is high — verification all day with no protected thinking block. Claim 90 minutes with AI closed.",
            ]
          : dailyLoadScore >= 70
            ? ["Overload risk. Move one meeting to tomorrow or convert it to async."]
            : germaneValue >= 20 && dailyLoadScore < 50
              ? ["Healthy balance — keep this pattern."]
              : [];

  const band =
    dailyLoadScore >= 70
      ? "Heavy"
      : dailyLoadScore >= 50
        ? "Busy"
        : dailyLoadScore >= 30
          ? "Balanced"
          : "Light";

  return {
    analysisDate,
    dailyLoadScore,
    intrinsicLoad: intrinsicValue,
    extraneousLoad: extraneousValue,
    germaneLoad: germaneValue,
    perBlockTips: tips,
    recommendations,
    summary: `${band} day — ${recommendations[0] ?? "the schedule has no dominant intervention."}`,
    interventions,
    classes,
  };
}

export function analyzeCalendar(
  blocks: CalendarBlock[],
  mode: CalendarAiMode = "unknown",
  dateRange?: { startDate: string; endDate: string },
  timeZone = "UTC",
): CalendarDayAnalysis[] {
  const byDay = new Map<string, CalendarBlock[]>();
  for (const block of blocks) {
    const day = localDayKey(block.startsAt, timeZone);
    byDay.set(day, [...(byDay.get(day) ?? []), block]);
  }
  const dates =
    dateRange
      ? datesBetween(dateRange.startDate, dateRange.endDate)
      : Array.from(byDay.keys()).sort();
  return dates.map((date) =>
    analyzeCalendarDay(date, byDay.get(date) ?? [], mode, timeZone),
  );
}

export function calendarAiFactor(mode: CalendarAiMode) {
  return aiFactor(mode);
}

export function datesBetween(startDate: string, endDate: string) {
  const dates: string[] = [];
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
}

export function calculateDailyLoadScore(
  intrinsic: number,
  extraneous: number,
  germane: number,
  mode: CalendarAiMode = "unknown",
) {
  const intrinsicValue = roundAndClamp(intrinsic);
  const extraneousValue = roundAndClamp(extraneous);
  const germaneValue = roundAndClamp(germane);
  return roundAndClamp(
    0.5 * intrinsicValue +
      0.7 * (extraneousValue * aiFactor(mode)) -
      0.25 * germaneValue +
      10,
  );
}