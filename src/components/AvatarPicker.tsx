import { useRef, useState } from 'react';

interface AvatarPickerProps {
  value: string | null;
  onChange: (value: string | null) => void;
}

export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');

  async function handleFile(file?: File) {
    setError('');
    if (!file) return;
    let bitmap: ImageBitmap | undefined;
    try {
      const type = file.type.toLowerCase();
      if (!type.startsWith('image/') || type.includes('svg')) {
        setError('Choose a supported raster image file.');
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        setError('That file is over 8 MB. Pick a smaller photo.');
        return;
      }

      bitmap = await createImageBitmap(file);
      const side = 512;
      const scale = Math.min(side / bitmap.width, side / bitmap.height, 1);
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image canvas is unavailable.');
      context.drawImage(bitmap, 0, 0, width, height);
      onChange(canvas.toDataURL('image/webp', 0.82));
    } catch {
      setError('Could not read that image. Try another file.');
    } finally {
      bitmap?.close();
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="avatar-picker">
      <button className="avatar-preview" type="button" onClick={() => inputRef.current?.click()} aria-label="Choose your profile photo">
        {value ? <img src={value} alt="Your local profile avatar" /> : <span aria-hidden="true">YOU</span>}
        <span className="avatar-edit">＋</span>
      </button>
      <div className="avatar-copy">
        <strong>Your avatar</strong>
        <span>Your face, not your Familiar. Kept on this device.</span>
        <div className="inline-actions">
          <button className="text-button" type="button" onClick={() => inputRef.current?.click()}>Choose photo</button>
          {value && <button className="text-button muted" type="button" onClick={() => onChange(null)}>Remove</button>}
        </div>
        {error && <small className="field-error" role="alert">{error}</small>}
      </div>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        onChange={(event) => void handleFile(event.currentTarget.files?.[0])}
        aria-label="Upload a profile photo"
      />
    </div>
  );
}
