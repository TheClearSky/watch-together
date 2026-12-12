import { useEffect, useState } from 'react';
import type { ProbeReport, Tone } from '../nat/analyze';
import { verdictLines } from '../nat/analyze';
import { runBurst, runProbe, STUN_SERVERS } from '../nat/probe';

/**
 * Hidden page: `…/watch-together/?netprobe`. Measures this network's NAT so we
 * know which serverless trick (birthday spray, port prediction, IPv6) can link
 * two strict networks. Run it on every network that matters, then "Copy all".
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

const TONE_CLASS: Record<Tone, string> = {
  good: 'border-status-completed/50 bg-status-completed/10',
  warn: 'border-status-warning/50 bg-status-warning/10',
  bad: 'border-status-errored/50 bg-status-errored/10',
  info: 'border-secondary-dark-gray bg-secondary-black',
};
const TONE_ICON: Record<Tone, string> = { good: '✅', warn: '⚠️', bad: '⛔', info: 'ℹ️' };

const BUTTON =
  'rounded-md border border-secondary-dark-gray px-3 py-2 text-[14px] hover:bg-primary-dark-gray disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY = 'rounded-md bg-accent px-4 py-2 text-[15px] font-semibold text-primary-black disabled:opacity-50';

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
    <main className='min-h-dvh bg-primary-black px-4 py-6 text-primary-white'>
      <div className='mx-auto flex max-w-2xl flex-col gap-5'>
        <header className='flex flex-col gap-2'>
          <a href={import.meta.env.BASE_URL} className='text-[13px] text-primary-light-gray hover:text-accent'>
            ← back to watch-together
          </a>
          <h1 className='text-[24px] font-semibold'>Network check</h1>
          <p className='text-[14px] text-primary-light-gray'>
            Measures how this network hands out public ports, so we know which trick can link it directly to another
            network. It only talks to public STUN servers (Twilio, Google, Cloudflare). Real IP addresses are never stored;
            they show as ip1, ip2. Takes about 20 seconds.
          </p>
        </header>

        <section className='flex flex-col gap-3 rounded-lg border border-secondary-dark-gray bg-secondary-black p-4'>
          <label className='flex flex-col gap-1 text-[14px]'>
            Name this network
            <input
              className='rounded-md border border-secondary-dark-gray bg-primary-black px-3 py-2 text-[15px] text-primary-white'
              placeholder='e.g. Jio mobile data, cafe wifi, home wifi'
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className='flex flex-wrap items-center gap-3'>
            <button type='button' className={PRIMARY} disabled={busy} onClick={() => void run()}>
              {busy ? 'Checking…' : 'Run check'}
            </button>
            {progress && <span className='text-[13px] text-primary-light-gray'>{progress}</span>}
          </div>
        </section>

        {current && (
          <section className='flex flex-col gap-3'>
            <h2 className='text-[18px] font-semibold'>
              {current.label} <span className='text-[13px] font-normal text-primary-light-gray'>{new Date(current.at).toLocaleString()}</span>
            </h2>
            {verdictLines(current).map((line) => (
              <div key={line.title} className={`rounded-lg border p-3 ${TONE_CLASS[line.tone]}`}>
                <p className='font-semibold'>
                  {TONE_ICON[line.tone]} {line.title}
                </p>
                <p className='text-[14px] text-primary-light-gray'>{line.body}</p>
              </div>
            ))}

            <details className='rounded-lg border border-secondary-dark-gray bg-secondary-black p-3 text-[13px]'>
              <summary className='cursor-pointer'>Numbers</summary>
              <ul className='mt-2 flex flex-col gap-1 text-primary-light-gray'>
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

            <div className='flex flex-col gap-2 rounded-lg border border-secondary-dark-gray bg-secondary-black p-3'>
              <p className='text-[14px]'>
                Port capacity test (optional): how many public ports this browser and network will hold at once. The
                birthday trick needs about 256 on the strict side.
              </p>
              <div className='flex flex-wrap gap-2'>
                {[64, 128, 256].map((n) => (
                  <button key={n} type='button' className={BUTTON} disabled={busy} onClick={() => void burst(n)}>
                    Open {n}
                  </button>
                ))}
              </div>
            </div>

            <div className='flex flex-wrap gap-2'>
              <button
                type='button'
                className={BUTTON}
                onClick={() => void copyText(JSON.stringify(current, null, 2)).then((ok) => ok && flash('this'))}
              >
                {copied === 'this' ? 'Copied ✓' : 'Copy this report'}
              </button>
            </div>
          </section>
        )}

        {reports.length > 0 && (
          <section className='flex flex-col gap-2'>
            <h2 className='text-[16px] font-semibold'>All checks on this device</h2>
            <ul className='flex flex-col gap-1 text-[14px] text-primary-light-gray'>
              {reports.map((r) => (
                <li key={r.at}>
                  <strong className='text-primary-white'>{r.label}</strong> — {summaryLine(r)}{' '}
                  <span className='text-[12px]'>({new Date(r.at).toLocaleString()})</span>
                </li>
              ))}
            </ul>
            <div className='flex flex-wrap gap-2'>
              <button
                type='button'
                className={BUTTON}
                onClick={() => void copyText(JSON.stringify(reports, null, 2)).then((ok) => ok && flash('all'))}
              >
                {copied === 'all' ? 'Copied ✓' : 'Copy all reports'}
              </button>
              <button type='button' className={BUTTON} disabled={busy} onClick={() => update([])}>
                Clear
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export { NetProbe };
