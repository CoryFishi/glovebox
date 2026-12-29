import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod';

/** Ways to begin, for owners who don't know what they can ask. Everything else is in the tools. */

interface Beginning {
  title: string;
  description: string;
  /** `car` is what the owner calls it, if they said which one. */
  says: (car: string | undefined) => string;
}

const my = (car: string | undefined) => (car ? `my ${car}` : 'my car');

const BEGINNINGS: Record<string, Beginning> = {
  next: {
    title: 'What should I do next?',
    description: 'The most important things for the car right now, and what can wait',
    says: (car) =>
      `Look in Glovebox. What should I do next on ${my(car)}? Name at most three things, the most important first, each with the reason and what it takes: time, money, and whether I can do it myself. Then tell me what can wait.`,
  },
  receipt: {
    title: 'Log a receipt',
    description: 'Puts what is on a receipt into the car’s log',
    says: (car) =>
      `I have a receipt for ${my(car)}. If I haven’t shown it to you yet, see if it waits in Glovebox, or else ask me for it. A photo or the text of it will do. Put it into the log in Glovebox and keep the receipt with it. If the day, the mileage or what was done isn’t clear, ask me first. Then tell me what was saved and what it changes.`,
  },
  papers: {
    title: 'Go through my papers',
    description: 'Files the receipts and invoices that wait, and clears up what the app couldn’t read',
    says: (car) =>
      `Go through my papers in Glovebox${car ? ` that are about ${my(car)}` : ''}: everything that waits for an entry, and every entry with something that wasn’t clear. Look at them one after the other and put what they say into the log. Do what is clear without asking. Then ask me, all at once, only what the papers don’t tell. At the end, sum up in a few lines what you logged, what you corrected and what is still open.`,
  },
  parts: {
    title: 'Compare prices for parts',
    description: 'Looks for what is on the car’s shopping list, or for one part, in several stores',
    says: (car) =>
      `I want to buy parts for ${my(car)}. If I haven’t said which ones, take what is on its shopping list in Glovebox, or ask me if nothing is on it. Look up there what fits, and ask me first for anything that decides it, such as the engine. Then look in the stores that Glovebox names and give me the best one or two offers for each part: the store, the part number, the price with shipping, the day you saw it, and a link. If a store doesn’t let you in, say so and give me the link. Don’t buy anything.`,
  },
  problem: {
    title: 'Find out what’s wrong',
    description: 'Goes through a noise, a light, a smell or anything else that seems wrong, one check at a time',
    says: (car) =>
      `Something is wrong with ${my(car)}. Ask me what I noticed and when it happens, if I haven’t said so yet. Then look in Glovebox at the car’s history and at what usually causes this. Tell me first if I can still drive. Help me find the cause with one check at a time, starting with what is free and easy, and log it once we can describe it.`,
  },
};

export function registerPrompts(server: McpServer): void {
  for (const [name, { title, description, says }] of Object.entries(BEGINNINGS)) {
    // Nothing else to fill in, because Claude Code ends every argument at the first space.
    const argsSchema = { car: z.string().optional().describe('Which car, if there are several. One word of its name is enough.') };
    server.registerPrompt(name, { title, description, argsSchema }, ({ car }) => ({
      messages: [{ role: 'user', content: { type: 'text', text: says(car) } }],
    }));
  }
}
