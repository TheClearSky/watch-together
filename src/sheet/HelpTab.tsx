import { useEffect } from 'react';
import { Button, Icon, Kicker } from '../ui';
import { TUTORIAL_META } from '../tutorials/catalog';
import type { TutorialId } from '../tutorials/catalog';
import { tutorialsForContext } from '../tutorials/context';
import type { TutorialContext } from '../tutorials/context';
import { isTutorialDone } from '../tutorials/progress';
import { warmTutorials } from '../tutorials/useTutorial';

type HelpTabProps = {
  context: TutorialContext;
  /** The tutorial going on, if any. */
  running: TutorialId | null;
  onStart(id: TutorialId): void;
  onStop(): void;
};

/** The tutorials: those for the page behind first. None starts on its own. */
function HelpTab({ context, running, onStart, onStop }: HelpTabProps) {
  useEffect(warmTutorials, []);
  const { forThisPage, all } = tutorialsForContext(context);
  const rest = all.filter((id) => !forThisPage.includes(id));
  const group = (label: string, ids: readonly TutorialId[]) =>
    ids.length > 0 && (
      <section className='wt-card-sec'>
        <Kicker as='h3'>{label}</Kicker>
        <ul className='wt-lessons'>
          {ids.map((id) => {
            const { title, minutes } = TUTORIAL_META[id];
            const done = isTutorialDone(id);
            return (
              <li key={id}>
                <button type='button' data-wt='tutorial' data-tutorial={id} onClick={() => onStart(id)}>
                  <Icon name={done ? 'check' : 'book'} size={20} />
                  <b>{title}</b>
                  <small>
                    {done && 'Done · '}
                    {minutes} min
                  </small>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  return (
    <div className='wt-card-page' data-wt='help-page'>
      {running && (
        <p className='wt-card-p wt-lesson-on'>
          <span>
            <b>{TUTORIAL_META[running].title}</b> is going on.
          </span>
          <Button variant='line' size='sm' icon='stop' data-wt='tutorial-stop' onClick={onStop}>
            Stop it
          </Button>
        </p>
      )}
      {group('Tutorials for this page', forThisPage)}
      {group(forThisPage.length > 0 ? 'All the others' : 'Tutorials', rest)}
    </div>
  );
}

export { HelpTab };
