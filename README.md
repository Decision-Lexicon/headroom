# Headroom

Headroom is a work-pattern and cognitive-load assessment and coaching application. It combines a deterministic assessment, calendar analysis, personalized coaching, and a sample-data enterprise demo called the Behavioral OS.

> **Sensitive-data notice:** Headroom processes assessment answers and burnout-risk indicators, imported calendar details, and private coaching conversations. These records can reveal sensitive information about a person's wellbeing, work, and relationships. Do not use production data in development, commit personal data, or enter information about another person unless you have permission and an appropriate basis to do so.

## What the application does

- Scores six fixed work-pattern assessment questions across Friction, Complexity, and Growth; AI-use mode is an additional, separate input.
- Applies deterministic rules to produce a work-pattern archetype and burnout-risk marker. These are not medical diagnoses.
- Reads Google Calendar through the read-only `calendar.readonly` scope or accepts an iCalendar (`.ics`) import, then derives daily cognitive-load scores and scheduling suggestions.
- Stores coaching messages and replies so a signed-in user can return to their conversation.
- Includes the `/evolution` and `/evolution/demo` Behavioral OS pages. The enterprise data displayed there is scripted sample data, not a live SAP, Workday, Workfront, ERP, or MarginMix integration.

## Privacy and data handling

This section describes what the current application code does. It is a technical summary, not legal advice or a promise about a provider's independent handling of data. The in-app [Privacy Policy](https://headroomapp.co/privacy) contains the service's privacy commitments and contact route.

### Data the application stores

- **Account and security data:** email address, name and profile fields, signed-in sessions, sign-in records, and information used to rate-limit authentication. Assessment submissions can also include role, answers/results, an email or name, and limited request-location metadata.
- **Calendar data:** Google OAuth tokens are held server-side. Synced event records include event title, description, start/end times, attendee count, recurrence, location, and provider event identifier. Google sync requests a rolling window from 60 days in the past to 30 days ahead and replaces the stored Google event rows when it syncs successfully.
- **iCalendar imports:** the submitted `.ics` text and parsed event records are stored with the account. Unlike the Google sync path, the import path does not currently apply the same rolling-window limit or an automatic expiry. Disconnecting the calendar removes the stored calendar connections, event rows, and derived calendar analyses.
- **Assessment and product data:** assessment result payloads, archetypes and risk markers, derived calendar scores, interventions, check-ins, and limited operational records.
- **Coaching conversations:** user messages and generated replies are stored in the application's PostgreSQL database and associated with the signed-in account.

The current API does not provide a self-service account-deletion endpoint. Calendar data can be disconnected in the app. To request deletion of account data, use the contact details on the [Privacy Policy](https://headroomapp.co/privacy); that policy states a 30-day response/removal window subject to its exceptions.

### When the AI coach is used

For each coach request, the server sends the current message and up to 12 prior conversation messages, the saved assessment profile, and (when a calendar is connected) selected derived context to the configured OpenAI-compatible endpoint through Replit AI Integrations. Calendar context is limited to up to 40 upcoming event titles, times and attendee counts, 15 daily-load records, and 20 interventions. Calendar OAuth tokens, full imported `.ics` text, event descriptions, and event locations are not included in that coach context.

The current coach request **does not set an explicit `store: false` option**. This repository therefore does not claim zero-retention processing. The endpoint is configured through Replit's AI integration settings; confirm the applicable Replit and model-provider data-retention and model-improvement terms before using it with sensitive production information. Assessment and calendar scores themselves come from deterministic application logic; AI generates coaching text and does not change those scores.

### Access and protection boundaries

- User-data requests go through the server API. It derives the account identity from the authenticated session and scopes database operations to that account.
- Google Calendar access is read-only. OAuth tokens stay in server-side storage and are not part of the browser-facing calendar response.
- The session identifier is set in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- The current repository implements account checks in the API; it does **not** define PostgreSQL row-level security policies or application-level field encryption. Do not assume those controls from the source code.
- Hosting, database, email, Google, and AI provider processing is also governed by the providers' own terms and configured safeguards.

For privacy requests or questions, use the contact address published in the [Privacy Policy](https://headroomapp.co/privacy). Before production use, review the policy alongside the current implementation and the contracts/settings for each provider.

## Technical architecture

Headroom is a pnpm/TypeScript monorepo. A React/Vite web application calls a modular Express API under `/api`. The API handles authentication and authorization, applies deterministic product logic, and accesses PostgreSQL through Drizzle ORM. Shared Zod/OpenAPI packages keep the API and browser client contracts aligned.

```text
Browser
  → React / Vite / TanStack Router
  → typed API client and shared contracts
  → Express API (/api)
  → assessment, calendar, coaching, and auth modules
  → Drizzle ORM
  → PostgreSQL

Server-side provider paths: Google OAuth / Calendar, Resend email,
and the configured Replit AI Integrations endpoint
```

The frontend and API are separate Replit deployment artifacts. `artifacts/mockup-sandbox` is a component-preview workspace rather than a production Headroom service.

## Repository layout

| Path | Purpose |
| --- | --- |
| `artifacts/headroom/` | React/Vite application, routes, pages, and browser API adapter |
| `artifacts/api-server/` | Express API, authentication, calendar processing, and API routes |
| `lib/db/` | Drizzle database schema and connection package |
| `lib/api-spec/` | OpenAPI specification and API code generation |
| `lib/api-zod/` | Shared validation and API schemas |
| `lib/api-client-react/` | Generated and customized browser API client |
| `artifacts/mockup-sandbox/` | Isolated component preview artifact |

## Development

Requirements: Node.js 24, pnpm, and a configured PostgreSQL database.

```sh
pnpm install

# Run in separate terminals, or use the configured Replit workflows.
pnpm --filter @workspace/api-server run dev
pnpm --filter @workspace/headroom run dev
```

Provider credentials and database settings belong in Replit Secrets or the local development environment, never in committed files. Google authentication, Google Calendar, email delivery, AI coaching, and payment paths require the corresponding server-side configuration; some provider paths return an explicit configuration error when they are not set up.

## Checks

```sh
pnpm run typecheck
pnpm --filter @workspace/api-server run test:api
pnpm --filter @workspace/headroom run test
```

## License

The repository is licensed under the [MIT License](LICENSE).
