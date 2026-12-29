import { useLayoutEffect, useRef, useState } from 'react';
import { dueText, type CareItem } from '../../core/care.ts';
import { partText } from '../../core/finder/for-claude.ts';
import { boughtSince, listText, onList, type Item } from '../../core/finder/list.ts';
import type { Supply } from '../../core/finder/supplies.ts';
import { dueTakes, type Take } from '../../core/finder/takes.ts';
import { jobOf } from '../../core/jobs.ts';
import type { CarNow } from '../../core/now.ts';
import { listed, lower } from '../../core/words.ts';
import { at, type OfCar } from '../actions.ts';
import { useFew } from '../care/few.tsx';
import { CopyButton } from '../parts.tsx';
import { link } from '../route.ts';
import { pointsAt } from '../scene.ts';
import { Ask } from '../wrong/Around.tsx';
import { Add, PartRow, Says } from './PartRow.tsx';
import { buy, dayText, putOn, putText, takeOff } from './shopping.ts';

interface Missing {
  item: CareItem;
  take: Take;
}

const allTakes = (now: CarNow): Missing[] => dueTakes(now).flatMap(({ item, takes }) => takes.map((take) => ({ item, take })));

/** What the jobs that are due take, without what is on the list or in the garage already. */
export const missingOf = (now: CarNow): Missing[] => allTakes(now).filter(({ take: { supply } }) => !onList(supply, now) && !boughtSince(supply, now));

interface Props extends OfCar {
  items: readonly Item[];
  missing: readonly Missing[];
}

/** What to buy: what the owner put on the list, and below it what the plan would put there. */
export function ShoppingList({ items, missing, ...shared }: Props) {
  const { now, say } = shared;
  const { area, leave } = useNextRow(items.length);
  const all = allTakes(now);
  const there = all.map(({ take }) => take.supply).filter((supply) => !onList(supply, now) && boughtSince(supply, now));
  if (items.length + missing.length === 0) {
    return (
      <section ref={area} tabIndex={-1}>
        <h2>Shopping list</h2>
        <p>
          Nothing is on it{all.length > 0 && ', and you have everything for the jobs that are due'}. Find a part above, or open a job under{' '}
          <a className="quiet" href={link(at(shared, { tab: 'care' }))}>
            Care
          </a>{' '}
          to see what it takes.
        </p>
      </section>
    );
  }
  return (
    <section ref={area} tabIndex={-1}>
      <h2>Shopping list</h2>
      {items.length > 0 && (
        <>
          <ul className="rows part-rows to-buy">
            {items.map((item) => (
              <Row key={item.todo.id} {...shared} item={item} onLeave={leave} />
            ))}
          </ul>
          <div className="actions">
            <CopyButton text={() => listText(items, now)} copied="Copied. Paste it into a note or a message." say={say}>
              Copy the list
            </CopyButton>
          </div>
        </>
      )}
      {missing.length > 0 && <Due {...shared} missing={missing} isFirst={items.length === 0} onLeave={leave} />}
      {missing.length > 0 ? (
        <p className="soft">{there.length > 0 && `You already have ${listed(there.map(named))}. `}If a shop does the work, it brings its own parts.</p>
      ) : (
        all.length > 0 && <p className="soft">With it, you have everything for the jobs that are due.</p>
      )}
      {items.length > 0 && (
        <Ask {...shared} question={(car) => `Compare prices for what is on the shopping list of ${car}. Where is each part cheapest with shipping, and does it fit?`} about={() => items.map(({ supply, name }) => partText(supply?.id ?? name, now, shared.units)).join('\n\n')}>
          Want to know where it costs least?
        </Ask>
      )}
    </section>
  );
}

const named = ({ name }: Supply) => lower(name);

type Leave = (button: HTMLElement, what: string) => void;

