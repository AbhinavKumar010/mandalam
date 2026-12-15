import React, { useEffect, useRef, useState } from 'react';
import './CreatePostModal.css';
import { Camera, Image as ImageIcon, Square, Video, X, RotateCw, FlipHorizontal, Film, RefreshCw } from 'lucide-react';
import API from '../api/axios';
import GifPicker from './GifPicker';
import { processImageFile, processVideoFile, readVideoDuration } from '../utils/mediaEditor';

const builtInFilters = [
  { label: 'Original', value: 'none' },
  { label: 'Vivid', value: 'saturate(1.35) contrast(1.05)' },
  { label: 'Warm', value: 'sepia(0.2) saturate(1.1)' },
  { label: 'Mono', value: 'grayscale(1)' },
  { label: 'Cool', value: 'hue-rotate(15deg) saturate(1.15)' },
];
const initialImageEdits = {
  rotation: 0,
  flip: false,
  aspectRatio: 'original',
  filter: 'none',
  brightness: 100,
  contrast: 100,
};

const formatDuration = (value) => {
  const seconds = Math.max(0, Math.floor(value || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export default function CreatePostModal({ isOpen, onClose, onPostCreated }) {
  const [file, setFile] = useState(null);
  const [selectedGif, setSelectedGif] = useState(null);
  const [caption, setCaption] = useState('');
  const [preview, setPreview] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [imageEdits, setImageEdits] = useState(initialImageEdits);
  const [videoEdits, setVideoEdits] = useState({ trimStart: 0, trimEnd: 0, duration: 0, aspectRatio: 'original', mute: false, filter: 'none' });
  const [videoDurationReady, setVideoDurationReady] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('');
  const [cameraFacing, setCameraFacing] = useState('environment');
  const [cameraFilter, setCameraFilter] = useState('none');
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const isOpenRef = useRef(isOpen);
  const cameraVideoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const discardRecordingRef = useRef(false);
  const recordingTimeoutRef = useRef(null);
  const recordingLimitReachedRef = useRef(false);
  const recordingFrameRef = useRef(null);
  const recordingOutputStreamRef = useRef(null);
  const recordingStartedAtRef = useRef(0);
  const recordedDurationRef = useRef(null);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (cameraActive && cameraVideoRef.current && streamRef.current) {
      cameraVideoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    return () => {
      discardRecordingRef.current = true;
      clearTimeout(recordingTimeoutRef.current);
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (!isOpen) return null;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const closeModal = () => {
    isOpenRef.current = false;
    discardRecordingRef.current = true;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    stopCamera();
    onClose();
  };

  const setSelectedMedia = (selected) => {
    recordedDurationRef.current = null;
    setFile(selected);
    setSelectedGif(null);
    setPreview(URL.createObjectURL(selected));
    setImageEdits(initialImageEdits);
    setVideoEdits({ trimStart: 0, trimEnd: 0, duration: 0, aspectRatio: 'original', mute: false, filter: 'none' });
    setVideoDurationReady(!selected.type.startsWith('video/'));
    setProcessingMessage('');
  };

  const handleMediaChange = (e) => {
    const selected = e.target.files[0];
    e.target.value = '';
    if (selected) {
      stopCamera();
      const isVideo = ['video/mp4', 'video/webm'].includes(selected.type);
      const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(selected.type);
      if (!isImage && !isVideo) {
        removeSelectedMedia();
        setError('Choose a JPG, PNG, WebP, MP4, or WebM file.');
        return;
      }
      const maxSize = isVideo ? 100 : 10;
      if (selected.size > maxSize * 1024 * 1024) {
        removeSelectedMedia();
        setError(`${isVideo ? 'Video' : 'Image'} must be ${maxSize} MB or smaller.`);
        return;
      }
      setError('');
      setSelectedMedia(selected);
    }
  };

  const selectGif = (gif) => {
    stopCamera();
    setFile(null);
    setSelectedGif(gif);
    setPreview(gif.url);
    setVideoDurationReady(false);
    setError('');
    setGifPickerOpen(false);
  };

  const removeSelectedMedia = () => {
    setFile(null);
    setSelectedGif(null);
    setPreview(null);
    setImageEdits(initialImageEdits);
    setVideoEdits({ trimStart: 0, trimEnd: 0, duration: 0, aspectRatio: 'original', mute: false, filter: 'none' });
    setVideoDurationReady(false);
  };

  const startCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Camera recording is not supported by this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: cameraFacing } },
        audio: true,
      });
      if (!isOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      setFile(null);
      setSelectedGif(null);
      setPreview(null);
      setVideoDurationReady(false);
      setCameraActive(true);
      setCameraFilter('none');
    } catch {
      setError('Could not access your camera or microphone. Check browser permissions and try again.');
    }
  };

  const switchCamera = async () => {
    if (!streamRef.current || isRecording || cameraSwitching) return;
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraSwitching(true);
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { exact: nextFacing } },
        audio: true,
      });
      if (!isOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        cameraVideoRef.current.play().catch(() => {
          setError('Could not start the camera preview.');
        });
      }
      setCameraFacing(nextFacing);
    } catch {
      setError('Could not switch cameras. Check that the other camera is available and permitted.');
    } finally {
      setCameraSwitching(false);
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;

    try {
      const mimeType = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ].find((type) => MediaRecorder.isTypeSupported(type));
      let recordingStream = streamRef.current;
      let canvasStream = null;
      let canvasContext = null;
      let recorder;
      if (cameraFilter !== 'none') {
        const video = cameraVideoRef.current;
        if (!video?.videoWidth || !video.videoHeight || !HTMLCanvasElement.prototype.captureStream) {
          setError('Camera filters are not supported by this browser. Choose Original or try another browser.');
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvasContext = canvas.getContext('2d');
        if (!canvasContext || !('filter' in canvasContext)) {
          setError('Camera filters are not supported by this browser. Choose Original or try another browser.');
          return;
        }
        canvasStream = canvas.captureStream(30);
        recordingStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...streamRef.current.getAudioTracks(),
        ]);
        recordingOutputStreamRef.current = canvasStream;
        const drawFilteredFrame = () => {
          if (recorder?.state !== 'recording') return;
          canvasContext.filter = cameraFilter;
          canvasContext.drawImage(video, 0, 0, canvas.width, canvas.height);
          recordingFrameRef.current = requestAnimationFrame(drawFilteredFrame);
        };
        recordingFrameRef.current = requestAnimationFrame(drawFilteredFrame);
      }
      recorder = mimeType
        ? new MediaRecorder(recordingStream, { mimeType })
        : new MediaRecorder(recordingStream);

      recordingChunksRef.current = [];
      discardRecordingRef.current = false;
      recordingLimitReachedRef.current = false;
      recordingStartedAtRef.current = performance.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        clearTimeout(recordingTimeoutRef.current);
        if (recordingFrameRef.current !== null) cancelAnimationFrame(recordingFrameRef.current);
        recordingFrameRef.current = null;
        recordingOutputStreamRef.current?.getTracks().forEach((track) => track.stop());
        recordingOutputStreamRef.current = null;
        setIsRecording(false);
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          return;
        }

        const type = recorder.mimeType || 'video/webm';
        const recordedVideo = new File(
          recordingChunksRef.current,
          `recording-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`,
          { type: type.split(';')[0] },
        );
        if (recordedVideo.size > 100 * 1024 * 1024) {
          setError('Video must be 100 MB or smaller. Record a shorter clip and try again.');
        } else if (recordedVideo.size) {
          const duration = Math.max(0.1, (performance.now() - recordingStartedAtRef.current) / 1000);
          setSelectedMedia(recordedVideo);
          recordedDurationRef.current = duration;
          setVideoEdits({
            trimStart: 0,
            trimEnd: Math.min(duration, 60),
            duration,
            aspectRatio: 'original',
            mute: false,
            filter: 'none',
          });
          setVideoDurationReady(true);
          setError(recordingLimitReachedRef.current ? 'Recording reached the 1-minute limit and is ready to share.' : '');
        } else {
          setError('The recording was empty. Please try again.');
        }
        recordingLimitReachedRef.current = false;
        stopCamera();
      };
      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
      recordingTimeoutRef.current = setTimeout(() => {
        if (recorderRef.current === recorder && recorder.state === 'recording') {
          recordingLimitReachedRef.current = true;
          recorder.stop();
        }
      }, 59_900);
    } catch {
      if (recordingFrameRef.current !== null) cancelAnimationFrame(recordingFrameRef.current);
      recordingFrameRef.current = null;
      recordingOutputStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingOutputStreamRef.current = null;
      setError('Could not start recording. Please try again.');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file && !selectedGif) return;
    if (file?.type.startsWith('video/') && !videoDurationReady) {
      setError('Wait for the video duration to load before sharing.');
      return;
    }

    try {
      setLoading(true);
      let data;
      if (selectedGif) {
        ({ data } = await API.post('/posts', {
          mediaType: 'gif',
          gifUrl: selectedGif.url,
          caption,
        }));
      } else {
        let uploadFile = file;
        if (file.type.startsWith('image/')) {
          const hasImageEdits = imageEdits.rotation || imageEdits.flip ||
            imageEdits.aspectRatio !== 'original' || imageEdits.filter !== 'none' ||
            imageEdits.brightness !== 100 || imageEdits.contrast !== 100;
          if (hasImageEdits) {
            setProcessingMessage('Applying image edits…');
            uploadFile = await processImageFile(file, imageEdits);
          }
        } else {
          const hasVideoEdits = videoEdits.trimStart > 0 ||
            (videoEdits.duration && videoEdits.trimEnd < videoEdits.duration) ||
            videoEdits.aspectRatio !== 'original' || videoEdits.mute || videoEdits.filter !== 'none';
          if (hasVideoEdits) {
            setProcessingMessage('Processing edited video…');
            uploadFile = await processVideoFile(file, videoEdits);
          }
        }

        const formData = new FormData();
        formData.append('media', uploadFile);
        formData.append('caption', caption);
        ({ data } = await API.post('/posts', formData));
      }
      onPostCreated(data);
      closeModal();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not share this post. Please try again.');
    } finally {
      setLoading(false);
      setProcessingMessage('');
    }
  };

  return (
    <div className="create-post-overlay">
      <div className="create-post-dialog">
        <div className="create-post__header">
          <h3 className="create-post__title">Create new post</h3>
          <button onClick={closeModal} aria-label="Close post composer" className="create-post__close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="create-post__form">
          {error && <p role="alert" className="create-post__error">{error}</p>}
          <div className="create-post__actions">
            <label className={`create-post__media-button ${isRecording ? 'create-post__media-button--disabled' : ''}`}>
              <ImageIcon size={17} />
              <span>Upload media</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={handleMediaChange} disabled={isRecording} className="create-post__file-input" />
            </label>
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCamera}
              disabled={isRecording}
              className="create-post__media-button"
            >
              <Camera size={17} />
              <span>{cameraActive ? 'Close camera' : 'Record video'}</span>
            </button>
            <button type="button" onClick={() => setGifPickerOpen(true)} disabled={isRecording} className="create-post__media-button">
              <Film size={17} />
              <span>GIF</span>
            </button>
          </div>

          {cameraActive ? (
            <div className="create-post__camera-preview">
              <video
                ref={cameraVideoRef}
                autoPlay
                muted
                playsInline
                className="create-post__camera-feed"
                style={{ filter: cameraFilter === 'none' ? undefined : cameraFilter }}
              />
              <div className="create-post__record-bar">
                <button
                  type="button"
                  onClick={switchCamera}
                  disabled={isRecording || cameraSwitching}
                  aria-label={`Switch to ${cameraFacing === 'environment' ? 'front' : 'back'} camera`}
                  className="create-post__camera-switch"
                >
                  <RefreshCw size={17} />
                </button>
                <label className="create-post__camera-filter">
                  Filter
                  <select value={cameraFilter} onChange={(event) => setCameraFilter(event.target.value)} disabled={isRecording}>
                    {builtInFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={isRecording ? stopRecording : startRecording}
                  className="create-post__record-button"
                >
                  {isRecording ? <Square size={15} className="create-post__recording-icon" /> : <Video size={17} />}
                  {isRecording ? 'Stop recording' : 'Start recording'}
                </button>
              </div>
            </div>
          ) : preview ? (
            <div
              className="create-post__preview"
              style={{
                aspectRatio: file?.type.startsWith('video/')
                  ? (videoEdits.aspectRatio === 'original' ? undefined : videoEdits.aspectRatio.replace(':', ' / '))
                  : imageEdits.aspectRatio === 'original' ? undefined : imageEdits.aspectRatio.replace(':', ' / '),
              }}
            >
              {selectedGif ? (
                <img src={selectedGif.url} alt={selectedGif.title} className="create-post__preview-media" />
              ) : file?.type.startsWith('video/') ? (
                <video
                  src={preview}
                  controls
                  playsInline
                  style={{ filter: videoEdits.filter === 'none' ? undefined : videoEdits.filter }}
                  onLoadedMetadata={async (event) => {
                    const video = event.currentTarget;
                    const duration = recordedDurationRef.current || await readVideoDuration(video);
                    if (!duration) {
                      setError('Could not read the video duration. Choose another video.');
                      setVideoDurationReady(false);
                      return;
                    }
                    const maxDuration = Math.min(duration, 60);
                    setVideoEdits((current) => ({
                      ...current,
                      duration,
                      trimStart: Math.min(current.trimStart, Math.max(0, maxDuration - 0.5)),
                      trimEnd: maxDuration,
                    }));
                    setVideoDurationReady(true);
                  }}
                  onError={() => {
                    setError('Could not read the video duration. Choose another video.');
                    setVideoDurationReady(false);
                  }}
                  className="create-post__preview-media"
                />
              ) : (
                <img
                  src={preview}
                  alt="Post preview"
                  className="create-post__preview-media"
                  style={{
                    filter: `${imageEdits.filter === 'none' ? '' : imageEdits.filter} brightness(${imageEdits.brightness}%) contrast(${imageEdits.contrast}%)`,
                    transform: `rotate(${imageEdits.rotation}deg) scaleX(${imageEdits.flip ? -1 : 1})`,
                  }}
                />
              )}
              <button
                type="button"
                onClick={removeSelectedMedia}
                aria-label="Remove selected media"
                className="create-post__remove"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div className="create-post__empty">
              <ImageIcon size={38} />
              <span>Choose a photo or video, or record one</span>
            </div>
          )}

          {file?.type.startsWith('image/') && (
            <div className="create-post__editor-tools">
              <div className="create-post__tool-row">
                <button type="button" onClick={() => setImageEdits((current) => ({ ...current, rotation: (current.rotation + 90) % 360 }))}>
                  <RotateCw size={15} /> Rotate
                </button>
                <button type="button" onClick={() => setImageEdits((current) => ({ ...current, flip: !current.flip }))}>
                  <FlipHorizontal size={15} /> Flip
                </button>
                <label>Crop
                  <select value={imageEdits.aspectRatio} onChange={(event) => setImageEdits((current) => ({ ...current, aspectRatio: event.target.value }))}>
                    <option value="original">Original</option>
                    <option value="1:1">Square</option>
                    <option value="4:5">Portrait 4:5</option>
                    <option value="16:9">Landscape 16:9</option>
                    <option value="9:16">Story 9:16</option>
                  </select>
                </label>
              </div>
              <label className="create-post__tool-select">Filter
                <select value={imageEdits.filter} onChange={(event) => setImageEdits((current) => ({ ...current, filter: event.target.value }))}>
                  {builtInFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
                </select>
              </label>
              <label className="create-post__range">Brightness <input type="range" min="60" max="140" value={imageEdits.brightness} onChange={(event) => setImageEdits((current) => ({ ...current, brightness: Number(event.target.value) }))} /></label>
              <label className="create-post__range">Contrast <input type="range" min="60" max="140" value={imageEdits.contrast} onChange={(event) => setImageEdits((current) => ({ ...current, contrast: Number(event.target.value) }))} /></label>
            </div>
          )}

          {file?.type.startsWith('video/') && videoEdits.duration > 0 && (
            <div className="create-post__editor-tools">
              <p className="create-post__tool-title">Edit video</p>
              <label className="create-post__range">
                Start {formatDuration(videoEdits.trimStart)}
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, Math.min(videoEdits.trimEnd - 0.5, 59.5))}
                  step="0.1"
                  value={videoEdits.trimStart}
                  onChange={(event) => setVideoEdits((current) => ({ ...current, trimStart: Number(event.target.value) }))}
                />
              </label>
              <label className="create-post__range">
                End {formatDuration(videoEdits.trimEnd)} / {formatDuration(Math.min(videoEdits.duration, 60))}
                <input
                  type="range"
                  min={Math.min(videoEdits.duration, 60, videoEdits.trimStart + 0.5)}
                  max={Math.min(videoEdits.duration, 60)}
                  step="0.1"
                  value={videoEdits.trimEnd}
                  onChange={(event) => setVideoEdits((current) => ({ ...current, trimEnd: Number(event.target.value) }))}
                />
              </label>
              <div className="create-post__tool-row">
                <label>Crop
                  <select value={videoEdits.aspectRatio} onChange={(event) => setVideoEdits((current) => ({ ...current, aspectRatio: event.target.value }))}>
                    <option value="original">Original</option>
                    <option value="1:1">Square</option>
                    <option value="9:16">Portrait 9:16</option>
                    <option value="16:9">Landscape 16:9</option>
                  </select>
                </label>
                <label className="create-post__mute">
                  <input type="checkbox" checked={videoEdits.mute} onChange={(event) => setVideoEdits((current) => ({ ...current, mute: event.target.checked }))} />
                  Mute audio
                </label>
              </div>
              <label className="create-post__tool-select">Filter
                <select value={videoEdits.filter} onChange={(event) => setVideoEdits((current) => ({ ...current, filter: event.target.value }))}>
                  {builtInFilters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
                </select>
              </label>
              <p className="create-post__tool-note">Posts and Pills are limited to 1:00. Longer clips are automatically trimmed; adjust the start and end if needed. Edited clips export as WebM in supported browsers.</p>
            </div>
          )}

          {processingMessage && <p className="create-post__processing" role="status">{processingMessage}</p>}

          <textarea
            placeholder="Write a caption..."
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            className="create-post__caption"
          />

          <button
            type="submit"
            disabled={(!file && !selectedGif) || loading || (file?.type.startsWith('video/') && !videoDurationReady)}
            className="create-post__submit"
          >
            {loading ? 'Sharing...' : 'Share'}
          </button>
        </form>
      </div>
      {gifPickerOpen && <GifPicker onSelect={selectGif} onClose={() => setGifPickerOpen(false)} />}
    </div>
  );
}