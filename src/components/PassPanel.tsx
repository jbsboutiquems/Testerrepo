import { useRef, useState } from 'react';
import jsQR from 'jsqr';
import { FAMILIARS } from '../buddy';
import { TICKET_PUBLIC_KEY } from '../config';
import { SEVEN_DAYS_MS, verifyTicketPass } from '../game/ticketPass';
import type { LocalPass, RegionId } from '../types';

interface PassPanelProps {
  onPass: (pass: LocalPass) => void;
}

export function PassPanel({ onPass }: PassPanelProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [regionId, setRegionId] = useState<RegionId>('kosciusko');
  const [rawPass, setRawPass] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [working, setWorking] = useState(false);

  async function verify(raw: string) {
    setWorking(true);
    setMessage('');
    try {
      const result = await verifyTicketPass(raw, TICKET_PUBLIC_KEY);
      setError(!result.ok);
      if (result.ok) {
        onPass(result.pass);
        setMessage('Signature verified. Your seven-day road pass is active on this device.');
      } else {
        setMessage(result.reason);
      }
    } catch {
      setError(true);
      setMessage('The pass could not be verified in this browser.');
    } finally {
      setWorking(false);
    }
  }

  async function scanImage(file?: File) {
    if (!file) return;
    setWorking(true);
    setError(false);
    setMessage('Reading the QR image on this device…');
    let bitmap: ImageBitmap | undefined;
    try {
      if (file.type.toLowerCase().includes('svg')) throw new Error('Choose a raster image.');
      bitmap = await createImageBitmap(file);
      const maxSide = 1800;
      const scale = Math.min(maxSide / Math.max(bitmap.width, bitmap.height), 1);
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Image reader is unavailable.');
      context.drawImage(bitmap, 0, 0, width, height);
      const image = context.getImageData(0, 0, width, height);
      const decoded = jsQR(image.data, width, height, { inversionAttempts: 'attemptBoth' });
      if (!decoded) {
        setError(true);
        setMessage('No readable QR code found. Try a sharper image or paste the signed pass JSON.');
        setWorking(false);
        return;
      }
      setRawPass(decoded.data);
      setWorking(false);
      await verify(decoded.data);
    } catch {
      setError(true);
      setMessage('Could not read that image. Try another photo or paste the pass JSON.');
      setWorking(false);
    } finally {
      bitmap?.close();
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function previewPass() {
    const now = Date.now();
    onPass({ regionId, issuedAt: now, expiresAt: now + SEVEN_DAYS_MS, source: 'preview' });
    setError(false);
    setMessage('Preview pass active for seven days on this device. It is a test switch, not a verified ticket.');
  }

  return (
    <section className="panel pass-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">OFFLINE ROAD PASS</span>
          <h2>Borrow a city for a week.</h2>
          <p>No purchase, account, or network call in this prototype.</p>
        </div>
        <span className="pass-icon" aria-hidden="true">⌁</span>
      </div>
      <div className="pass-preview-row">
        <label className="field-label" htmlFor="pass-region">Pass destination</label>
        <select id="pass-region" value={regionId} onChange={(event) => setRegionId(event.currentTarget.value as RegionId)}>
          {FAMILIARS.map((region) => <option key={region.id} value={region.id}>{region.city} · {region.creature}</option>)}
        </select>
      </div>
      <button className="button button-lime full-button" type="button" onClick={previewPass}>Try a seven-day preview <span aria-hidden="true">↗</span></button>
      <button className="button button-outline full-button scan-button" type="button" onClick={() => fileInput.current?.click()} disabled={working}>
        {working ? 'Reading locally…' : 'Scan ticket QR from camera or photo'}
      </button>
      <input ref={fileInput} className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => void scanImage(event.currentTarget.files?.[0])} aria-label="Choose or capture a ticket QR image" />
      <details className="signed-pass-details">
        <summary>Paste signed pass JSON instead</summary>
        <p>QR contents must be the signed JSON pass. Verification uses this app’s public key; no private signing key belongs here.</p>
        <textarea className="pass-code" rows={5} value={rawPass} onChange={(event) => setRawPass(event.currentTarget.value)} placeholder={'{ "payload": { ... }, "signature": "..." }'} />
        <button className="button button-outline" type="button" onClick={() => void verify(rawPass)} disabled={!rawPass.trim() || working}>
          {working ? 'Checking signature…' : 'Verify pass locally'}
        </button>
      </details>
      {message && <p className={`pass-message${error ? ' error' : ''}`} role="status">{message}</p>}
    </section>
  );
}
