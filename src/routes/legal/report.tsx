import { createFileRoute, Link } from "@tanstack/react-router";
import { useId, useState, type FormEvent } from "react";

import { LegalNote, LegalPage, LegalSection } from "@/components/LegalPage";
import { LEGAL_OPERATOR, operatorAddressLines } from "@/lib/legal/operator";
import { createSeoHeadFromPath } from "@/lib/seo";

export const Route = createFileRoute("/legal/report")({
  component: ReportContent,
  head: () => createSeoHeadFromPath("/legal/report"),
});

function ReportContent() {
  const o = LEGAL_OPERATOR;
  const nameId = useId();
  const emailId = useId();
  const urlId = useId();
  const descId = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [contentUrl, setContentUrl] = useState("");
  const [description, setDescription] = useState("");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = "ELCAMOSO content report (DSA)";
    const body = [
      "I would like to report user content on ELCAMOSO.",
      "",
      `Name: ${name.trim() || "(not provided)"}`,
      `Email: ${email.trim() || "(not provided)"}`,
      `Content URL: ${contentUrl.trim() || "(not provided)"}`,
      "",
      "Description:",
      description.trim() || "(not provided)",
    ].join("\n");
    const href = `mailto:${o.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
  }

  return (
    <LegalPage
      title="Report content"
      subtitle="Notice-and-action contact point under the EU Digital Services Act (DSA) for shares, Garage snippets, and Smiles cards."
    >
      <LegalNote>
        This form opens an email to our contact point. It does not send the report from this
        website automatically. This page is information, not legal advice.
      </LegalNote>

      <LegalSection title="Contact point">
        <p>
          {o.ownerName}
          <br />
          {operatorAddressLines().map((line) => (
            <span key={line}>
              {line}
              <br />
            </span>
          ))}
          <a
            className="text-foreground underline-offset-2 hover:underline"
            href={`mailto:${o.email}`}
          >
            {o.email}
          </a>
        </p>
        <p>
          You can also write to us about illegal or infringing user content, including shared
          Drive links, Garage snippets, and Smiles cards. Related terms are in the{" "}
          <Link to="/legal/terms" className="text-foreground underline-offset-2 hover:underline">
            Terms of Use
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Send a report">
        <form onSubmit={onSubmit} className="space-y-4">
          <label htmlFor={nameId} className="block space-y-2">
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
              Your name
            </span>
            <input
              id={nameId}
              name="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-12 min-h-12 w-full rounded-full border border-border bg-transparent px-5 text-sm outline-none transition-colors focus:border-foreground/30"
            />
          </label>
          <label htmlFor={emailId} className="block space-y-2">
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
              Your email
            </span>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-12 min-h-12 w-full rounded-full border border-border bg-transparent px-5 text-sm outline-none transition-colors focus:border-foreground/30"
            />
          </label>
          <label htmlFor={urlId} className="block space-y-2">
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
              Link or description of the content
            </span>
            <input
              id={urlId}
              name="content-url"
              type="url"
              placeholder="https://www.elcamoso.com/..."
              value={contentUrl}
              onChange={(event) => setContentUrl(event.target.value)}
              className="h-12 min-h-12 w-full rounded-full border border-border bg-transparent px-5 text-sm outline-none transition-colors focus:border-foreground/30"
            />
          </label>
          <label htmlFor={descId} className="block space-y-2">
            <span className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
              Why you are reporting it
            </span>
            <textarea
              id={descId}
              name="description"
              required
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-2xl border border-border bg-transparent px-5 py-3 text-sm outline-none transition-colors focus:border-foreground/30"
            />
          </label>
          <button
            type="submit"
            className="inline-flex h-12 min-h-12 items-center justify-center rounded-full bg-primary px-6 text-[11px] tracking-[0.22em] text-primary-foreground uppercase"
          >
            Open email report
          </button>
        </form>
      </LegalSection>
    </LegalPage>
  );
}
