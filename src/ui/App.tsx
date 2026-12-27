import { useEffect } from 'react';
import { Link, NavLink, Outlet, Route, Routes, useLocation } from 'react-router';
import { Dumbbell, ExternalLink, Search } from 'lucide-react';

import { MergePage } from './pages/MergePage.js';
import { OverviewPage } from './pages/OverviewPage.js';
import { WorkoutsPage } from './pages/WorkoutsPage.js';
import { WorkoutDetailPage } from './pages/WorkoutDetailPage.js';
import { ExercisesPage } from './pages/ExercisesPage.js';
import { ExerciseDetailPage } from './pages/ExerciseDetailPage.js';
import { BodyPage } from './pages/BodyPage.js';
import { RoutinesPage } from './pages/RoutinesPage.js';
import { SharedWorkoutPage } from './pages/SharedWorkoutPage.js';
import { ReaderLayout } from './reader/ReaderLayout.js';
import { PrivacyPage, TermsPage } from './pages/LegalPages.js';

const DEFAULT_TITLE = 'FitNotes Merger — merge and explore your .fitnotes backups';
const DEFAULT_DESCRIPTION =
  'Merge any number of FitNotes .fitnotes backups, or explore one in a local reader. SQLite compiled to WebAssembly, no uploads, no accounts.';

function metaForPath(pathname: string): { title: string; description: string } {
  if (pathname === '/') {
    return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION };
  }
  if (pathname === '/privacy') {
    return {
      title: 'Privacy notice — FitNotes Merger',
      description:
        'How FitNotes Merger handles your backups: local processing only, no accounts, cookies, analytics or uploads.',
    };
  }
  if (pathname === '/terms') {
    return {
      title: 'Terms of use — FitNotes Merger',
      description:
        'Terms for using FitNotes Merger: local-only backup tool, no warranty, keep your original backups.',
    };
  }
  if (pathname === '/read') {
    return {
      title: 'Overview — FitNotes Merger',
      description:
        'Overview of a FitNotes backup: training totals, weekly volume, recent workouts, strength estimates and goals, read entirely in your browser.',
    };
  }
  if (pathname === '/read/workouts') {
    return {
      title: 'Workouts — FitNotes Merger',
      description:
        'Browse every workout in a FitNotes backup with dates, duration and sets, read locally in your browser.',
    };
  }
  if (pathname.startsWith('/read/workouts/')) {
    const date = decodeURIComponent(pathname.slice('/read/workouts/'.length));
    return {
      title: `${date} workout — FitNotes Merger`,
      description:
        'View the exercises, sets and volume for one workout from a FitNotes backup, locally in your browser.',
    };
  }
  if (pathname === '/read/exercises') {
    return {
      title: 'Exercise library — FitNotes Merger',
      description:
        'Browse the exercises defined and used in a FitNotes backup, with set counts and personal bests, all locally in your browser.',
    };
  }
  if (pathname.startsWith('/read/exercises/')) {
    return {
      title: 'Exercise history — FitNotes Merger',
      description:
        'See the set history and estimated 1RM progression for one exercise from a FitNotes backup, locally in your browser.',
    };
  }
  if (pathname === '/read/body') {
    return {
      title: 'Body measurements — FitNotes Merger',
      description:
        'Review body weight, body fat and measurements from a FitNotes backup, locally in your browser.',
    };
  }
  if (pathname === '/read/routines') {
    return {
      title: 'Routines — FitNotes Merger',
      description:
        'Read the training routines saved in a FitNotes backup, locally in your browser.',
    };
  }
  if (pathname.startsWith('/share/workout/')) {
    return {
      title: 'Shared workout — FitNotes Merger',
      description:
        'View a single FitNotes workout shared with you through a self-contained link. Nothing is uploaded.',
    };
  }
  return {
    title: 'Page not found — FitNotes Merger',
    description: 'That page does not exist on FitNotes Merger.',
  };
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function AppShell() {
  const { pathname } = useLocation();
  const wide = pathname.startsWith('/read') || pathname.startsWith('/share');
  const meta = metaForPath(pathname);

  useEffect(() => {
    document.title = meta.title;
    const tag = document.querySelector('meta[name="description"]');
    if (tag) tag.setAttribute('content', meta.description);
  }, [meta.title, meta.description]);

  return (
    <div className="app">
      <ScrollToTop />
      <header className="app-nav">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">🏋️</span>
          <span>FitNotes <strong>Merger</strong></span>
        </Link>
        <nav className="nav-links" aria-label="Main">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Dumbbell size={15} /> Merge
          </NavLink>
          <NavLink to="/read" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Search size={15} /> Read backup
          </NavLink>
          <a
            className="nav-link nav-link-external"
            href="https://github.com/espipj/fitnotes-merger"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
          >
            <ExternalLink size={15} /> <span className="nav-link-text">GitHub</span>
          </a>
        </nav>
      </header>

      <main className={`shell${wide ? ' shell-wide' : ''}`}>
        <Outlet />
        <footer className="footer">
          <span>
            MIT licensed · nothing is uploaded · <Link className="footer-link" to="/privacy">Privacy</Link> ·{' '}
            <Link className="footer-link" to="/terms">Terms</Link> ·{' '}
            <a href="https://github.com/espipj/fitnotes-merger">source on GitHub</a>
          </span>
          <span className="footer-note">Not affiliated with FitNotes. Always keep your original backups until you have restored the merged one.</span>
        </footer>
      </main>
    </div>
  );
}

function NotFound() {
  return (
    <section className="panel">
      <h2>Page not found</h2>
      <p className="muted">That route does not exist. <Link className="text-link" to="/">Go to the merger</Link> or <Link className="text-link" to="/read">open a backup</Link>.</p>
    </section>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<MergePage />} />
        <Route path="read" element={<ReaderLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="workouts" element={<WorkoutsPage />} />
          <Route path="workouts/:date" element={<WorkoutDetailPage />} />
          <Route path="exercises" element={<ExercisesPage />} />
          <Route path="exercises/:id" element={<ExerciseDetailPage />} />
          <Route path="body" element={<BodyPage />} />
          <Route path="routines" element={<RoutinesPage />} />
        </Route>
        <Route path="share/workout/:date" element={<SharedWorkoutPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
