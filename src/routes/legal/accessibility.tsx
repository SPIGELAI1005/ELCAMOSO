import { createSeoHeadFromPath } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalNote, LegalPage, LegalSection } from "@/components/LegalPage";
import { LEGAL_OPERATOR } from "@/lib/legal/operator";

export const Route = createFileRoute("/legal/accessibility")({
  component: Accessibility,
  head: () => createSeoHeadFromPath("/legal/accessibility"),
});

function Accessibility() {
  return (
    <LegalPage
      title="Accessibility statement"
      subtitle="Barrierefreiheitserklärung under the German Accessibility Strengthening Act (BFSG)."
    >
      <LegalNote>
        This statement describes the current state of www.elcamoso.com as of 1 December 2026
        (Europe/Berlin). It is not legal advice.
      </LegalNote>

      <LegalSection title="Service">
        <p>
          This statement applies to the ELCAMOSO website and progressive web app at{" "}
          <a className="underline underline-offset-2" href="https://www.elcamoso.com">
            www.elcamoso.com
          </a>
          , operated by {LEGAL_OPERATOR.ownerName} ({LEGAL_OPERATOR.email}).
        </p>
      </LegalSection>

      <LegalSection title="Compliance status">
        <p>
          This digital service is partially compliant with the accessibility requirements of the
          Barrierefreiheitsstärkungsgesetz (BFSG) and, as a reference, WCAG 2.2 Level AA. We aim to
          make the service perceivable, operable, understandable and robust, within the limits of a
          real-time audio web app.
        </p>
      </LegalSection>

      <LegalSection title="Evaluation method and date">
        <p>
          We last evaluated the public pages with axe-core 4.10 (automated checks) on 1 December
          2026, on the home, pricing, Drive and sign-in views, and reviewed the code for keyboard
          labels, alternative text and contrast. This is an internal evaluation, not a formal
          third-party audit.
        </p>
      </LegalSection>

      <LegalSection title="Measures we take">
        <ul className="list-disc space-y-2 pl-5">
          <li>Semantic headings and labelled controls on primary flows</li>
          <li>Keyboard-reachable navigation and form controls where the UI allows</li>
          <li>Respect for reduced-motion preferences for non-essential animation</li>
          <li>Touch targets sized for mobile where feasible (about 44 px on key controls)</li>
          <li>Text alternatives for primary brand controls and hero images where they are informative</li>
        </ul>
      </LegalSection>

      <LegalSection title="Known limitations">
        <p>
          Real-time Drive and Demo audio graphs are inherently auditory. Some Studio / Debug
          diagnostics may be denser. Canvas or wave visuals may not fully convey the same
          information as sound. Some text over photographs can be harder to read; we continue to
          improve contrast, focus order and screen-reader labelling. A formal conformance audit
          covering every view has not yet been completed.
        </p>
      </LegalSection>

      <LegalSection title="Feedback and contact">
        <p>
          If you encounter a barrier, contact{" "}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${LEGAL_OPERATOR.email}`}
          >
            {LEGAL_OPERATOR.email}
          </a>{" "}
          with the page URL, browser, and a short description. We will try to respond and improve.
        </p>
        <p>
          Related:{" "}
          <Link to="/legal/privacy" className="text-foreground underline-offset-2 hover:underline">
            Privacy
          </Link>
          ,{" "}
          <Link to="/settings" className="text-foreground underline-offset-2 hover:underline">
            Settings
          </Link>{" "}
          (reduced motion / language).
        </p>
      </LegalSection>

      <LegalSection title="Enforcement body">
        <p>
          If you are not satisfied with our response, you may contact the market surveillance
          authority:
        </p>
        <p>
          Marktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und
          Dienstleistungen — Anstalt öffentlichen Rechts (MLBF AöR)
          <br />
          Carl-Miller-Straße 6, 39112 Magdeburg, Germany
          <br />
          Telephone: +49 391 289 230 23
          <br />
          Email:{" "}
          <a
            className="underline underline-offset-2"
            href="mailto:kontakt@mlbf-barrierefrei.de"
          >
            kontakt@mlbf-barrierefrei.de
          </a>
          <br />
          Website:{" "}
          <a
            className="underline underline-offset-2"
            href="https://www.mlbf-barrierefrei.de/"
            rel="noopener noreferrer"
            target="_blank"
          >
            www.mlbf-barrierefrei.de
          </a>
        </p>
      </LegalSection>
    </LegalPage>
  );
}
