import { dueText, lastDoneText, type Care, type CareItem } from '../../core/care.ts';
import { formatOn } from '../../core/days.ts';
import { formatDistance, type Units } from '../../core/format.ts';
import { askedText } from '../../core/logbook.ts';
import type { Looks } from '../../core/looks.ts';
import type { Asked } from '../../core/records.ts';
import type { Suggestion } from '../../core/suggestions.ts';
import { at, bringBack, putOff, type OfCar } from '../actions.ts';
import { Arrow } from '../parts.tsx';
import { keyOf, link } from '../route.ts';
import { lit, pointAt, pointsAt, together, whileOn } from '../scene.ts';
import type { Mark } from '../stage/Stage.tsx';
import { Gauge } from './Gauge.tsx';
import { inPlace } from './in-place.ts';
import { passedOf, type Visit } from './visits.ts';

/** Jobs in the car, each under its short name. A click on one opens it. */
export const marksOf = (items: readonly CareItem[], looks: Looks): Mark[] =>
  together(items.map(({ job }) => ({ id: `job ${job.id}`, parts: lit(looks, job.places).flatMap(({ parts }) => parts), label: job.short, tone: 'neutral' })));

interface Props extends OfCar {
  visit: Visit;
  /** Whether its jobs are unfolded. */
  isOpen: boolean;
  onOpen: (visit: string | null) => void;
}

/** One line of the plan: a job, or several that are done in one go and unfold. */
export function VisitRow({ visit, isOpen, onOpen, ...shared }: Props) {
  const { now, units } = shared;
  const { care, looks } = now;
  const { id, items, service } = visit;
  const [main, ...others] = items;
  if (!main) return service?.asked && <Unexplained {...shared} asked={service.asked} />;

  const words = <Words item={main} others={others.length} care={care} units={units} />;
  const waiting = now.later.find((suggestion) => suggestion.id === id);
  return (
    <>
      {others.length === 0 ? (
        <a className="care-row" href={link(at(shared, { open: { is: 'job', id: main.job.id } }))} {...pointsAt(looks, main.job.places)}>
          {words}
          <Arrow to="right" />
          <Gauge passed={passedOf(main, care)} />
        </a>
      ) : (
        <button type="button" className="care-row" aria-expanded={isOpen} onClick={({ currentTarget }) => inPlace(currentTarget, () => onOpen(isOpen ? null : id))} {...whileOn(items, (on) => pointAt(on ? marksOf(on, looks) : []))}>
          {words}
          <Arrow to="down" />
          <Gauge passed={passedOf(main, care)} />
        </button>
      )}
      {waiting && <PutOff {...shared} suggestion={waiting} />}
      {isOpen && others.length > 0 && <Inside {...shared} visit={visit} />}
    </>
  );
}

function Words({ item, others, care, units }: { item: CareItem; others: number; care: Care; units: Units }) {
  const last = lastDoneText(item, units);
  return (
    <>
      <strong>
        {item.job.name}
        {others > 0 && <span>, with {others} more</span>}
      </strong>
      <span className="due">{dueText(item, care, units)}</span>
      {last ? <span className="soft">{last}</span> : item.fromNew && !item.unknown && <span className="soft">Nothing logged, so it counts from new</span>}
    </>
  );
}

function Inside({ visit: { id, items }, ...shared }: OfCar & { visit: Visit }) {
  const { looks, suggestions } = shared.now;
  const suggested = suggestions.find((suggestion) => suggestion.id === id);
  return (
    <div className="care-inside">
      <ul className="rows">
        {items.map((item) => (
          <li key={item.job.id}>
            <a className="link-row" href={link(at(shared, { open: { is: 'job', id: item.job.id } }))} {...pointsAt(looks, item.job.places)}>
              <strong>{item.job.name}</strong>
              <span className="soft">{sinceText(item, shared.units)}</span>
              <Arrow to="right" />
            </a>
          </li>
        ))}
      </ul>
      <div className="actions">
        <a className="button" href={link(at(shared, { page: 'new', kind: 'work', about: { jobs: items.map(({ job }) => job.id) } }))}>
          Log all as done
        </a>
        {suggested && (
          <button type="button" className="quiet" onClick={() => putOff(shared, suggested)}>
            Remind me later
          </button>
        )}
      </div>
    </div>
  );
}

const sinceText = (item: CareItem, units: Units) => lastDoneText(item, units) ?? 'Never logged';

/** What the owner put off stays in the plan and says until when. */
export function PutOff({ suggestion, ...shared }: OfCar & { suggestion: Suggestion }) {
  const { on, odometer } = shared.now.care.plan?.later?.[suggestion.id] ?? {};
  const until = on ? formatOn(on) : odometer !== undefined && formatDistance(odometer, shared.units);
  return (
    <p className="care-put-off">
      Put off{until && ` until ${until}`}.{' '}
      <button type="button" className="quiet" aria-label={`Bring it back: ${suggestion.title}`} onClick={() => bringBack(shared, suggestion)}>
        Bring it back
      </button>
    </p>
  );
}

/** The car shows something that its manual in Glovebox doesn't explain. */
function Unexplained({ asked, ...shared }: OfCar & { asked: Asked }) {
  return (
    <a className="care-row" href={link(at(shared, { page: 'edit', entry: keyOf(asked) }))}>
      <strong>{askedText(asked, shared.now.care.model)}</strong>
      <span className="due">Since {formatOn(asked.on)}</span>
      <span className="soft">Look up what it stands for in the owner’s manual.</span>
      <Arrow to="right" />
      <Gauge passed={1} />
    </a>
  );
}