/** The row of a pressed button goes away, and the keyboard goes on in the one that takes its place. */
function useNextRow(count: number) {
  const area = useRef<HTMLElement>(null);
  const left = useRef<{ what: string; index: number } | null>(null);
  const all = (what: string) => [...(area.current?.querySelectorAll<HTMLElement>(what) ?? [])];
  useLayoutEffect(() => {
    if (!left.current) return;
    const { what, index } = left.current;
    left.current = null;
    (all(what)[Math.min(index, all(what).length - 1)] ?? all('.actions .button')[0] ?? area.current)?.focus({ preventScroll: true });
  }, [count]);
  /** `what` finds all buttons that do the same. */
  const leave: Leave = (button, what) => void (left.current = { what, index: all(what).indexOf(button) });
  return { area, leave };
}

function Row({ item, onLeave, ...shared }: OfCar & { item: Item; onLeave: Leave }) {
  const { supply, name, said, others } = item;
  const box = useRef<HTMLButtonElement>(null);
  const [isDone, setDone] = useState(false);
  function finish() {
    setDone(true);
    onLeave(box.current!, '.box');
    // Long enough to see the box filled before the row goes away.
    setTimeout(() => buy(shared, item), 320);
  }
  return (
    <li>
      <span className="part-box">
        <button ref={box} type="button" className={isDone ? 'box done' : 'box'} aria-label={`Bought: ${name}`} title="Tick it off" aria-disabled={isDone} onClick={isDone ? undefined : finish} />
      </span>
      <a href={link(at(shared, { open: { is: 'part', id: supply?.id ?? name } }))} {...pointsAt(shared.now.looks, supply?.places ?? [])}>
        <span className="part-name">{name}</span>
        <Says said={said} />
        {others && <span className="soft">or {others}</span>}
        <Why {...shared} item={item} />
      </a>
      <span className="part-side">
        <button
          type="button"
          className="quiet remove"
          aria-label={`Remove: ${name}`}
          onClick={({ currentTarget }) => {
            onLeave(currentTarget, '.remove');
            takeOff(shared, item);
          }}
        >
          Remove
        </button>
      </span>
    </li>
  );
}

/** 'For the oil change' */
function Why({ now, item: { todo, name } }: OfCar & { item: Item }) {
  const job = jobOf(todo.job ?? '');
  const reasons = [
    // 'For the new tires' says nothing about tires.
    job && !job.short.toLowerCase().endsWith(name.toLowerCase().split(' ').at(-1)!) && `For the ${lower(job.short)}`,
    todo.due?.on && `by ${dayText(todo.due.on, now)}`,
    todo.by === 'claude' && 'put there by Claude',
  ].filter((reason) => !!reason);
  const text = reasons.join(', ');
  return text && <span className="soft">{text.charAt(0).toUpperCase() + text.slice(1)}</span>;
}

/** What the plan already knows, so that nobody has to look it up job by job. */
function Due({ missing, isFirst, onLeave, ...shared }: OfCar & { missing: readonly Missing[]; isFirst: boolean; onLeave: Leave }) {
  const { units, now: { care } } = shared;
  const { few, list, more } = useFew([...missing]);
  return (
    <>
      <p className={isFirst ? undefined : 'part-due'}>{isFirst ? 'Nothing is on it yet. The jobs that are due take these:' : 'The jobs that are due also take these:'}</p>
      <ul className="rows part-rows" ref={list}>
        {few.map(({ item, take: { supply, fits } }) => {
          const { id, short } = item.job;
          const when = dueText(item, care, units);
          const add = <Add name={supply.name} onAdd={() => putOn(shared, [{ wanted: supply, job: id }])} onLeave={(button) => onLeave(button, '.add')} />;
          return (
            <PartRow key={supply.id} {...shared} supply={supply} fits={fits} side={add}>
              {short === supply.name ? when : `${short}: ${lower(when)}`}
            </PartRow>
          );
        })}
      </ul>
      {more}
      <div className="actions">
        <button
          type="button"
          className="button"
          onClick={({ currentTarget }) => {
            onLeave(currentTarget, '.actions .button');
            putOn(shared, missing.map(({ item, take }) => ({ wanted: take.supply, job: item.job.id })));
          }}
        >
          {putText(missing.length)}
        </button>
      </div>
    </>
  );
}
