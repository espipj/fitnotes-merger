import { Link } from 'react-router';

function LegalIntro({ children }: { children: string }) {
  return <p className="lede">{children}</p>;
}

export function PrivacyPage() {
  return (
    <article className="panel legal-page">
      <p className="eyebrow">Legal</p>
      <h1>Privacy notice</h1>
      <LegalIntro>
        FitNotes Merger does not collect, store or transmit your health data. Everything happens in
        this browser tab.
      </LegalIntro>
      <ul>
        <li>
          Your <code>.fitnotes</code> backups are opened and merged locally. They are never uploaded
          to a server.
        </li>
        <li>There are no accounts, cookies, analytics or third-party trackers.</li>
        <li>
          Closing or reloading the page discards everything. The only file written is the merged
          backup you choose to download.
        </li>
        <li>
          Share links pack one workout into the URL fragment. Browsers do not send the fragment to
          the web server, but anyone you give the link to can read that workout.
        </li>
        <li>
          The site itself is served by GitHub Pages, which may keep standard request logs such as
          IP addresses. Those logs never contain your workout data.
        </li>
      </ul>
      <p>
        Questions about privacy? Open an issue on{' '}
        <a href="https://github.com/espipj/fitnotes-merger/issues" target="_blank" rel="noreferrer">
          GitHub
        </a>
        . See also our <Link to="/terms">terms of use</Link>.
      </p>
    </article>
  );
}

export function TermsPage() {
  return (
    <article className="panel legal-page">
      <p className="eyebrow">Legal</p>
      <h1>Terms of use</h1>
      <LegalIntro>
        FitNotes Merger is an independent, open-source tool for working with FitNotes backups. By
        using the site you accept these terms.
      </LegalIntro>
      <ul>
        <li>
          The tool is provided as-is, without warranties of any kind. Merging backups and restoring
          them is your responsibility, so always keep your original backups until you have
          verified the merged file.
        </li>
        <li>
          FitNotes Merger is not affiliated with, endorsed by or connected to the FitNotes app or
          its developer. It is not a medical or fitness advice service.
        </li>
        <li>
          The source code is available under the MIT License; the licence in the repository governs
          copying, modification and distribution.
        </li>
        <li>
          Links to GitHub and other external sites are provided for convenience and are subject to
          their own terms and privacy policies.
        </li>
      </ul>
      <p>
        Questions about these terms? Open an issue on{' '}
        <a href="https://github.com/espipj/fitnotes-merger/issues" target="_blank" rel="noreferrer">
          GitHub
        </a>
        . See also our <Link to="/privacy">privacy notice</Link>.
      </p>
    </article>
  );
}
