import { Link } from "@/lib/router-compat";


const Privacy = () => {
  return (
    <div className="flex min-h-screen flex-col bg-background">

      <main className="flex-1 px-6 py-12">
        <article className="mx-auto w-full max-w-3xl space-y-6 text-foreground">
          <header className="space-y-2">
            <Link to="/" className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2">
              ← Back to Home
            </Link>
            <h1 className="text-3xl md:text-4xl font-bold">Privacy Policy</h1>
            <p className="text-sm text-muted-foreground">Last updated: December 23, 2026</p>
          </header>

          <section className="space-y-3 text-sm leading-relaxed">
          <p>
              This Privacy Policy explains how Headroom ("we", "us", or "our") collects, uses, and protects your
              personal information when you use the Headroom cognitive load assessment platform (the "Service"),
              available at headroomapp.co. We are committed to processing your data in compliance with the EU General
              Data Protection Regulation (GDPR), the UK GDPR, and the California Consumer Privacy Act as amended by
              the CPRA (collectively, "CCPA").
            </p>
            <p>
              This page describes the data practices implemented by Headroom and the controls available to you.
              Third-party providers may process information when you use features that depend on them; their current
              terms, settings, and safeguards also affect how that information is handled.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">1. Data Controller</h2>
            <p className="text-sm leading-relaxed">
              Headroom, based in the United States, is the data controller responsible for your personal data. For any
              privacy-related inquiries, contact us at{" "}
              <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                sid@headroomapp.co
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">2. Definitions & Scope</h2>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Personal Data / Personal Information</strong> — any information that identifies, relates
                to, describes, or can reasonably be associated with you, such as your name, email address, and
                assessment responses.
              </li>
              <li>
                <strong>Processing</strong> — any operation performed on Personal Data, including collection, use,
                storage, disclosure, or deletion.
              </li>
              <li>
                <strong>Service</strong> — the Headroom website, quiz, dashboard, and any related features,
                content, or applications offered by Headroom.
              </li>
              <li>
                <strong>You / User</strong> — any individual who accesses or uses the Service.
              </li>
            </ul>
            <p className="text-sm leading-relaxed">
              This Privacy Policy applies to all users of the Service, regardless of location or subscription type,
              and to any Personal Data collected through the Service or in connection with providing it.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">3. Information We Collect</h2>
            <p className="text-sm leading-relaxed">
              We deliberately limit the personal data we collect to what is necessary to deliver the Service:
            </p>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Name</strong> — provided by you at the results screen, or imported from your Google
                profile if you sign in with Google.
              </li>
              <li>
                <strong>Email address</strong> — provided by you, or supplied by Google when you sign in with
                Google.
              </li>
              <li>
                <strong>Assessment responses & results</strong> — the answers you give to the Headroom quiz and
                the archetype/score generated from them.
              </li>
              <li>
                <strong>Calendar data</strong> — Google Calendar event fields or imported iCalendar text and parsed
                events, plus derived cognitive-load analyses. Section 7 explains calendar access and retention.
              </li>
              <li>
                <strong>Coaching conversations</strong> — messages you send and generated replies stored with your
                account. Section 7.3 explains what is sent to the configured AI provider.
              </li>
              <li>
                <strong>Authentication & technical data</strong> — sign-in events, session tokens, IP address,
                browser/device type, and timestamps, used for security and abuse prevention.
              </li>
              <li>
                <strong>Payment data</strong> — if you upgrade, payment is processed by Stripe. We do not store
                your card details; we only retain a transaction reference and subscription status.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">4. How We Use Your Information</h2>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>To create your account and deliver your personalized assessment results.</li>
              <li>To email you your results, receipts, and important service notifications.</li>
              <li>To provide access to your dashboard and any features you have purchased.</li>
              <li>To secure the Service, prevent fraud and abuse, and comply with legal obligations.</li>
              <li>To improve the Service in aggregate, anonymized form.</li>
            </ul>
            <p className="text-sm leading-relaxed">
              We do not sell or "share" (as defined under the CCPA) your personal information, and we do not use
              your data for cross-context behavioral advertising.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">5. Legal Bases for Processing (GDPR)</h2>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Contract</strong> — to provide the Service you have requested (Art. 6(1)(b) GDPR).
              </li>
              <li>
                <strong>Consent</strong> — where you have given consent, e.g., to receive marketing emails (Art.
                6(1)(a)). You may withdraw consent at any time.
              </li>
              <li>
                <strong>Legitimate interests</strong> — to secure and improve our Service, provided your
                interests do not override ours (Art. 6(1)(f)).
              </li>
              <li>
                <strong>Legal obligation</strong> — to comply with applicable laws (Art. 6(1)(c)).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">6. Data Sharing, Processors & DPAs</h2>
            <p className="text-sm leading-relaxed">
              We do not sell your data. The providers involved depend on the features you use:
            </p>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li><strong>Replit</strong> — application hosting, database infrastructure, and the AI integration route.</li>
              <li><strong>Google</strong> — account sign-in, and read-only Calendar access if you connect a calendar.</li>
              <li>
                <strong>Configured AI/model provider through Replit AI Integrations</strong> — coaching requests only;
                the information sent is described in section 7.3.
              </li>
              <li><strong>Stripe</strong> — payment processing for paid features.</li>
              <li><strong>Resend</strong> — transactional email delivery.</li>
            </ul>
            <p className="text-sm leading-relaxed">
              We may update our subprocessor list from time to time. If you are an enterprise customer and have
              executed a Data Processing Agreement (DPA) with us, we will notify you of any material changes to
              subprocessors in accordance with that agreement.
            </p>
            <p className="text-sm leading-relaxed">
              Enterprise customers may request a signed Data Processing Agreement by emailing{" "}
              <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                sid@headroomapp.co
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">7. Google User Data & Limited Use Disclosure</h2>
            <p className="text-sm leading-relaxed">
              This section describes, specifically and exhaustively, how Headroom accesses, uses, stores, shares, and
              deletes Google user data obtained through Google APIs. It applies whenever you choose to sign in with
              Google or to connect your Google Calendar to Headroom. Connecting a Google account is always optional:
              Headroom is fully usable without it, and calendars can instead be added by uploading or linking an
              .ics file.
            </p>

            <h3 className="text-base font-semibold pt-2">7.1 Data we access (Data Access)</h3>
            <p className="text-sm leading-relaxed">
              We request the narrowest scopes required for our user-facing features, and we access nothing beyond them:
            </p>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>openid, .../auth/userinfo.email, .../auth/userinfo.profile</strong> — used solely to
                authenticate you and create your Headroom account. Raw data accessed: your Google account email
                address, name, and profile picture URL.
              </li>
              <li>
                <strong>.../auth/calendar.readonly</strong> — read-only access to your Google Calendar events, used
                solely to compute your cognitive load and burnout-risk analysis. Raw data accessed: event title,
                event description, start and end times, time zone, recurrence flag, location, and attendee count
                for events in a rolling window of the past 60 days through the next 30 days. We never request write,
                update, or delete access, and we never modify or create events in your calendar.
              </li>
            </ul>
            <p className="text-sm leading-relaxed">
              We do not access Gmail, Drive, Contacts, Photos, Chat, Meet, Health, YouTube, or Data Portability APIs,
              and we do not read attachments or files linked from events beyond the fields listed above.
            </p>


            <h3 className="text-base font-semibold pt-2">7.2 How we use it (Data Use)</h3>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Raw Google user data</strong> is used only to provide the user-facing features you
                requested: signing you in, displaying your own schedule back to you in the Headroom dashboard,
                and generating your per-day and per-block cognitive load scores, burnout-risk markers, and
                scheduling recommendations, and to power your personal AI productivity coach's answers about
                your own schedule.
              </li>
              <li>
                Calendar-derived load scores and recommendations are calculated for your account. These scores
                are work-pattern indicators, not medical diagnoses.
              </li>
              <li>
                We never use raw or aggregated/anonymized Google user data for advertising, ad targeting,
                retargeting, credit or lending decisions, resale, market research, or any purpose other than
                providing and improving these user-facing features.
              </li>
            </ul>

            <h3 className="text-base font-semibold pt-2">7.3 Who we share it with (Data Transfer)</h3>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Replit</strong> provides application hosting, database infrastructure, and the configured
                AI integration endpoint.
              </li>
              <li>
                <strong>AI coaching provider:</strong> when you send a coaching message, the server sends that
                message, up to 12 prior conversation messages, your saved assessment profile, and selected context
                from the next 14 days to the OpenAI-compatible endpoint configured through Replit AI Integrations.
                That calendar context can include event titles, start and end times, attendee counts, daily-load
                records, and interventions (up to 40 upcoming events, 15 daily-load records, and 20 interventions).
                Calendar OAuth tokens, full imported calendar text, event descriptions, and event locations are not
                included in the coach prompt.
              </li>
            </ul>
            <p className="text-sm leading-relaxed">
              The current coach request does not set an explicit <code>store: false</code> option. We therefore do
              not promise zero-retention processing. Provider retention and model-improvement terms depend on the
              configured Replit integration and model provider. Review those terms before sending sensitive
              production information to the coach.
            </p>

            <h3 className="text-base font-semibold pt-2">7.4 AI/ML restrictions</h3>
            <p className="text-sm leading-relaxed">
              Assessment and calendar scores are produced by deterministic application rules. The AI coach generates
              personalized text and does not calculate or change those scores. Headroom does not make a zero-retention
              or no-model-improvement claim for requests processed by the configured AI provider; consult that
              provider's current terms.
            </p>
            <p className="text-sm leading-relaxed">
              OAuth credentials are not included in coach prompts. Event descriptions and locations are stored for
              the calendar feature but are not included in the current coach context described above.
            </p>


            <h3 className="text-base font-semibold pt-2">7.5 Limited Use compliance statement</h3>
            <p className="text-sm leading-relaxed italic">
              "Headroom's use and transfer of information received from Google APIs to any other app will adhere to
              the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2 not-italic"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements."
            </p>

            <h3 className="text-base font-semibold pt-2">7.6 How we protect it (Data Protection)</h3>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                The application uses server-side sessions and secure, HttpOnly, SameSite=Lax cookies. Infrastructure
                transport and storage protections depend on the hosting and database providers.
              </li>
              <li>
                Google Calendar access and refresh tokens are stored server-side and are not returned in the
                browser-facing calendar response.
              </li>
              <li>
                The API derives account identity from the authenticated session and scopes its data operations to
                that account. This repository does not define PostgreSQL row-level security policies or
                application-level encryption for individual database fields.
              </li>
            </ul>

            <h3 className="text-base font-semibold pt-2">7.7 Retention & deletion of Google user data</h3>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                Google Calendar sync requests a rolling window (the past 60 days through the next 30 days) and
                replaces the stored Google event rows after a successful sync. Imported iCalendar files follow a
                different path: the submitted calendar text and parsed event rows are stored, and the import code
                does not apply the same rolling-window limit or an automatic expiry.
              </li>

              <li>
                Disconnecting your calendar in the Headroom dashboard deletes the stored calendar connections and
                tokens, event rows, and derived calendar analyses for your account.
              </li>
              <li>
                You may also revoke Headroom's access at any time at{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  myaccount.google.com/permissions
                </a>
                .
              </li>
              <li>
                To request account deletion, email{" "}
                <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                  sid@headroomapp.co
                </a>
                . The application does not currently expose a self-service account-deletion endpoint. Account
                deletion requests are handled through this contact address and are subject to the retention period
                and exceptions stated in this policy.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">8. International Data Transfers</h2>
            <p className="text-sm leading-relaxed">
              Headroom is based in the United States. Personal Data collected through the Service may be transferred
              to, stored, or processed in the United States or other jurisdictions where our subprocessors operate.
            </p>
            <p className="text-sm leading-relaxed">
              Personal Data may be processed in the United States or other jurisdictions where Headroom and its
              service providers operate. This repository does not identify every provider's storage region or verify
              provider-specific encryption and cross-border transfer mechanisms. Contact us for current provider
              terms and information about applicable transfer safeguards.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">9. Data Retention</h2>
            <p className="text-sm leading-relaxed">
              We retain your account data for as long as your account is active. If you request deletion, we
              will erase your personal data within 30 days, except where retention is required for legal,
              accounting, or fraud-prevention purposes.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">10. Your Rights</h2>
            <p className="text-sm leading-relaxed">
              Depending on your location, you have the right to:
            </p>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>Access the personal data we hold about you.</li>
              <li>Correct inaccurate or incomplete data.</li>
              <li>Request deletion ("right to be forgotten" / CCPA right to delete).</li>
              <li>Restrict or object to processing.</li>
              <li>Data portability — receive your data in a machine-readable format.</li>
              <li>Withdraw consent at any time.</li>
              <li>Opt out of the sale or sharing of personal information (we do neither by default).</li>
              <li>Non-discrimination for exercising your privacy rights (CCPA).</li>
              <li>Lodge a complaint with your local data protection authority.</li>
            </ul>

            <h3 className="text-lg font-semibold pt-2">US State Privacy Rights</h3>
            <p className="text-sm leading-relaxed">
              Residents of California, Virginia, Colorado, Connecticut, and other U.S. states with comprehensive
              privacy laws have the following rights with respect to their Personal Information:
            </p>
            <ul className="list-disc pl-6 text-sm space-y-1">
              <li>
                <strong>Right to know / access</strong> — request the categories and specific pieces of Personal
                Information we have collected about you.
              </li>
              <li>
                <strong>Right to delete</strong> — request deletion of your Personal Information, subject to legal
                exceptions.
              </li>
              <li>
                <strong>Right to correct</strong> — request correction of inaccurate Personal Information.
              </li>
              <li>
                <strong>Right to opt out of sale or sharing</strong> — we do not sell or share Personal Information
                for cross-context behavioral advertising.
              </li>
              <li>
                Assessment responses, burnout-risk indicators, calendar details, and coaching messages can reveal
                sensitive information about work and wellbeing. Contact us to ask how a request to limit or delete
                this information applies to you.
              </li>
              <li>
                <strong>Right to non-discrimination</strong> — we will not discriminate against you for exercising
                your privacy rights.
              </li>
              <li>
                <strong>Right to appeal</strong> — if we decline your request, you may appeal by emailing{" "}
                <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                  sid@headroomapp.co
                </a>
                .
              </li>
            </ul>
            <p className="text-sm leading-relaxed">
              To exercise any right, email{" "}
              <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                sid@headroomapp.co
              </a>
              . We will respond within 30 days (GDPR) or 45 days (CCPA). Authorized agents must provide proof of
              authorization and verification of your identity.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">11. Security & Incident Response</h2>
            <p className="text-sm leading-relaxed">
              The application uses authenticated server-side sessions and account checks in the API. This code
              repository does not establish database row-level security or application-level field encryption.
              Hosting, database, and provider safeguards also depend on their current configurations and terms. No
              system is 100% secure.
            </p>
            <p className="text-sm leading-relaxed">
              If we become aware of a breach of Personal Data that poses a risk to your rights and freedoms, we will
              notify affected users and the relevant supervisory or regulatory authorities without undue delay and,
              where feasible, within 24 hours of becoming aware of the incident.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">12. Cookies & Tracking Technologies</h2>
            <p className="text-sm leading-relaxed">
              We use a minimal set of strictly necessary cookies and local storage to keep you signed in and to
              remember your assessment progress. We do not use third-party advertising or tracking cookies. We do not
              currently respond to "Do Not Track" signals because we do not engage in cross-site tracking.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">13. Children's Privacy</h2>
            <p className="text-sm leading-relaxed">
              The Service is not directed to children under 16, and we do not knowingly collect Personal Data from
              children under 16. If you believe we have collected data from a child under 16, please contact us at{" "}
              <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                sid@headroomapp.co
              </a>{" "}
              and we will promptly delete the information.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">14. Changes to This Policy</h2>
            <p className="text-sm leading-relaxed">
              We may update this Privacy Policy from time to time. Material changes will be communicated via
              email or a notice on the Service.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">15. Contact</h2>
            <p className="text-sm leading-relaxed">
              Headroom · USA · {" "}
              <a href="mailto:sid@headroomapp.co" className="text-primary underline underline-offset-2">
                sid@headroomapp.co
              </a>
            </p>
          </section>
        </article>
      </main>
    </div>
  );
};

export default Privacy;
