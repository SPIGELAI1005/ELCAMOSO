import { createSeoHeadFromPath } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, LegalSection } from "@/components/LegalPage";
import { LEGAL_LINKS, LEGAL_OPERATOR } from "@/lib/legal/operator";

export const Route = createFileRoute("/legal/")({
  component: LegalIndex,
  head: () => createSeoHeadFromPath("/legal"),
});

function LegalIndex() {
  return (
    <LegalPage
      title="Legal"
      subtitle="Information required for users in Germany, the EU/EEA/UK, and the United States."
    >
      <LegalSection title="Documents">
        <ul className="space-y-3">
          {LEGAL_LINKS.map((link) => (
            <li key={link.to}>
              <Link to={link.to} className="text-foreground underline-offset-2 hover:underline">
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <Link to="/story" className="text-foreground underline-offset-2 hover:underline">
              Story
            </Link>
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Report illegal or infringing content (DSA)">
        <p>
          Under the EU Digital Services Act you can report user content such as shares, Garage
          snippets, or Smiles cards that you believe is illegal or infringes your rights. Use the{" "}
          <Link to="/legal/report" className="text-foreground underline-offset-2 hover:underline">
            report form
          </Link>{" "}
          or email{" "}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${LEGAL_OPERATOR.email}`}
          >
            {LEGAL_OPERATOR.email}
          </a>
          . Postal contact is listed in the{" "}
          <Link
            to="/legal/impressum"
            className="text-foreground underline-offset-2 hover:underline"
          >
            Impressum
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
