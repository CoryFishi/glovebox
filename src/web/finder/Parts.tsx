import { useState } from 'react';
import { valuesOf } from '../../core/finder/fits.ts';
import { asName, onList, shoppingList, supplyNamed } from '../../core/finder/list.ts';
import { findSupplies, suppliesFor } from '../../core/finder/supplies.ts';
import { at, type OfCar } from '../actions.ts';
import { CarView } from '../CarView.tsx';
import { SearchField } from '../fields.tsx';
import { link } from '../route.ts';
import './finder.css';
import { Add, Listed, PartRow } from './PartRow.tsx';
import { partMarks, putOn } from './shopping.ts';
import { missingOf, ShoppingList } from './ShoppingList.tsx';
import { WhatFits } from './WhatFits.tsx';

/** More names than this would hide the car. */
const MOST_MARKS = 3;

/** Which parts this car takes, where to get them and what is on the shopping list. */
export function Parts(props: OfCar) {
  const { now, units } = props;
  const items = shoppingList(now, units);
  const missing = missingOf(now);
  const marks = partMarks([...items.flatMap(({ supply }) => supply ?? []), ...missing.map(({ take }) => take.supply)], now.looks).slice(0, MOST_MARKS);
  return (
    <>
      <CarView {...props} marks={marks} fewer={marks.slice(0, 1)} />
      <Find {...props} />
      <ShoppingList {...props} items={items} missing={missing} />
      <WhatFits {...props} />
    </>
  );
}

/** Enough to choose from without having to read a page. */
const MOST_FOUND = 5;
/** Longer than this it is no name of a part. */
const LONGEST = 80;

/** Finds a part by whatever its owner calls it. What isn't in the list goes to the stores as it was typed. */
function Find(props: OfCar) {
  const { looks, care } = props.now;
  const [text, setText] = useState('');
  const typed = text.trim().slice(0, LONGEST);
  const found = typed ? findSupplies(typed, looks, (supply) => valuesOf(supply, care)) : [];
  // 'I need something new' tells nothing apart, and then the search gives back everything.
  const few = found.length < suppliesFor(looks).length ? found.slice(0, MOST_FOUND) : [];
  return (
    <SearchField label="Find a part" value={text} onChange={setText} placeholder="Oil filter, headlight, roof rack">
      {typed && (
        <ul className="rows part-rows">
          {few.map((supply) => (
            <PartRow key={supply.id} {...props} supply={supply} side={<Listed {...props} supply={supply} />} />
          ))}
          {!supplyNamed(typed) && (
            <li>
              <a href={link(at(props, { open: { is: 'part', id: typed } }))}>
                <span className="part-name">{few.length > 0 ? 'None of these' : asName(typed)}</span>
                <span className="soft">{few.length > 0 ? `Look for “${typed}” in the stores` : 'Look for it in the stores'}</span>
              </a>
              <span className="part-side">{onList(typed, props.now) ? <span className="soft">On your list</span> : <Add name={typed} onAdd={() => putOn(props, [{ wanted: typed }])} />}</span>
            </li>
          )}
        </ul>
      )}
    </SearchField>
  );
}
