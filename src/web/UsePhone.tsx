import { useEffect, useState } from 'react';
import { more } from '../core/more.ts';
import { qrCode } from '../core/qr.ts';
import type { Desktop } from './desktop.ts';
import { useLoaded } from './loaded.ts';
import './use-phone.css';

type Phone = Desktop['phone'];
type Firewall = Awaited<ReturnType<Phone['firewall']>>;

/** By then most phones have opened the link. */
const SOON = 25_000;

/** The code for the owner's phone. It is only good while this is on the screen. */
export function UsePhone({ phone }: { phone: Phone }) {
  const [firewall, setFirewall] = useState<Firewall | 'not known yet'>('not known yet');
  const [isReady, setReady] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let isOn = true;
    void phone.firewall().then((found) => {
      if (!isOn) return;
      setFirewall(found);
      setReady(found !== 'asks');
    });
    return () => void (isOn = false);
  }, [phone]);

  if (isReady) return <Code key={round} phone={phone} isBlocked={firewall === 'closed'} onAgain={() => setRound(round + 1)} />;
  if (firewall === 'not known yet') return null;
  // Windows only asks once. Whoever presses "Cancel" there has to look for the setting, so this comes first.
  return (
    <section>
      <p className="lead">Windows is about to ask if Glovebox may use your network. Press “Allow”, or your phone can’t reach this computer.</p>
      <div className="actions">
        <button type="button" className="button main" onClick={() => setReady(true)}>
          Show the code
        </button>
      </div>
    </section>
  );
}

function Code({ phone, isBlocked, onAgain }: { phone: Phone; isBlocked: boolean; onAgain: () => void }) {
  const [addresses, setAddresses] = useState<string[]>([]);
  const [which, setWhich] = useState(0);
  const [now, setNow] = useState<'waiting' | 'here' | 'over'>('waiting');
  const [help, setHelp] = useState<Firewall | 'not needed'>(isBlocked ? 'closed' : 'not needed');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let isOn = true;
    const timer = setTimeout(() => void phone.firewall().then((found) => isOn && setHelp(found)), SOON);
    const stops = [
      phone.onVisit(() => {
        clearTimeout(timer);
        setNow('here');
      }),
      phone.onClose(() => setNow('over')),
    ];
    phone.open().then(
      (found) => isOn && setAddresses(found),
      (error: unknown) => isOn && setProblem(error instanceof Error ? error.message : String(error)),
    );
    return () => {
      isOn = false;
      clearTimeout(timer);
      for (const stop of stops) stop();
      void phone.close();
    };
  }, [phone]);

  if (problem || now === 'over') {
    return (
      <section>
        <p role="alert">{problem || 'This code is no longer good. A code lasts for 15 minutes after the last photo.'}</p>
        <div className="actions">
          <button type="button" className="button main" onClick={onAgain}>
            {problem ? 'Try again' : 'Get a new code'}
          </button>
        </div>
      </section>
    );
  }
  const address = addresses[which];
  if (!address) return null;
  return (
    <section>
      {now === 'waiting' && <Squares address={address} />}
      <p className="lead" role="status">
        {now === 'here' ? 'Your phone is connected. Take the photos there, and they show up here.' : 'Point your phone’s camera at this code and tap the link. Then take a photo of each receipt.'}
      </p>
      {now === 'waiting' && (
        <>
          {help !== 'not needed' && <Help firewall={help} />}
          {help !== 'not needed' && addresses.length > 1 && (
            <div className="actions">
              <button type="button" className="quiet" onClick={() => setWhich((which + 1) % addresses.length)}>
                Try another code
              </button>
            </div>
          )}
          <p>Your phone has to be in the same Wi-Fi or home network as this computer.</p>
          <p className="soft">The photos go straight from your phone to this computer, so your phone may say “Not secure”. Only do this in a network you trust, not in a public Wi-Fi.</p>
        </>
      )}
      <p>Keep this page open until you’re done.</p>
    </section>
  );
}

/** Dark on white in dark mode too, because phones read nothing else reliably. */
function Squares({ address }: { address: string }) {
  if (!useLoaded(more)) return null;
  const { size, path } = qrCode(address);
  return (
    <svg className="phone-code" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="Code for your phone’s camera">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#15171a" d={path} />
    </svg>
  );
}

const OTHER_NETWORK = 'check that your phone isn’t in a guest network, and turn off its VPN if it has one.';

/** Nobody has come for a while. Windows doesn't say when it keeps a phone out. */
function Help({ firewall }: { firewall: Firewall }) {
  if (firewall === 'asks') return <p>Is Windows asking about Glovebox? Press “Allow” there. The question can be behind this window. If there is none, {OTHER_NETWORK}</p>;
  if (firewall === 'closed') {
    return (
      <>
        <p>Windows keeps your phone out. To let it in:</p>
        <ol className="steps">
          <li>In the Start menu, open “Windows Security”, then “Firewall & network protection”, then “Allow an app through firewall”.</li>
          <li>Press “Change settings”, find Glovebox, check every box in its row, and press “OK”.</li>
        </ol>
        <p className="soft">If somebody else takes care of this computer, only they can change that.</p>
      </>
    );
  }
  if (firewall === 'private only') {
    return (
      <>
        <p>Windows may take your home network for a public one and keep your phone out. If this is your own network:</p>
        <ol className="steps">
          <li>In the Windows settings, open “Network & internet”, then “Wi-Fi”, then the one you’re connected to. With a cable, open “Ethernet” instead.</li>
          <li>Choose “Private network”, and open the link on your phone again.</li>
        </ol>
      </>
    );
  }
  return <p>If the link doesn’t open, {OTHER_NETWORK}</p>;
}
