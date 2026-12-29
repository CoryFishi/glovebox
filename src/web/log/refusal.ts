import { useState } from 'react';
import { useProblems } from '../fields.tsx';

/** Like `useProblems`, but what is wrong with a field goes away as soon as somebody changes it. `filled` is what the fields hold now. */
export function useRefusal<F extends string>(filled: Record<F, unknown>): ReturnType<typeof useProblems<F>> {
  const { problems, refuse } = useProblems<F>();
  const [refused, setRefused] = useState(filled);
  const isStill = ([field]: [string, unknown]) => filled[field as F] === refused[field as F];
  return {
    problems: Object.fromEntries(Object.entries(problems).filter(isStill)) as typeof problems,
    refuse: (found) => {
      setRefused(filled);
      return refuse(found);
    },
  };
}
