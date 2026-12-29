import { useRef, useState, type ReactNode } from 'react';
import { desktop } from '../desktop.ts';
import { wakeReader } from '../scan/recognize.ts';
import { UsePhone } from '../UsePhone.tsx';
import { useIntake } from './use-intake.ts';

const ACCEPTED = 'image/*,.heic,.heif,.pdf,.csv,.tsv,.txt,.xlsx,.eml,.htm,.html,.zip';

/** On these, the camera is always at hand. */
export const hasCamera = (): boolean => matchMedia('(pointer: coarse)').matches;

interface PickProps {
  onFiles: (files: File[]) => void;
  /** Opens the camera instead of the files. */
  camera?: boolean;
  many?: boolean;
  className?: string;
  children: ReactNode;
}

export function PickFiles({ onFiles, camera = false, many = false, className = 'button', children }: PickProps) {
  const picker = useRef<HTMLInputElement>(null);
  function pick() {
    // While its owner still looks for the file, it can already get ready.
    wakeReader();
    picker.current?.click();
  }
  return (
    <>
      <button type="button" className={className} onClick={pick}>
        {children}
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        multiple={many}
        accept={camera ? 'image/*' : ACCEPTED}
        {...(camera && { capture: 'environment' })}
        onChange={({ target }) => {
          const files = [...(target.files ?? [])];
          target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
    </>
  );
}

/** Every way to get a paper in. `car` is the one it is for if it doesn't say so itself, and `isAside` says that something else on the page comes first. */
export function AddPapers({ demo, car, isAside = false }: { demo: boolean; car?: string; isAside?: boolean }) {
  const intake = useIntake();
  const [usesPhone, setUsesPhone] = useState(false);
  const add = (files: File[]) => void intake.add(files, { car });
  // What the phone sends always goes to the owner's own cars.
  const phone = demo ? undefined : desktop?.phone;
  const camera = hasCamera();
  const first = isAside || usesPhone ? 'button' : 'button main';
  return (
    <>
      <div className="actions">
        {camera && (
          <PickFiles camera className={first} onFiles={add}>
            Take a photo
          </PickFiles>
        )}
        <PickFiles many className={camera ? 'button' : first} onFiles={add}>
          Choose files
        </PickFiles>
        {phone && (
          <button type="button" className="button" aria-expanded={usesPhone} onClick={() => setUsesPhone(!usesPhone)}>
            {usesPhone ? 'Hide the code' : 'Use your phone'}
          </button>
        )}
      </div>
      {phone && usesPhone && (
        <div className="phone-door">
          <UsePhone phone={phone} />
        </div>
      )}
    </>
  );
}
