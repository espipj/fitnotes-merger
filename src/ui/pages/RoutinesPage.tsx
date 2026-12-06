import { ClipboardList } from 'lucide-react';

import { Empty, Panel } from '../components/Panel.js';
import { formatDistance, formatDuration, formatWeight } from '../lib/format.js';
import { useReader } from '../reader/ReaderContext.js';

export function RoutinesPage() {
  const { data, units } = useReader();

  if (!data.routines.length) {
    return (
      <Panel title="Routines">
        <Empty title="No routines saved in this backup">
          Routines live in the same database, so they appear here after you create one in FitNotes and take a new backup.
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="page-stack">
      <div className="stat-strip">
        <div className="stat-inline"><ClipboardList size={16} /> {data.routines.length} routines</div>
        <div className="stat-inline muted">Copied from the backup exactly as FitNotes stores them</div>
      </div>

      {data.routines.map((routine) => (
        <Panel key={routine.id} title={routine.name}>
          {routine.notes ? <p className="hint">{routine.notes}</p> : null}
          {routine.sections.length ? (
            <div className="routine-sections">
              {routine.sections.map((section) => (
                <section className="routine-section" key={section.id}>
                  <h3>{section.name || 'Session'}</h3>
                  {section.exercises.length ? (
                    <ul className="routine-exercises">
                      {section.exercises.map((exercise) => (
                        <li key={exercise.id}>
                          <span className="routine-exercise-name">{exercise.exercise}</span>
                          <span className="routine-sets">
                            {exercise.sets.length ? exercise.sets.map((set) => (
                              <span className="set-chip" key={set.id}>
                                {set.weightKg ? formatWeight(set.weightKg, units) : ''}
                                {set.reps ? ` × ${set.reps}` : ''}
                                {set.distanceKm ? ` · ${formatDistance(set.distanceKm, units)}` : ''}
                                {set.durationSeconds ? ` · ${formatDuration(set.durationSeconds)}` : ''}
                                {!set.weightKg && !set.reps && !set.distanceKm && !set.durationSeconds ? 'empty set' : ''}
                              </span>
                            )) : <span className="muted">no sets</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No exercises in this section.</p>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <p className="muted">This routine has no sections.</p>
          )}
        </Panel>
      ))}
    </div>
  );
}
