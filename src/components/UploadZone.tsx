import { useRef, useState } from 'react';
import type { DragEvent, ChangeEvent } from 'react';
import { prepareImage, prepareSample } from '../core/image.ts';
import type { PreparedImage } from '../core/image.ts';
import { SAMPLE_PHOTOS } from '../data/samples.ts';

interface Props {
  onImage: (img: PreparedImage, label: string) => void;
  disabled: boolean;
}

export default function UploadZone({ onImage, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file || disabled || busy) return;
    setError(null);
    setBusy(true);
    try {
      const prepared = await prepareImage(file);
      onImage(prepared, file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that image.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSample(file: string) {
    if (disabled || busy) return;
    setError(null);
    setBusy(true);
    try {
      const prepared = await prepareSample(`/samples/${file}`, file);
      onImage(prepared, file);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the sample photo.');
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    void handleFile(e.dataTransfer.files?.[0]);
  }

  function onInput(e: ChangeEvent<HTMLInputElement>) {
    void handleFile(e.target.files?.[0]);
    e.target.value = '';
  }

  return (
    <section className="card" aria-label="Upload a leaf photo">
      <div
        className={`dropzone${dragOver ? ' drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
      >
        <div className="dropzone-icon" aria-hidden="true">
          🌿
        </div>
        <p className="dropzone-title">
          {busy ? 'Preparing photo…' : 'Drop a leaf photo here, or click to choose one'}
        </p>
        <p className="dropzone-sub">JPG, PNG, WebP — or HEIC (converted in your browser). Max 7 MB.</p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.heic,.heif"
          onChange={onInput}
          disabled={disabled || busy}
          hidden
        />
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <h3 className="gallery-title">Try a sample — one click, no photo needed</h3>
      <div className="gallery">
        {SAMPLE_PHOTOS.map((s) => (
          <figure className="sample" key={s.id}>
            <button
              type="button"
              className="sample-btn"
              disabled={disabled || busy}
              onClick={() => void handleSample(s.file)}
              aria-label={`Diagnose sample: ${s.title}`}
            >
              <img src={`/samples/${s.file}`} alt={s.caption} loading="lazy" />
              <figcaption>
                <strong>{s.title}</strong>
                <span>{s.caption}</span>
              </figcaption>
            </button>
            <p className="attribution">
              Photo: {s.author},{' '}
              <a href={s.sourceUrl} target="_blank" rel="noreferrer">
                source
              </a>
              {' · '}
              <a href={s.licenseUrl} target="_blank" rel="noreferrer">
                {s.license}
              </a>
            </p>
          </figure>
        ))}
      </div>
      <p className="fine-print">
        Sample photos are real field/lab photographs, freely licensed. Full credits:{' '}
        <a href="/samples/SOURCES.md" target="_blank" rel="noreferrer">
          SOURCES.md
        </a>
      </p>
    </section>
  );
}
