import { Fragment, type ReactNode } from 'react';
import { formatOn } from '../../core/days.ts';
import { carText, isNone, labelOf, needsEngine, onlyText, sharedCars, type Fit } from '../../core/finder/fits.ts';
import type { History } from '../../core/finder/last.ts';
import { asName } from '../../core/finder/list.ts';
import { LOOKED_UP } from '../../core/finder/numbers.ts';
import { tellOf, type Supply } from '../../core/finder/supplies.ts';
import { factParts } from '../../core/models/value.ts';
import { unbroken } from '../../core/words.ts';
import type { OfCar } from '../actions.ts';
import { FactList, LONGEST_HALF } from '../care/HowTo.tsx';
import { Arrow, Whole } from '../parts.tsx';
import { atMileage } from './shopping.ts';
import { EngineHint } from './WhatFits.tsx';

/** What to ask for, as large as somebody reads it out at the counter, and who says so. */
export function Fitting({ supply, fits, history: { last }, ...shared }: OfCar & { supply: Supply; fits: readonly Fit[]; history: History }) {
  const { units, now: { care } } = shared;
  if (fits.length === 0) {
    return (
      <div className="part-fits">
        {last && <FactList facts={[{ name: `Last time, ${atMileage(last.work, units)}`, value: asName(last.text) }]} units={units} />}
        <p className={last ? 'soft' : undefined}>{last ? 'That’s from your log.' : !supply.tell && 'Nobody has written down which one fits this car.'} {tellOf(supply)}</p>
      </div>
    );
  }
  const asked = fits.filter(({ tells }) => !tells);
  const told = fits.filter(({ tells }) => tells);
  const others = asked.flatMap((fit) => (fit.or ?? []).map((other) => ({ ...other, about: aboutOther(other, fit, asked.length > 1) })));
  return (
    <div className="part-fits">
      {isNone(fits) ? <p>{fits[0]!.value}</p> : (
        <>
          {asked.length > 0 && <Numbers fits={asked} units={units} />}
          {told.length > 0 && <FactList facts={told.map(labeled)} units={units} />}
        </>
      )}
      <Sources fits={fits} />
      {needsEngine(fits, care) && (
        <p>
          <EngineHint {...shared} />
        </p>
      )}
      {others.length > 0 && (
        <div className="part-others">
          <p>{others.length === 1 ? 'Or this one, which fits as well:' : 'Or one of these, which fit as well:'}</p>
          <ul className="rows">
            {others.map(({ value, source, about }) => (
              <li key={value}>
                <strong>{value}</strong>
                <span className="soft">
                  {about}
                  From <Outside href={source.url}>{source.name}</Outside>.
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** 'In place of ACDelco PF47. ' */
function aboutOther({ name, only, note }: Fit, { value, only: same }: Fit, isOneOfSeveral: boolean) {
  const number = value.split(' ').at(-1)!;
  return [
    isOneOfSeveral && !note?.includes(number) && `In place of ${value}`,
    name,
    String(only) !== String(same) && onlyText({ only }),
    note,
  ].map((text) => text && `${text.replace(/\.$/, '')}. `);
}

const labeled = (fit: Fit) => ({ name: labelOf(fit) ?? 'Ask for', value: fit.value });

function Numbers({ fits, units }: { fits: readonly Fit[]; units: OfCar['units'] }) {
  const [first] = fits;
  // 'It comes with its bracket' four times over would hide the numbers.
  const common = fits.every(({ note }) => note === first!.note) ? first!.note : null;
  const count = fits.length === 1 && first!.amount && `You need ${first!.amount} of them.`;
  const own = fits.map((fit) => (common === null ? fit : { ...fit, note: '' }));
  const isShort = fits.length < 3 && fits.every(({ value }) => factParts(value, units).head.length <= LONGEST_HALF);
  return (
    <>
      {fits.length === 1 || isShort ? (
        <div className={fits.length === 1 ? 'part-number' : 'part-pair'}>
          <FactList facts={own.map((fit) => ({ ...labeled(fit), note: fit.note }))} units={units} />
        </div>
      ) : (
        <Tables fits={own} units={units} />
      )}
      {(count || common) && <p>{unbroken([count, common].filter(Boolean).join(' '))}</p>}
    </>
  );
}

/** Names on the left, numbers on the right. If an engine takes several of them, they stand together. */
function Tables({ fits, units }: { fits: readonly Fit[]; units: OfCar['units'] }) {
  const needs = [...new Set(fits.map((fit) => onlyText(fit)))];
  const isSorted = needs.some((need) => need && fits.filter((fit) => onlyText(fit) === need).length > 1);
  if (!isSorted) return <Table rows={fits.map((fit) => ({ ...fit, name: labelOf(fit) ?? '' }))} units={units} />;
  return needs.map((need) => (
    <div key={need}>
      {need && <p>{need}</p>}
      <Table rows={fits.filter((fit) => onlyText(fit) === need)} units={units} />
    </div>
  ));
}

const Table = ({ rows, units }: { rows: readonly Fit[]; units: OfCar['units'] }) => (
  <dl className="part-table">
    {rows.map(({ name = '', value, note, amount }) => {
      const { head, unit, rest } = factParts(value, units);
      return (
        <div key={name + value}>
          <dt>
            <Whole>{name}</Whole>
          </dt>
          <dd>
            <strong>{[amount && `${amount} ×`, head, unit].filter(Boolean).join(' ')}</strong>
            {rest && <span className="soft"> {rest}</span>}
            {note && <p className="soft">{unbroken(note)}</p>}
          </dd>
        </div>
      );
    })}
  </dl>
);

const Outside = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="quiet" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** Who says so. A catalog that has a page for each number is linked number by number. */
function Sources({ fits }: { fits: readonly Fit[] }) {
  return [...new Set(fits.map(({ source }) => source.name))].map((name) => {
    const own = fits.filter(({ source }) => source.name === name);
    const pages = [...new Map(own.map(({ source, value }) => [source.url, value]))];
    return (
      <p key={name} className="soft">
        From{' '}
        {pages.length === 1 ? (
          <Outside href={pages[0]![0]}>{name}</Outside>
        ) : (
          <>
            {name}:{' '}
            {pages.map(([url, value], index) => (
              <Fragment key={url}>
                {index > 0 && ', '}
                <Outside href={url}>{value.split(' ').slice(1).join(' ')}</Outside>
              </Fragment>
            ))}
          </>
        )}
        {own[0]!.source.is === 'catalog' && `, looked up ${formatOn(LOOKED_UP).replaceAll(' ', '\u00a0')}`}.
      </p>
    );
  });
}

/** For the junkyard, and for a store that has never heard of this car. */
export function OtherCars({ fits, isWornOut }: { fits: readonly Fit[]; isWornOut: boolean }) {
  const lists = sharedCars(fits);
  if (lists.length === 0) return null;
  return (
    <details className="part-cars">
      <summary>
        <Arrow to="right" />
        Other cars with the same part
      </summary>
      <p className="soft">{isWornOut ? 'If a store doesn’t know your car, ask for the part for one of these.' : 'One of these at a junkyard helps you as well as your own model. In a store, you can ask for them too.'}</p>
      {lists.map(({ labels, cars }) => (
        <Fragment key={labels.join()}>
          {lists.length > 1 && <h3>{labels.join(' and ')}</h3>}
          <ul className="rows job-lines">
            {cars.map(carText).map((car) => <li key={car}>{car}</li>)}
          </ul>
        </Fragment>
      ))}
    </details>
  );
}
