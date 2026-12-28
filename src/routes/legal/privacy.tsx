import { createFileRoute, Link } from "@tanstack/react-router";
import { createSeoHeadFromPath } from "@/lib/seo";
import { LegalNote, LegalPage, LegalSection } from "@/components/LegalPage";
import { LEGAL_OPERATOR } from "@/lib/legal/operator";

export const Route = createFileRoute("/legal/privacy")({
  component: Privacy,
  head: () => createSeoHeadFromPath("/legal/privacy"),
});

function Privacy() {
  const o = LEGAL_OPERATOR;

  return (
    <LegalPage
      title="Privacy Policy"
      subtitle="Datenschutzerklärung / privacy notice for users in the EU/EEA/UK, Germany, and the United States."
    >
      <LegalNote>
        This notice describes the current product design. Have counsel review it for your hosting
        setup if processing expands beyond on-device defaults.
      </LegalNote>

      <LegalSection title="1. Controller">
        <p>
          The controller responsible for processing under the EU General Data Protection Regulation
          (GDPR) is:
        </p>
        <p>
          {o.ownerName}
          <br />
          {o.serviceName}
          <br />
          {o.street}
          <br />
          {o.postalCode} {o.city}, {o.country}
          <br />
          Email:{" "}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${o.email}`}
          >
            {o.email}
          </a>
        </p>
      </LegalSection>

      <LegalSection title="2. What ELCAMOSO is">
        <p>
          ELCAMOSO is a web application that synthesizes motion-responsive sound for electric
          vehicles. Core motion and audio processing is designed to run on your device in the
          browser (Web Audio API, device sensors when you grant permission).
        </p>
      </LegalSection>

      <LegalSection title="3. Categories of data">
        <p>
          <strong className="font-normal text-foreground">On-device only (default).</strong>{" "}
          Settings, Sound Profiles, Garage items, snippets, drive traces and calibration data are
          stored in your browser storage (for example localStorage / IndexedDB). Motion sensor
          streams used for live sound are processed on-device and are not uploaded unless you
          explicitly enable a cloud feature that requires them.
        </p>
        <p>
          <strong className="font-normal text-foreground">Pair phone (optional).</strong> If you
          pair a phone with the car screen, the phone sends its live location (including altitude,
          speed and heading) and motion readings to the car through a temporary real-time channel
          hosted by our infrastructure provider (Supabase). These readings are relayed only while
          both pages are open and are not stored by us. The pairing code expires after inactivity.
        </p>
        <p>
          <strong className="font-normal text-foreground">ELCAMOSO Cloud Garage backup.</strong>{" "}
          Cloud Garage backup is currently unavailable. You can export your Garage directly to a
          local file; this does not upload it. The file may contain your own recorded snippets. Keep
          it private.
        </p>
        <p>
          <strong className="font-normal text-foreground">Free guest minutes.</strong> If you drive
          without logging in during a free guest period, we use an anonymised hash of your IP
          address only to count your free guest minutes. It is deleted daily.
          <br />
          <span lang="de">
            Kostenlose Gast-Minuten: Ein anonymisierter Hash deiner IP-Adresse wird nur verwendet,
            um deine kostenlosen Gast-Minuten zu zählen, und täglich gelöscht.
          </span>
          <br />
          <span lang="ro">
            Minute gratuite pentru vizitatori: un hash anonimizat al adresei tale IP este folosit
            doar pentru a număra minutele gratuite și este șters zilnic.
          </span>
        </p>
        <p>
          <strong className="font-normal text-foreground">Usage insights (opt-in).</strong> If you
          enable Usage insights in Settings, we may process aggregate, product-level events (for
          example feature use or crash reports without raw GPS trails). See Settings for the current
          toggle.
        </p>
        <p>
          <strong className="font-normal text-foreground">AI helpers (optional).</strong> If you use
          the explicit Refine with AI action for Find a sound or Studio, your sound description and
          candidate catalog details are processed by our server and OpenAI. For Drive or Replay,
          Refine with AI sends only rounded duration, average speed, throttle and regenerative
          braking percentages. No GPS, route, timestamps or raw samples are sent. Ordinary searches,
          recipes and drive summaries run locally. AI requests are subject to shared quotas (bounded
          counters, not prompt logs). Do not include personal data or location in prompts.
        </p>
        <p>
          <strong className="font-normal text-foreground">Account and Founder picks.</strong> If you
          create an account, we store your email, session, Founder status, whether we have shown you
          the Black Friday and Cyber Monday congratulations (so each appears only once per account),
          and — if you buy the Founders Pack — the four forever-sound identifiers you confirm (sound
          id and time of pick). We use this to unlock those sounds on your account.
        </p>
        <p>
          <strong className="font-normal text-foreground">Drive+ billing (optional).</strong> If you
          purchase Drive+ or Drive the Music, payment is processed by our payment provider
          (currently Stripe). We receive subscription status, customer reference ids, billing email,
          and the checkout confirmation that you requested immediate start of the digital service
          (stored as payment metadata) - not full card numbers. See{" "}
          <Link to="/legal/terms" className="text-foreground underline-offset-2 hover:underline">
            Terms of Use
          </Link>{" "}
          for cancellation and refunds.
        </p>
        <p>
          <strong className="font-normal text-foreground">Technical logs.</strong> Our hosting
          provider may process standard server logs (IP address, user agent, timestamps) as
          necessary to operate and secure the website.
        </p>
      </LegalSection>

      <LegalSection title="4. Purposes and legal bases (GDPR)">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Provide the service you request (Art. 6 (1)(b) GDPR) - running the app, saving your
            on-device preferences and local backup export.
          </li>
          <li>
            Legitimate interests (Art. 6 (1)(f) GDPR) - securing the service, preventing abuse,
            improving reliability via aggregate insights only when you opt in.
          </li>
          <li>
            Consent (Art. 6 (1)(a) GDPR) - optional cookies/storage beyond essential, Usage
            insights, and optional AI prompt processing where consent is required.
          </li>
          <li>
            Legal obligation (Art. 6 (1)(c) GDPR) - where we must retain or disclose information
            under applicable law.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="5. Sensors and permissions">
        <p>
          Location / motion / wake-lock / microphone (if offered) are requested by the browser only
          when a feature needs them. You can deny or revoke permissions in the browser or OS.
          Denying sensors limits Drive features; Demo and Audition remain available without them.
        </p>
      </LegalSection>

      <LegalSection title="6. Retention">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            On-device settings, garage and session data remain until you clear site data, use in-app
            reset, or uninstall the PWA.
          </li>
          <li>
            Account records and optional Cloud documents are kept while your account remains active.
            You can export or delete them in Settings → Privacy, or email us. After a confirmed
            deletion we erase account records we control; we do not cancel an active Stripe
            subscription for you.
          </li>
          <li>Guest free-minute IP hashes are deleted within 24 hours.</li>
          <li>
            Authentication rate-limit records are kept only for short protection windows (typically
            under 24 hours) and then expire.
          </li>
          <li>
            Hosting and security logs are typically kept for up to 30 days, then deleted or
            anonymised, unless a longer period is required to investigate abuse or to meet a legal
            obligation.
          </li>
          <li>
            Payment records are processed by Stripe and retained there as required for payment, tax
            and accounting (in Germany, invoices may need to be kept for up to 10 years).
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Recipients and transfers">
        <p>
          We do not sell personal information. Depending on the features you use, we may share
          limited personal data with the following processors:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="font-normal text-foreground">Vercel Inc.</strong> (United States) —
            website hosting, content delivery, and optional file storage (Vercel Blob). If you
            choose Accept on the cookie bar, we also load Vercel Analytics for privacy-oriented
            traffic measurement. Essential only does not load it.
          </li>
          <li>
            <strong className="font-normal text-foreground">Supabase</strong> — database and
            authentication infrastructure for account, billing and related records, and for sending
            the email sign-in code when you request one. Optional phone pairing also uses Supabase.
          </li>
          <li>
            <strong className="font-normal text-foreground">Stripe</strong> — payment processing
            when you start checkout or manage a subscription.
          </li>
          <li>
            <strong className="font-normal text-foreground">Google</strong> — only if you choose
            “Continue with Google” to sign in (Google sign-in / Google Identity).
          </li>
          <li>
            <strong className="font-normal text-foreground">OpenAI</strong> — only if you use the
            explicit Refine with AI action in Find a sound, Studio, Drive or Replay. A normal Drive
            session and ordinary summaries do not use OpenAI. By default, OpenAI does not use API
            inputs or outputs to train or improve its models. We have not opted in to that training.
            OpenAI may retain API data for up to 30 days for abuse monitoring, unless a longer
            period is required by law. Do not include personal data or location in prompts.
          </li>
          <li>
            <strong className="font-normal text-foreground">OpenFreeMap</strong> — only if you use
            the Rumoso map. Your device loads map styles and tiles from tiles.openfreemap.org, which
            may process your IP address in order to deliver those tiles.
          </li>
        </ul>
        <p>
          The Outfit typeface is self-hosted on this site and is not loaded from Google Fonts. This
          policy is also reachable at /datenschutz, which redirects here.
        </p>
        <p>
          If personal data is transferred outside the EU/EEA/UK, we rely on an adequacy decision or
          appropriate safeguards such as Standard Contractual Clauses, unless an exception applies.
        </p>
      </LegalSection>

      <LegalSection title="8. Your rights (EU/EEA/UK)">
        <p>
          Subject to applicable law, you may have the right to access, rectify, erase, restrict,
          port, and object to processing, and to withdraw consent at any time. You may lodge a
          complaint with your local supervisory authority (in Germany, typically your state data
          protection authority / BfDI context as applicable).
        </p>
        <p>
          You can also export or delete your account data in{" "}
          <Link to="/settings" className="text-foreground underline-offset-2 hover:underline">
            Settings → Privacy
          </Link>{" "}
          when you are signed in.
        </p>
        <p>
          Contact:{" "}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${o.email}`}
          >
            {o.email}
          </a>
        </p>
      </LegalSection>

      <LegalSection title="9. United States (including California)">
        <p>
          We do not sell or share personal information for cross-context behavioural advertising as
          those terms are commonly defined under the CCPA/CPRA. On-device processing is the default.
          If you are a California resident, you may request to know, delete, or correct personal
          information we hold about you in Cloud or logs, subject to exceptions. Contact{" "}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${o.email}`}
          >
            {o.email}
          </a>
          . We will not discriminate against you for exercising privacy rights.
        </p>
      </LegalSection>

      <LegalSection title="10. Children">
        <p>
          ELCAMOSO is not directed to children under 16 (EU) or under 13 (US COPPA). Do not use the
          service if you are below the applicable age.
        </p>
      </LegalSection>

      <LegalSection title="11. Cookies and similar technologies">
        <p>
          See our{" "}
          <Link to="/legal/cookies" className="text-foreground underline-offset-2 hover:underline">
            Cookie notice
          </Link>{" "}
          for details. Essential storage is required for the app to remember settings.
        </p>
      </LegalSection>

      <LegalSection title="12. Changes">
        <p>
          We may update this notice when the product or law changes. The “Last updated” date at the
          top of this page will change accordingly.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
