import { useMemo, useState } from 'react';

function measureTone(text: string) {
  const words = text.trim().match(/[\p{L}\p{N}'’-]+/gu) ?? [];
  const sentences = text.split(/[.!?]+/).map((sentence) => sentence.trim()).filter(Boolean);
  const letters = text.match(/[\p{L}]/gu) ?? [];
  const capitals = text.match(/[A-Z]/g) ?? [];
  const emoji = text.match(/\p{Extended_Pictographic}/gu) ?? [];
  const exclamations = text.match(/!/g) ?? [];
  return {
    words: words.length,
    avgSentence: sentences.length ? Math.round(words.length / sentences.length) : 0,
    caps: letters.length ? Math.round((capitals.length / letters.length) * 100) : 0,
    emoji: emoji.length,
    exclamations: exclamations.length,
  };
}

export function AmberCard() {
  const [draft, setDraft] = useState('');
  const tone = useMemo(() => measureTone(draft), [draft]);

  return (
    <section className="panel amber-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">AMBER · LOCAL TONE MIRROR</span>
          <h2>Sound like yourself.</h2>
          <p>A tiny style check, not a personality verdict.</p>
        </div>
        <div className="amber-mark" aria-hidden="true">A.</div>
      </div>
      <label className="field-label" htmlFor="tone-sample">Drop in a sentence to inspect (optional)</label>
      <textarea
        id="tone-sample"
        className="tone-input"
        rows={4}
        maxLength={2000}
        placeholder="No need to make it impressive. It is just a sentence."
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
      />
      <div className="tone-stats" aria-live="polite">
        <div><strong>{tone.avgSentence}</strong><span>words / sentence</span></div>
        <div><strong>{tone.emoji}</strong><span>emoji</span></div>
        <div><strong>{tone.exclamations}</strong><span>exclamation marks</span></div>
        <div><strong>{tone.caps}%</strong><span>uppercase letters</span></div>
      </div>
      <div className="privacy-note"><span aria-hidden="true">◉</span><span>Runs in this app. The text is not saved, sent to a model, or added to your profile.</span></div>
      {draft && <button className="text-button muted clear-draft" type="button" onClick={() => setDraft('')}>Clear the draft</button>}
    </section>
  );
}
