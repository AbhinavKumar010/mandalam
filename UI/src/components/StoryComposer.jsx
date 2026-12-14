import React, { useCallback, useRef, useState } from 'react';
import { Eraser, Film, Type, X } from 'lucide-react';
import GifPicker from './GifPicker';
import { processImageFile } from '../utils/mediaEditor';
import './StoryComposer.css';

const stickers = ['❤️', '✨', '🔥', '🎉', '😍', '🌟'];

const imageFromFile = (file) => new Promise((resolve, reject) => {
  const image = new Image();
  const url = URL.createObjectURL(file);
  image.onload = () => {
    URL.revokeObjectURL(url);
    resolve(image);
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error('Could not prepare the story image.'));
  };
  image.src = url;
});

const wrapText = (context, text, maxWidth) => {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines;
};

export default function StoryComposer({ file, onSave, onClose }) {
  const [text, setText] = useState('');
  const [sticker, setSticker] = useState('');
  const [gif, setGif] = useState(null);
  const [musicTrack, setMusicTrack] = useState('');
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  const canvasRef = useRef(null);
  const previewUrlRef = useRef(null);
  const drawingRef = useRef(false);

  const attachPreview = useCallback((image) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = image ? URL.createObjectURL(file) : null;
    if (image) image.src = previewUrlRef.current;
  }, [file]);

  const getCanvasPoint = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const point = getCanvasPoint(event);
    const context = canvas.getContext('2d');
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.strokeStyle = '#ffffff';
    context.lineWidth = 10;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.shadowColor = '#00000080';
    context.shadowBlur = 4;
  };

  const continueDrawing = (event) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const point = getCanvasPoint(event);
    const context = canvasRef.current.getContext('2d');
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const stopDrawing = () => {
    drawingRef.current = false;
  };

  const clearDrawing = () => {
    const canvas = canvasRef.current;
    canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const publishStory = async () => {
    setSaving(true);
    setError('');
    let preparedFile;
    let processedUrl;
    try {
      preparedFile = await processImageFile(file, {
        rotation: 0,
        flip: false,
        aspectRatio: '9:16',
        filter: 'none',
        brightness: 100,
        contrast: 100,
      });
      processedUrl = URL.createObjectURL(preparedFile);
      const base = await imageFromFile(preparedFile);
      const canvas = document.createElement('canvas');
      canvas.width = base.width;
      canvas.height = base.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Story editing is not supported by this browser.');

      context.drawImage(base, 0, 0, canvas.width, canvas.height);
      if (canvasRef.current) {
        context.drawImage(canvasRef.current, 0, 0, canvas.width, canvas.height);
      }

      if (text.trim()) {
        const fontSize = Math.round(canvas.width * 0.065);
        context.font = `700 ${fontSize}px sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.lineWidth = Math.max(4, Math.round(fontSize * 0.12));
        context.strokeStyle = '#000000aa';
        context.fillStyle = '#ffffff';
        context.shadowColor = '#00000099';
        context.shadowBlur = 12;
        const lines = wrapText(context, text.trim(), canvas.width - 64).slice(0, 4);
        const lineHeight = fontSize * 1.2;
        const startY = canvas.height * 0.78 - ((lines.length - 1) * lineHeight) / 2;
        lines.forEach((line, index) => {
          const y = startY + index * lineHeight;
          context.strokeText(line, canvas.width / 2, y);
          context.fillText(line, canvas.width / 2, y);
        });
      }

      if (sticker) {
        context.font = `${Math.round(canvas.width * 0.16)}px sans-serif`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(sticker, canvas.width / 2, canvas.height * 0.25);
      }

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('Could not export the edited story.'));
        }, 'image/jpeg', 0.92);
      });
      const editedFile = new File([blob], file.name.replace(/\.[^.]+$/, '-story.jpg'), { type: 'image/jpeg' });
      await onSave(editedFile, gif?.url || '', musicTrack);
      onClose();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Could not create this story.');
    } finally {
      if (processedUrl) URL.revokeObjectURL(processedUrl);
      setSaving(false);
    }
  };

  return (
    <div className="story-editor__backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="story-editor" role="dialog" aria-modal="true" aria-labelledby="story-editor-title">
        <header className="story-editor__header">
          <h2 id="story-editor-title">Edit your Story</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close Story editor"><X size={20} /></button>
        </header>
        <div className="story-editor__stage">
          <img ref={attachPreview} alt="Story preview" />
          <canvas
            ref={canvasRef}
            width="540"
            height="960"
            aria-label="Draw on your Story"
            onPointerDown={startDrawing}
            onPointerMove={continueDrawing}
            onPointerUp={stopDrawing}
            onPointerCancel={stopDrawing}
          />
          {text && <span className="story-editor__text">{text}</span>}
          {sticker && <span className="story-editor__sticker">{sticker}</span>}
          {gif && <img className="story-editor__gif" src={gif.url} alt={gif.title} />}
          <span className="story-editor__draw-hint">Draw on the photo</span>
        </div>
        <div className="story-editor__controls">
          <details
            className="story-editor__customize"
            open={customizeOpen}
            onToggle={(event) => setCustomizeOpen(event.currentTarget.open)}
          >
            <summary>Customize (optional)</summary>
            <label className="story-editor__text-input">
              <Type size={16} />
              <input value={text} onChange={(event) => setText(event.target.value)} maxLength={120} placeholder="Add text" />
            </label>
            <div className="story-editor__tools">
              <button type="button" onClick={() => setGifPickerOpen(true)}><Film size={16} /> GIF</button>
              <button type="button" onClick={clearDrawing}><Eraser size={16} /> Clear drawing</button>
            </div>
            <label className="story-editor__music">
              Background music
              <select value={musicTrack} onChange={(event) => setMusicTrack(event.target.value)}>
                <option value="">No music</option>
                <option value="calm">Calm — soft tones</option>
                <option value="dreamy">Dreamy — ambient tones</option>
                <option value="upbeat">Upbeat — bright tones</option>
              </select>
              <span>Original, synthesized loops created in the app.</span>
            </label>
            <div className="story-editor__stickers" aria-label="Choose a sticker">
              {stickers.map((item) => (
                <button key={item} type="button" aria-pressed={sticker === item} onClick={() => setSticker(sticker === item ? '' : item)}>
                  {item}
                </button>
              ))}
            </div>
            {gif && <button type="button" className="story-editor__remove-gif" onClick={() => setGif(null)}>Remove GIF</button>}
          </details>
          {error && <p className="story-editor__error" role="alert">{error}</p>}
          <button type="button" className="story-editor__share" disabled={saving} onClick={publishStory}>
            {saving ? 'Sharing…' : 'Share to Story'}
          </button>
        </div>
      </section>
      {gifPickerOpen && (
        <GifPicker
          onSelect={(selectedGif) => {
            setGif(selectedGif);
            setGifPickerOpen(false);
          }}
          onClose={() => setGifPickerOpen(false)}
        />
      )}
    </div>
  );
}
