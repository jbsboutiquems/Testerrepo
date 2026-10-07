import { useState, type FormEvent } from 'react';
import { FAMILIAR_BY_ID } from '../buddy';
import type { LocalSuggestion, RegionId } from '../types';

interface FamiliarBallotProps {
  regionId: RegionId;
  suggestions: LocalSuggestion[];
  onChange: (suggestions: LocalSuggestion[]) => void;
}

export function FamiliarBallot({ regionId, suggestions, onChange }: FamiliarBallotProps) {
  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState('');
  const [error, setError] = useState('');
  const region = FAMILIAR_BY_ID[regionId];
  const localIdeas = suggestions.filter((suggestion) => suggestion.regionId === regionId)
    .sort((left, right) => right.votes - left.votes || left.createdAt - right.createdAt);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanArchetype = archetype.trim();
    if (!cleanName || !cleanArchetype) {
      setError('Give the creature a name and one sentence of nonsense.');
      return;
    }
    if (localIdeas.length >= 30) {
      setError('This local ballot has reached its 30-idea limit.');
      return;
    }
    const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    onChange([
      ...suggestions,
      { id, name: cleanName.slice(0, 40), archetype: cleanArchetype.slice(0, 140), regionId, votes: 1, voted: true, createdAt: Date.now() },
    ]);
    setName('');
    setArchetype('');
    setError('');
  }

  function toggleVote(id: string) {
    onChange(suggestions.map((suggestion) => {
      if (suggestion.id !== id) return suggestion;
      const voted = !suggestion.voted;
      return { ...suggestion, voted, votes: Math.max(0, suggestion.votes + (voted ? 1 : -1)) };
    }));
  }

  return (
    <section className="panel ballot-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">NEIGHBORHOOD MENACE COMMITTEE</span>
          <h2>Pitch a regional Familiar.</h2>
          <p>Current map pin: <strong>{region.city}</strong>. Ideas and votes live on this device.</p>
        </div>
        <span className="ballot-number">01<br /><small>DEVICE</small></span>
      </div>
      <form className="suggestion-form" onSubmit={submit}>
        <label className="field-label" htmlFor="familiar-name">Creature name</label>
        <input id="familiar-name" value={name} maxLength={40} onChange={(event) => setName(event.currentTarget.value)} placeholder="e.g. The Mosquito Mayor" required />
        <label className="field-label" htmlFor="familiar-archetype">What does it do?</label>
        <textarea id="familiar-archetype" value={archetype} maxLength={140} rows={2} onChange={(event) => setArchetype(event.currentTarget.value)} placeholder="One sentence. Absolutely no brand strategy." required />
        {error && <p className="field-error" role="alert">{error}</p>}
        <button className="button button-dark" type="submit">Add to this device’s ballot <span aria-hidden="true">↗</span></button>
      </form>
      <div className="ballot-list">
        <div className="list-heading"><strong>Local pitches</strong><span>{localIdeas.length} / 30</span></div>
        {localIdeas.length === 0 ? (
          <div className="empty-state"><span aria-hidden="true">✳</span><strong>No creatures in the swamp yet.</strong><p>Be the first to leave a suspicious footprint.</p></div>
        ) : localIdeas.map((idea) => (
          <article className="idea-card" key={idea.id}>
            <div><strong>{idea.name}</strong><p>{idea.archetype}</p></div>
            <button className={`vote-button${idea.voted ? ' is-voted' : ''}`} type="button" onClick={() => toggleVote(idea.id)} aria-label={`${idea.voted ? 'Remove vote from' : 'Vote for'} ${idea.name}`} aria-pressed={idea.voted}>
              <span aria-hidden="true">↑</span>{idea.votes}
            </button>
          </article>
        ))}
      </div>
      <div className="milestone-note">
        <div className="milestone-track"><span style={{ width: `${Math.min(100, Math.max(0, (localIdeas[0]?.votes ?? 0)))}%` }} /></div>
        <p><strong>100 votes = review, not a robot merge.</strong> Device-local votes cannot represent a countrywide poll; reaching the marker never writes to Git or a server.</p>
      </div>
    </section>
  );
}
