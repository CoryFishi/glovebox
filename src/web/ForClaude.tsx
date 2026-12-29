import { useEffect, useId, useState } from 'react';
import { readName } from '../core/name.ts';
import { carReport } from '../core/report.ts';
import type { OfCar } from './actions.ts';
import { desktop } from './desktop.ts';
import { CopyButton } from './parts.tsx';

interface Props extends OfCar {
  /** Gets the car as it stands in a sentence: `(car) => `What should I do next on ${car}?``. */
  question: (car: string) => string;
  /** What a chat without the connector has to know for this question, besides everything about the car. */
  about?: (() => string) | undefined;
  /** Offers the copy even where Claude Code is at hand, for a chat somewhere else. */
  both?: boolean;
}

/** Claude Code opens with the question typed in. Where there is none, everything it has to know goes into a chat by copy and paste. */
export function ForClaude({ question, about, both = false, now, demo, units, say }: Props) {
  // It would look for a pretend car among the saved ones.
  const canAsk = useClaudeCode() && !demo;
  const { car } = now;
  const { year, make } = readName(car.name);
  const asked = question(year || make ? `my ${car.name}` : car.name);

  const [explains, setExplains] = useState(false);
  const explanation = useId();

  const open = () => desktop?.claude.ask(`Look in Glovebox. ${asked}`);

  async function ask() {
    const isReady = await desktop?.claude.isReady();
    // The window that opens covers this one, so whoever has to answer questions in there reads about them first.
    setExplains(!isReady);
    if (!isReady) return;
    await open();
    say('Claude Code opens in its own window. Press Enter there to send your question.');
  }

  const attempt = (act: () => Promise<void> | undefined) => () =>
    void act()?.catch((error: unknown) => say(`Claude Code didn’t open. ${error instanceof Error ? error.message : String(error)}`));

  return (
    <>
      {canAsk && (
        <button type="button" className="quiet" onClick={attempt(ask)}>
          Ask Claude
        </button>
      )}
      {(both || !canAsk) && (
        <CopyButton className="quiet" text={() => carReport(now, units, { ask: true, question: asked, about: about?.() })} copied="Copied. Paste it into a chat with Claude." say={say}>
          Copy for Claude
        </CopyButton>
      )}
      {explains && (
        <span className="first-time">
          <span id={explanation}>
            The first time, Claude Code asks two questions before it starts, and “no” is marked in both. With the arrow keys, choose “Yes, I trust this folder” and then “Use this MCP server”. That is how
            Claude gets to your log. After that, press Enter to send your question.
          </span>
          <button type="button" className="button" aria-describedby={explanation} autoFocus onClick={attempt(open)}>
            Open Claude Code
          </button>
        </span>
      )}
    </>
  );
}

let wasHere = false;

/** Asked again every time, because it may have been installed a moment ago. */
export function useClaudeCode(): boolean {
  const [isHere, setIsHere] = useState(wasHere);
  useEffect(() => {
    let wanted = true;
    void desktop?.claude.isHere().then((answer) => {
      wasHere = answer;
      if (wanted) setIsHere(answer);
    });
    return () => void (wanted = false);
  }, []);
  return isHere;
}
