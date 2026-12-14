import type { ReactElement, ReactNode } from "react";

const REPOSITORY = "https://github.com/IndrajeetPatil/sprachpartner";

/**
 * A link that opens outside the app.
 * @param props - Target and label.
 * @returns The link.
 */
function ExternalLink(
  props: Readonly<{ href: string; children: ReactNode }>,
): ReactElement {
  return (
    <a
      className="link"
      href={props.href}
      target="_blank"
      rel="noreferrer"
    >
      {props.children}
    </a>
  );
}

const SECTIONS: readonly { heading: string; body: ReactNode }[] = [
  {
    heading: "Kostenlos · Free",
    body: (
      <>
        No price, no adverts, no account, and no sign-up. The app is open-source
        software under the MIT licence, so anyone can read{" "}
        <ExternalLink href={REPOSITORY}>its code</ExternalLink>.
      </>
    ),
  },
  {
    heading:
      "Ihre Gespräche bleiben bei Ihnen · Your conversations stay with you",
    body: (
      <>
        Speech recognition, the tutor, and the voice all run in this browser.
        Your recordings, transcripts, corrections, vocabulary, and settings are
        saved on this device and never uploaded; there is no server that could
        receive them. Clearing your browser data deletes them.
      </>
    ),
  },
  {
    heading: "Modelle herunterladen · Downloading the models",
    body: (
      <>
        The models download once, from Hugging Face, and only after you confirm.
        Hugging Face sees that request, as with any download, but never what you
        say. The files then stay in this browser&apos;s cache; delete them under
        Practice settings on the home screen.
      </>
    ),
  },
  {
    heading: "Besuche zählen · Counting visits",
    body: (
      <>
        Like the rest of{" "}
        <ExternalLink href="https://www.indrapatil.com/">
          indrapatil.com
        </ExternalLink>
        , the app counts visits with Google Analytics: Google learns that the
        page was opened, with details such as your browser and rough location,
        but never your conversations or corrections. The{" "}
        <ExternalLink href="https://www.indrapatil.com/privacy/">
          privacy notice
        </ExternalLink>{" "}
        has the details. The app works the same if your browser blocks it. While
        a conversation is open, the app also checks this site for updates once a
        minute and when the tab becomes visible. These requests contain no
        conversation text.
      </>
    ),
  },
  {
    heading: "Kontakt · Get in touch",
    body: (
      <>
        Spotted a mistake, a privacy concern, or something that does not work?
        Open an issue on{" "}
        <ExternalLink href={`${REPOSITORY}/issues`}>GitHub</ExternalLink>. If
        you liked this application, explore{" "}
        <ExternalLink href="https://www.indrapatil.com/experience/open-source/#applications">
          other applications I&apos;ve built
        </ExternalLink>
        .
      </>
    ),
  },
];

/**
 * What the app does with your data, in plain words.
 * @returns The privacy screen.
 */
function PrivacyScreen(): ReactElement {
  return (
    <div className="py-10">
      <h1 className="text-title">
        Datenschutz <span className="text-muted">· Privacy</span>
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-muted">
        Sprachpartner is free and private: what you say stays on your device.
      </p>
      <div className="mt-6 divide-y divide-line border-t border-line">
        {SECTIONS.map((section) => (
          <section
            key={section.heading}
            className="max-w-prose py-6"
          >
            <h2 className="text-heading">{section.heading}</h2>
            <p className="mt-2">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

export { PrivacyScreen };
