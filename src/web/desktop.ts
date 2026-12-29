import type { Link } from '../core/elm.ts';
import type { Paper } from '../core/records.ts';
import type { Change } from '../core/versions.ts';
import { desktopApp } from './app.ts';
import type { Connector } from './connect.ts';
import type { Arrived } from './scan/inbox.ts';

/** What the desktop app offers the page. In a browser it doesn't exist. */
export interface Desktop {
  version: string;
  records: {
    /** Everything in the folder, as it was read from the files, and the files of Glovebox it can't read. */
    load(): Promise<{ records: unknown[]; unreadable: string[] }>;
    /** Puts changes on top of what is in the folder by now. Gives back the ids of what it had to leave out. */
    save(changes: Change[]): Promise<string[]>;
    remove(ids: string[]): Promise<void>;
    /** Something in the folder changed, for example because Claude logged something. Gives back how to stop listening. */
    onChange(listener: () => void): () => void;
  };
  papers: {
    /** Its file, or `null` if that is gone. */
    file(paper: Paper): Promise<Uint8Array<ArrayBuffer> | null>;
    /** Keeps the file of a new paper, before its record. `false` if another paper came in at the same second. */
    keep(paper: Paper, content: Uint8Array): Promise<boolean>;
    /** Opens it in the program Windows has for such files. */
    open(paper: Paper): Promise<void>;
  };
  inbox: {
    list(): Promise<Arrived[]>;
    file(name: string): Promise<Uint8Array<ArrayBuffer> | null>;
    put(name: string, content: Uint8Array): Promise<string>;
    done(name: string): Promise<void>;
    /** Opens it in Explorer. */
    show(): Promise<void>;
    onChange(listener: () => void): () => void;
  };
  phone: {
    /** Lets a phone in the same Wi-Fi put photos into the Inbox. Gives back the addresses for the code, the most likely one first. A code from before is no longer good. */
    open(): Promise<string[]>;
    /** As soon as the code is off the screen. */
    close(): Promise<void>;
    /** Tells the phone what became of a paper in the Inbox. If it didn't come from a phone, nothing happens. */
    say(name: string, text: string): Promise<void>;
    /** What Windows does when a phone calls. `null` if nobody knows. */
    firewall(): Promise<'asks' | 'open' | 'private only' | 'closed' | null>;
    onVisit(listener: () => void): () => void;
    /** It closed by itself, because nobody used it for 15 minutes. */
    onClose(listener: () => void): () => void;
  };
  folder: {
    path(): Promise<string>;
    /** Opens it in Explorer. */
    show(): Promise<void>;
    /** Asks for another folder and takes everything along. `null` if it was closed without a choice. */
    choose(): Promise<string | null>;
  };
  /** Asks where to, and saves a copy of everything there. */
  saveCopy(name: string, content: Uint8Array): Promise<void>;
  bluetooth: {
    /** Looks for adapters, or for everything there is, until one is picked. `null` if the search was ended without a choice. */
    search(everything: boolean): Promise<string | null>;
    /** The devices around, again and again while the search runs. The page has to show them itself. */
    onDevices(listener: (devices: Device[]) => void): () => void;
    pick(id: string): void;
    cancel(): void;
    connect(id: string, signal?: AbortSignal): Promise<Link>;
  };
  claude: {
    /** Whether Claude Code is on this computer and takes questions from other programs. */
    isHere(): Promise<boolean>;
    /** Whether the owner has let it use the connector in this folder. Until then it asks two questions before it starts. */
    isReady(): Promise<boolean>;
    /** Opens it in the folder with the question typed in. Sending it is up to the owner. */
    ask(question: string): Promise<void>;
  };
  /** How Claude starts the connector that belongs to this app. */
  connector(): Promise<Connector>;
  /** The page draws the bar of the window with its three buttons. */
  window: {
    minimize(): void;
    /** Or back to the size it had. */
    maximize(): void;
    close(): void;
    isMaximized(): Promise<boolean>;
    onResize(listener: (isMaximized: boolean) => void): () => void;
  };
}

/** Something with Bluetooth. Without a name it is an empty one. */
export interface Device {
  id: string;
  name: string;
}

export const desktop: Desktop | null = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window ? desktopApp() : null;
