import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Film, Type, X } from 'lucide-react';
import GifPicker from './GifPicker';
import { resolveMediaUrl } from '../api/mediaUrl';
import { processImageFile } from '../utils/mediaEditor';
import './StoryComposer.css';

const stickers = ['❤️', '✨', '🔥', '🎉', '😍', '🌟'];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distanceBetween = (first, second) => Math.hypot(
  first.x - second.x,
  first.y - second.y,
);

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

export default function StoryComposer({ file, story, onSave, onClose }) {
  const [replacementFile, setReplacementFile] = useState(file || null);
  const [previewUrl, setPreviewUrl] = useState(() => (
    story?.imageUrl ? resolveMediaUrl(story.imageUrl) : ''
  ));
  const [text, setText] = useState(() => story?.text || '');
  const [sticker, setSticker] = useState('');
  const [stickerTransform, setStickerTransform] = useState({ x: 50, y: 25, scale: 1 });
  const [gif, setGif] = useState(() => (
    story?.gifUrl ? { url: story.gifUrl, title: 'Story GIF' } : null
  ));
  const [gifTransform, setGifTransform] = useState(() => ({
    x: story?.gifX ?? 50,
    y: story?.gifY ?? 50,
    scale: story?.gifScale ?? 1,
  }));
  const [musicTrack, setMusicTrack] = useState(() => story?.musicTrack || '');
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(() => (
    Boolean(story) || window.matchMedia('(max-width: 700px)').matches
  ));
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const stageRef = useRef(null);
  const overlayPointersRef = useRef(new Map());
  const overlayGestureRef = useRef(null);
  const overlayTransformsRef = useRef({
    sticker: { x: 50, y: 25, scale: 1 },
    gif: {
      x: story?.gifX ?? 50,
      y: story?.gifY ?? 50,
      scale: story?.gifScale ?? 1,
    },
  });

  const updateOverlayTransform = (type, transform) => {
    const boundedTransform = {
      x: clamp(transform.x, 0, 100),
      y: clamp(transform.y, 0, 100),
      scale: clamp(transform.scale, 0.5, 3),
    };
    overlayTransformsRef.current[type] = boundedTransform;
    if (type === 'sticker') setStickerTransform(boundedTransform);
    else setGifTransform(boundedTransform);
  };

  const handleOverlayPointerDown = (type, event) => {
    if (overlayGestureRef.current && overlayGestureRef.current.type !== type) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    overlayPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const pointers = Array.from(overlayPointersRef.current.values());
    const transform = overlayTransformsRef.current[type];
    if (pointers.length === 1) {
      overlayGestureRef.current = {
        type,
        mode: 'drag',
        startPoint: pointers[0],
        startTransform: transform,
      };
    } else if (pointers.length === 2) {
      overlayGestureRef.current = {
        type,
        mode: 'pinch',
        startCenter: {
          x: (pointers[0].x + pointers[1].x) / 2,
          y: (pointers[0].y + pointers[1].y) / 2,
        },
        startDistance: distanceBetween(pointers[0], pointers[1]),
        startTransform: transform,
      };
    }
  };

  const handleOverlayPointerMove = (event) => {
    if (!overlayPointersRef.current.has(event.pointerId)) return;
    overlayPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = overlayGestureRef.current;
    const stage = stageRef.current;
    if (!gesture || !stage) return;

    const bounds = stage.getBoundingClientRect();
    const pointers = Array.from(overlayPointersRef.current.values());
    let transform;
    if (gesture.mode === 'pinch' && pointers.length >= 2) {
      const center = {
        x: (pointers[0].x + pointers[1].x) / 2,
        y: (pointers[0].y + pointers[1].y) / 2,
      };
      transform = {
        x: gesture.startTransform.x + ((center.x - gesture.startCenter.x) / bounds.width) * 100,
        y: gesture.startTransform.y + ((center.y - gesture.startCenter.y) / bounds.height) * 100,
        scale: gesture.startTransform.scale * (
          distanceBetween(pointers[0], pointers[1]) / Math.max(gesture.startDistance, 1)
        ),
      };
    } else if (gesture.mode === 'drag' && pointers.length === 1) {
      transform = {
        x: gesture.startTransform.x + ((pointers[0].x - gesture.startPoint.x) / bounds.width) * 100,
        y: gesture.startTransform.y + ((pointers[0].y - gesture.startPoint.y) / bounds.height) * 100,
        scale: gesture.startTransform.scale,
      };
    }
    if (transform) updateOverlayTransform(gesture.type, transform);
  };

  const handleOverlayPointerEnd = (event) => {
    overlayPointersRef.current.delete(event.pointerId);
    const gesture = overlayGestureRef.current;
    const remainingPointer = Array.from(overlayPointersRef.current.values())[0];
    if (gesture && remainingPointer) {
      overlayGestureRef.current = {
        type: gesture.type,
        mode: 'drag',
        startPoint: remainingPointer,
        startTransform: overlayTransformsRef.current[gesture.type],
      };
    } else {
      overlayGestureRef.current = null;
    }
  };

  useEffect(() => {
    if (!replacementFile) {
      setPreviewUrl(story?.imageUrl ? resolveMediaUrl(story.imageUrl) : '');
      return undefined;
    }

    const url = URL.createObjectURL(replacementFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [replacementFile, story?.imageUrl]);

  const handleReplacementChange = (event) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(selectedFile.type) ||
      selectedFile.size > 10 * 1024 * 1024
    ) {
      setError('Choose a JPG, PNG, or WebP image up to 10 MB.');
      return;
    }
    setError('');
    setReplacementFile(selectedFile);
  };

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

  const canEditImage = !story || Boolean(replacementFile);

  const publishStory = async () => {
    setSaving(true);
    setError('');
    let processedUrl;
    try {
      let editedFile = null;
      if (replacementFile) {
        const preparedFile = await processImageFile(replacementFile, {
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
        if (sticker) {
          context.font = `${Math.round(canvas.width * 0.16 * stickerTransform.scale)}px sans-serif`;
          context.textAlign = 'center';
          context.textBaseline = 'middle';
          context.fillText(
            sticker,
            canvas.width * stickerTransform.x / 100,
            canvas.height * stickerTransform.y / 100,
          );
        }

        const blob = await new Promise((resolve, reject) => {
          canvas.toBlob((result) => {
            if (result) resolve(result);
            else reject(new Error('Could not export the edited story.'));
          }, 'image/jpeg', 0.92);
        });
        editedFile = new File(
          [blob],
          replacementFile.name.replace(/\.[^.]+$/, '-story.jpg'),
          { type: 'image/jpeg' }
        );
      }

      await onSave(editedFile, gif?.url || '', musicTrack, text.trim(), story?._id, gifTransform);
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
          <h2 id="story-editor-title">{story ? 'Edit your Story' : 'Create your Story'}</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Close Story editor"><X size={20} /></button>
        </header>
        <div className="story-editor__stage" ref={stageRef}>
          {previewUrl && <img src={previewUrl} alt="Story preview" />}
          {canEditImage && (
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
          )}
          {text && <span className="story-editor__text">{text}</span>}
          {sticker && (
            <span
              className="story-editor__sticker"
              style={{
                left: `${stickerTransform.x}%`,
                top: `${stickerTransform.y}%`,
                transform: `translate(-50%, -50%) scale(${stickerTransform.scale})`,
              }}
              onPointerDown={(event) => handleOverlayPointerDown('sticker', event)}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerEnd}
              onPointerCancel={handleOverlayPointerEnd}
            >
              {sticker}
            </span>
          )}
          {gif && (
            <img
              className="story-editor__gif"
              src={gif.url}
              alt={gif.title}
              style={{
                left: `${gifTransform.x}%`,
                top: `${gifTransform.y}%`,
                transform: `translate(-50%, -50%) scale(${gifTransform.scale})`,
              }}
              onPointerDown={(event) => handleOverlayPointerDown('gif', event)}
              onPointerMove={handleOverlayPointerMove}
              onPointerUp={handleOverlayPointerEnd}
              onPointerCancel={handleOverlayPointerEnd}
            />
          )}
          {canEditImage && (
            <span className="story-editor__draw-hint">
              Draw on the photo. Drag GIFs or emoji; pinch to resize.
            </span>
          )}
        </div>
        <div className="story-editor__controls">
          {story && (
            <div className="story-editor__replace-image">
              <span>Replace image</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleReplacementChange} />
              {replacementFile && (
                <button
                  type="button"
                  onClick={() => {
                    setReplacementFile(null);
                    setSticker('');
                    setStickerTransform({ x: 50, y: 25, scale: 1 });
                    clearDrawing();
                  }}
                >
                  Keep current image
                </button>
              )}
            </div>
          )}
          {story && !replacementFile && (
            <p className="story-editor__edit-note">
              Text already part of an older image can only be removed by replacing the image.
            </p>
          )}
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
              {canEditImage && (
                <button type="button" onClick={clearDrawing}><Eraser size={16} /> Clear drawing</button>
              )}
            </div>
            <label className="story-editor__music">
              Background music
              <select value={musicTrack} onChange={(event) => setMusicTrack(event.target.value)}>
                <option value="">No music</option>
                <option value="calm">Calm — soft tones</option>
                <option value="dreamy">Dreamy — ambient tones</option>
                <option value="upbeat">Upbeat — bright tones</option>
                <option value="lofi">Lo-fi — mellow beats</option>
                <option value="sunset">Sunset — warm tones</option>
                <option value="focus">Focus — gentle pulse</option>
                <option value="playful">Playful — bright notes</option>
                <option value="ambient">Ambient — slow waves</option>
              </select>
              <span>Original, synthesized loops created in the app.</span>
            </label>
            {canEditImage && (
              <div className="story-editor__stickers" aria-label="Choose a sticker">
                {stickers.map((item) => (
                  <button key={item} type="button" aria-pressed={sticker === item} onClick={() => setSticker(sticker === item ? '' : item)}>
                    {item}
                  </button>
                ))}
              </div>
            )}
            {gif && <button type="button" className="story-editor__remove-gif" onClick={() => setGif(null)}>Remove GIF</button>}
          </details>
          {error && <p className="story-editor__error" role="alert">{error}</p>}
          <button type="button" className="story-editor__share" disabled={saving} onClick={publishStory}>
            {saving ? (story ? 'Saving…' : 'Sharing…') : story ? 'Save changes' : 'Share to Story'}
          </button>
        </div>
      </section>
      {gifPickerOpen && (
        <GifPicker
          onSelect={(selectedGif) => {
            setGif(selectedGif);
            setGifTransform({ x: 50, y: 50, scale: 1 });
            setGifPickerOpen(false);
          }}
          onClose={() => setGifPickerOpen(false)}
        />
      )}
    </div>
  );
}
