import type { IconName } from '../ui';
import { Icon, Kicker } from '../ui';
import { DebugLogActions } from '../debuglog/DebugLogButton';

type MoreItem = { icon: IconName; label: string; note?: string; run(): void };

/** Everything that has no place of its own on the band. */
function MoreSheet({ items }: { items: readonly MoreItem[] }) {
  return (
    <div className='wt-more'>
      <ul className='wt-more-list'>
        {items.map((item) => (
          <li key={item.label}>
            <button type='button' className='wt-more-item' onClick={item.run}>
              <Icon name={item.icon} />
              <span>
                {item.label}
                {item.note && <small>{item.note}</small>}
              </span>
              <Icon name='chevr' size={14} />
            </button>
          </li>
        ))}
      </ul>
      <section className='wt-more-log' aria-label='Debug log'>
        <Kicker as='h3'>Debug log</Kicker>
        <DebugLogActions />
      </section>
    </div>
  );
}

export { MoreSheet };
export type { MoreItem };
