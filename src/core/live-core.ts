import { core } from './core.ts';
import { liveOf } from './live.ts';

export const { runCheckUp, pretendLink, demoLink } = liveOf(core);
