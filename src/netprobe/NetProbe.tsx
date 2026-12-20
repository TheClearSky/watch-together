import { useEffect, useState } from 'react';
import type { ProbeReport, Tone } from '@theclearsky/easy-peer-room';
import { runBurst, runProbe, STUN_SERVERS, verdictLines } from '@theclearsky/easy-peer-room';
import { Button, Field, Kicker, Title } from '../ui';

/**
 * The page `…/watch-together/?netprobe` (linked from the room's card). Measures
 * this network's NAT: that decides which way (IPv6, port prediction, many ports
 * at once) can link it directly to another strict network.
 */

const STORE_KEY = 'wt-netprobe-v1';
const MAX_STORED = 30;

function loadReports(): ProbeReport[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as ProbeReport[]) : [];
  } catch {
    return [];
  }
}

function saveReports(reports: ProbeReport[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(reports.slice(0, MAX_STORED)));
  } catch {
    // storage full or blocked: the report still shows and copies
  }
}

/** How a finding stands, in a word: never by colour alone. */
const TONE_WORD: Record<Tone, string> = { good: 'Good', warn: 'Careful', bad: 'In the way', info: 'To know' };

const BOX = 'border border-edge-dark bg-night2 p-4';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function summaryLine(r: ProbeReport): string {
  const kind = r.mapping.kind === 'strict' ? `strict / ${r.sequence.kind}` : r.mapping.kind;
  return `${kind}${r.ipv6 ? ' · IPv6' : ''}${r.burst ? ` · ${r.burst.got}/${r.burst.asked} ports` : ''}`;
}

function NetProbe() {
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [reports, setReports] = useState<ProbeReport[]>(loadReports);
  const [copied, setCopied] = useState<string | null>(null);
  const current = reports[0] ?? null;

  useEffect(() => {
    document.title = 'Network check — watch-together';
  }, []);

  const update = (next: ProbeReport[]) => {
    setReports(next);
    saveReports(next);
  };

  const flash = (what: string) => {
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };

  const run = async () => {
    setBusy(true);
    try {
      const report = await runProbe(label.trim() || 'unnamed network', setProgress);
      update([report, ...reports]);
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const burst = async (count: number) => {
    if (!current) return;
    const server = current.servers.find((s) => s.v4)?.url ?? STUN_SERVERS[0];
    setBusy(true);
    try {
      const result = await runBurst(count, server, setProgress);
      update([{ ...current, burst: result }, ...reports.slice(1)]);
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return (
    <main className='min-h-dvh bg-night px-4 py-8 text-t3 text-on-dark'>
      <div className='mx-auto flex max-w-2xl flex-col gap-7'>
        <header className='flex flex-col gap-2'>
          <a href={import.meta.env.BASE_URL} className='wt-act-dark self-start'>
            Back to watch-together
          </a>
          <Title as='h1' size='t5'>
            Network check
          </Title>
          <p className='text-muted'>
            Measures how this network hands out public ports. That decides how it can be linked directly to another
            network. It only talks to public STUN servers (Twilio, Google, Cloudflare). Real IP addresses are never stored;
            they show as ip1, ip2. Takes about 20 seconds.
          </p>
        </header>

        <section className={`flex flex-col gap-3 ${BOX}`}>
          <label className='flex flex-col gap-2'>
            Name this network
            <Field
              placeholder='Home wifi, mobile data, the café'
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className='flex flex-wrap items-center gap-3'>
            <Button variant='gold' disabled={busy} onClick={() => void run()}>
              {busy ? 'Checking…' : 'Run check'}
            </Button>
            <span role='status' className='text-muted'>
              {progress}
            </span>
          </div>
        </section>

        {current && (
          <section className='flex flex-col gap-3'>
            <div>
              <h2 className='text-t4 font-bold'>{current.label}</h2>
              <p className='text-t2 text-muted'>{new Date(current.at).toLocaleString()}</p>
            </div>
            {verdictLines(current).map((line) => (
              <div key={line.title} className={BOX}>
                <Kicker>{TONE_WORD[line.tone]}</Kicker>
                <p className='mt-2 font-bold'>{line.title}</p>
                <p className='text-muted'>{line.body}</p>
              </div>
            ))}

            <details className={BOX}>
              <summary className='cursor-pointer'>Numbers</summary>
              <ul className='mt-2 flex flex-col gap-1 break-words text-t2 text-muted'>
                {current.servers.map((s) => (
                  <li key={s.url}>
                    {s.url}: {s.alive ? `answered${s.v4 ? ' (IPv4)' : ''}${s.v6 ? ' (IPv6)' : ''}` : 'no answer'}
                  </li>
                ))}
                <li>
                  Port change between servers on one socket: {current.mapping.crossDeltas.length ? current.mapping.crossDeltas.join(', ') : 'none'}
                </li>
                <li>
                  Ports in opening order: {current.raw.sequence.map((c) => c.port).join(', ') || 'none'}
                </li>
                <li>
                  Steps: {current.sequence.deltas.join(', ') || 'none'} (range {current.sequence.min}–{current.sequence.max})
                </li>
                {current.burst && (
                  <li>
                    Burst: {current.burst.got}/{current.burst.asked} in {current.burst.ms} ms, {current.burst.uniquePorts} unique, pattern{' '}
                    {current.burst.pattern.kind}, range {current.burst.pattern.min}–{current.burst.pattern.max}
                  </li>
                )}
              </ul>
            </details>

            <div className={`flex flex-col gap-3 ${BOX}`}>
              <p>
                Port capacity test (optional): how many public ports this browser and network will hold at once. To link
                two strict networks, one of them has to hold about 256.
              </p>
              <div className='flex flex-wrap gap-2'>
                {[64, 128, 256].map((n) => (
                  <Button key={n} variant='dark' disabled={busy} onClick={() => void burst(n)}>
                    Open {n}
                  </Button>
                ))}
              </div>
            </div>

            <div className='flex flex-wrap gap-2'>
              <Button
                variant='dark'
                onClick={() => void copyText(JSON.stringify(current, null, 2)).then((ok) => ok && flash('this'))}
              >
                {copied === 'this' ? 'Copied' : 'Copy this report'}
              </Button>
            </div>
          </section>
        )}

        {reports.length > 0 && (
          <section className='flex flex-col gap-2'>
            <h2 className='text-t4 font-bold'>All checks on this device</h2>
            <ul className='flex flex-col gap-1 text-muted'>
              {reports.map((r) => (
                <li key={r.at}>
                  <strong className='text-on-dark'>{r.label}</strong> — {summaryLine(r)}{' '}
                  <span className='text-t2'>({new Date(r.at).toLocaleString()})</span>
                </li>
              ))}
            </ul>
            <div className='flex flex-wrap gap-2'>
              <Button
                variant='dark'
                onClick={() => void copyText(JSON.stringify(reports, null, 2)).then((ok) => ok && flash('all'))}
              >
                {copied === 'all' ? 'Copied' : 'Copy all reports'}
              </Button>
              <Button variant='act-dark' disabled={busy} onClick={() => update([])}>
                Clear
              </Button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export { NetProbe };
