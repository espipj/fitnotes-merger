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
import { PrivacyNotice } from './components/PrivacyNotice.js';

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
            MIT licensed · nothing is uploaded · <PrivacyNotice /> ·{' '}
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
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
