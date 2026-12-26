import { useRef } from 'react';
import { X } from 'lucide-react';

/**
 * Opens the privacy notice in a modal dialog.
 *
 * A native <dialog> gives us the backdrop, focus trap and Escape handling
 * without extra JavaScript or a dependency.
 */
export function PrivacyNotice() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        className="footer-link"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        Privacy
      </button>
      <dialog
        ref={dialogRef}
        closedby="any"
        className="privacy-dialog"
        aria-labelledby="privacy-title"
        onClick={(event) => {
          // Fallback for browsers without closedby light-dismiss support.
          if ('closedBy' in HTMLDialogElement.prototype) return;
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const inside =
            rect.top <= event.clientY &&
            event.clientY <= rect.bottom &&
            rect.left <= event.clientX &&
            event.clientX <= rect.right;
          if (!inside) event.currentTarget.close();
        }}
      >
        <div className="privacy-head">
          <h2 id="privacy-title">Privacy notice</h2>
          <button
            type="button"
            className="icon-button privacy-close"
            aria-label="Close privacy notice"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={17} />
          </button>
        </div>

        <p className="privacy-lead">
          FitNotes Merger does not collect, store or transmit your health data. Everything happens
          in this browser tab.
        </p>

        <ul className="privacy-list">
          <li>
            Your <code>.fitnotes</code> backups are opened and merged locally. They are never
            uploaded to a server.
          </li>
          <li>There are no accounts, cookies, analytics or third-party trackers.</li>
          <li>
            Closing or reloading the page discards everything. The only file written is the merged
            backup you choose to download.
          </li>
          <li>
            Share links pack one workout into the URL fragment. Browsers do not send the fragment
            to the web server, but anyone you give the link to can read that workout.
          </li>
          <li>
            The site itself is served by GitHub Pages, which may keep standard request logs such as
            IP addresses. Those logs never contain your workout data.
          </li>
        </ul>

        <p className="privacy-foot">
          Questions? Open an issue on{' '}
          <a href="https://github.com/espipj/fitnotes-merger/issues" target="_blank" rel="noreferrer">
            GitHub
          </a>
          .
        </p>
      </dialog>
    </>
  );
}
