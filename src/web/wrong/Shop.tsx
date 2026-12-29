import type { OfCar } from '../actions.ts';
import { CopyButton } from '../parts.tsx';

interface Props extends Pick<OfCar, 'say'> {
  text: string;
  /** The owner has checked everything there was to check. */
  isNext: boolean;
}

/** Somebody who isn't a mechanic wants to know what to say there. */
export function Shop({ text, isNext, say }: Props) {
  return (
    <section>
      <h2 tabIndex={-1} className="wrong-shop">
        {isNext ? 'Time for a shop' : 'Taking it to a shop?'}
      </h2>
      <p>{isNext ? 'You’ve checked all the usual causes. This is what to tell them:' : 'This is what to tell them, there or on the phone:'}</p>
      <blockquote className="wrong-say">“{text}”</blockquote>
      <p className="soft">Ask them to name the cause and the price before they replace anything.</p>
      <div className="actions">
        <CopyButton text={() => text} copied="Copied." say={say}>
          Copy the text
        </CopyButton>
      </div>
    </section>
  );
}
