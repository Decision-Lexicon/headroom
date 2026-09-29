import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const assessmentCompletions = pgTable(
  "assessment_completions",
  {
    id: id(),
    role: text("role").notNull(),
    archetypeId: text("archetype_id").notNull(),
    archetypeName: text("archetype_name").notNull(),
    ipAddress: text("ip_address"),
    city: text("city"),
    region: text("region"),
    country: text("country"),
    createdAt: createdAt(),
    email: text("email"),
    userId: varchar("user_id"),
    name: text("name"),
    resultData: jsonb("result_data"),
  },
  (table) => [
    index("assessment_completions_email_idx").on(table.email),
    index("assessment_completions_user_idx").on(table.userId),
  ],
);

export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: id(),
    email: text("email").notNull(),
    provider: text("provider").notNull(),
    googleRefreshToken: text("google_refresh_token"),
    googleAccessToken: text("google_access_token"),
    googleTokenExpiresAt: timestamp("google_token_expires_at", {
      withTimezone: true,
    }),
    icsUrl: text("ics_url"),
    icsContent: text("ics_content"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("calendar_connections_email_idx").on(table.email)],
);

export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: id(),
    connectionId: uuid("connection_id").notNull(),
    email: text("email").notNull(),
    externalId: text("external_id"),
    title: text("title"),
    description: text("description"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    attendeeCount: integer("attendee_count").notNull().default(0),
    isRecurring: boolean("is_recurring").notNull().default(false),
    location: text("location"),
    source: text("source").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("calendar_events_email_starts_idx").on(table.email, table.startsAt),
    uniqueIndex("calendar_events_connection_external_idx").on(
      table.connectionId,
      table.externalId,
    ),
  ],
);

export const cltAnalyses = pgTable(
  "clt_analyses",
  {
    id: id(),
    email: text("email").notNull(),
    analysisDate: date("analysis_date").notNull(),
    dailyLoadScore: integer("daily_load_score").notNull(),
    intrinsicLoad: integer("intrinsic_load").notNull().default(0),
    extraneousLoad: integer("extraneous_load").notNull().default(0),
    germaneLoad: integer("germane_load").notNull().default(0),
    perBlockTips: jsonb("per_block_tips").notNull().default(sql`'[]'::jsonb`),
    recommendations: jsonb("recommendations").notNull().default(sql`'[]'::jsonb`),
    summary: text("summary"),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("clt_analyses_email_date_idx").on(table.email, table.analysisDate)],
);

export const coachMessages = pgTable(
  "coach_messages",
  {
    id: id(),
    email: text("email").notNull(),
    role: text("role").notNull(),
    content: text("content"),
    parts: jsonb("parts"),
    requestId: uuid("request_id"),
    replyToId: uuid("reply_to_id"),
    createdAt: createdAt(),
  },
  (table) => [
    index("coach_messages_email_created_idx").on(table.email, table.createdAt),
    uniqueIndex("coach_messages_email_request_idx").on(table.email, table.requestId),
    uniqueIndex("coach_messages_reply_to_idx").on(table.replyToId),
  ],
);

export const corporateDomains = pgTable(
  "corporate_domains",
  {
    id: id(),
    domain: text("domain").notNull(),
    companyName: text("company_name"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex("corporate_domains_domain_idx").on(table.domain)],
);

export const dashboardCheckins = pgTable(
  "dashboard_checkins",
  {
    id: id(),
    userId: varchar("user_id"),
    email: text("email"),
    createdAt: createdAt(),
  },
  (table) => [index("dashboard_checkins_email_created_idx").on(table.email, table.createdAt)],
);

export const earlyInterestRegistrations = pgTable("early_interest_registrations", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  company: text("company").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const emailSendLog = pgTable("email_send_log", {
  id: id(),
  messageId: text("message_id"),
  templateName: text("template_name").notNull(),
  recipientEmail: text("recipient_email").notNull(),
  status: text("status").notNull(),
  errorMessage: text("error_message"),
  metadata: jsonb("metadata"),
  createdAt: createdAt(),
});

export const emailSendState = pgTable("email_send_state", {
  id: integer("id").primaryKey().default(1),
  retryAfterUntil: timestamp("retry_after_until", { withTimezone: true }),
  batchSize: integer("batch_size").notNull().default(10),
  sendDelayMs: integer("send_delay_ms").notNull().default(200),
  authEmailTtlMinutes: integer("auth_email_ttl_minutes").notNull().default(15),
  transactionalEmailTtlMinutes: integer("transactional_email_ttl_minutes").notNull().default(60),
  updatedAt: updatedAt(),
});

export const emailUnsubscribeTokens = pgTable("email_unsubscribe_tokens", {
  id: id(),
  token: text("token").notNull(),
  email: text("email").notNull(),
  createdAt: createdAt(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const interventions = pgTable(
  "interventions",
  {
    id: id(),
    email: text("email").notNull(),
    userId: varchar("user_id"),
    kind: text("kind").notNull(),
    severity: text("severity").notNull().default("moderate"),
    targetEventId: uuid("target_event_id"),
    targetDate: date("target_date"),
    title: text("title").notNull(),
    evidence: text("evidence").notNull().default(""),
    actionLabel: text("action_label").notNull().default(""),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    expectedDelta: integer("expected_delta").notNull().default(0),
    status: text("status").notNull().default("open"),
    snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [index("interventions_email_status_idx").on(table.email, table.status)],
);

export const rateLimitEvents = pgTable(
  "rate_limit_events",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    action: text("action").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("rate_limit_events_lookup_idx").on(table.identifier, table.action, table.createdAt)],
);

export const shareClicks = pgTable("share_clicks", {
  id: id(),
  platform: text("platform").notNull(),
  archetypeName: text("archetype_name").notNull(),
  createdAt: createdAt(),
  completed: boolean("completed").notNull().default(false),
});

export const signinLogs = pgTable(
  "signin_logs",
  {
    id: id(),
    userId: varchar("user_id").notNull(),
    email: text("email").notNull(),
    provider: text("provider").notNull().default("replit"),
    fullName: text("full_name"),
    avatarUrl: text("avatar_url"),
    createdAt: createdAt(),
  },
  (table) => [index("signin_logs_user_created_idx").on(table.userId, table.createdAt)],
);

export const subscribers = pgTable(
  "subscribers",
  {
    id: id(),
    userId: varchar("user_id"),
    email: text("email").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    region: text("region"),
    status: text("status").notNull().default("inactive"),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("subscribers_user_idx").on(table.userId),
    index("subscribers_email_idx").on(table.email),
  ],
);

export const suppressedEmails = pgTable(
  "suppressed_emails",
  {
    id: id(),
    email: text("email").notNull(),
    reason: text("reason").notNull(),
    metadata: jsonb("metadata"),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("suppressed_emails_email_idx").on(table.email)],
);