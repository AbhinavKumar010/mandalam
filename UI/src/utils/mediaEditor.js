const aspectRatioValues = {
  '1:1': 1,
  '4:5': 4 / 5,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
};

const aspectRatioFor = (value, originalRatio) => aspectRatioValues[value] || originalRatio;

const loadImage = (source) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('Could not read the selected image.'));
  image.src = source;
});

const canvasToBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Could not process this media.'));
  }, type, quality);
});

export const readVideoDuration = (video) => new Promise((resolve) => {
  const originalTime = video.currentTime;
  const getDuration = () => {
    if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
    if (video.seekable.length) {
      const end = video.seekable.end(video.seekable.length - 1);
      if (Number.isFinite(end) && end > 0) return end;
    }
    return null;
  };
  const knownDuration = getDuration();
  if (knownDuration) {
    resolve(knownDuration);
    return;
  }

  const cleanup = () => {
    clearTimeout(timeout);
    video.removeEventListener('durationchange', finish);
    video.removeEventListener('seeked', finish);
    video.removeEventListener('timeupdate', finish);
  };
  const complete = (duration) => {
    cleanup();
    if (video.currentTime !== originalTime) {
      try {
        video.currentTime = originalTime;
      } catch {
        // The metadata probe can leave a source at its final seek position.
      }
    }
    resolve(duration);
  };
  const finish = (event) => {
    const duration = getDuration();
    if (duration) {
      complete(duration);
    } else if (
      event.type === 'seeked' &&
      Number.isFinite(video.currentTime) &&
      video.currentTime > 0 &&
      video.currentTime < Number.MAX_SAFE_INTEGER
    ) {
      complete(video.currentTime);
    }
  };
  const timeout = setTimeout(() => complete(getDuration()), 3000);
  video.addEventListener('durationchange', finish);
  video.addEventListener('seeked', finish);
  video.addEventListener('timeupdate', finish);
  try {
    video.currentTime = 1e101;
  } catch {
    complete(getDuration());
  }
});

export const processImageFile = async (file, options) => {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(sourceUrl);
    const rotation = ((options.rotation % 360) + 360) % 360;
    const rotatedCanvas = document.createElement('canvas');
    const swapDimensions = rotation === 90 || rotation === 270;
    rotatedCanvas.width = swapDimensions ? image.height : image.width;
    rotatedCanvas.height = swapDimensions ? image.width : image.height;

    const rotatedContext = rotatedCanvas.getContext('2d');
    if (!rotatedContext) throw new Error('Image editing is not supported by this browser.');
    rotatedContext.translate(rotatedCanvas.width / 2, rotatedCanvas.height / 2);
    rotatedContext.rotate((rotation * Math.PI) / 180);
    rotatedContext.scale(options.flip ? -1 : 1, 1);
    rotatedContext.filter = `${options.filter} brightness(${options.brightness}%) contrast(${options.contrast}%)`;
    rotatedContext.drawImage(image, -image.width / 2, -image.height / 2);

    const ratio = aspectRatioFor(options.aspectRatio, rotatedCanvas.width / rotatedCanvas.height);
    let cropWidth = rotatedCanvas.width;
    let cropHeight = rotatedCanvas.height;
    if (cropWidth / cropHeight > ratio) cropWidth = cropHeight * ratio;
    else cropHeight = cropWidth / ratio;

    const outputWidth = Math.round(ratio >= 1 ? 1080 : 1080 * ratio);
    const outputHeight = Math.round(outputWidth / ratio);
    const output = document.createElement('canvas');
    output.width = outputWidth;
    output.height = outputHeight;
    const context = output.getContext('2d');
    if (!context) throw new Error('Image editing is not supported by this browser.');
    context.drawImage(
      rotatedCanvas,
      (rotatedCanvas.width - cropWidth) / 2,
      (rotatedCanvas.height - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      outputWidth,
      outputHeight
    );

    const blob = await canvasToBlob(output, 'image/jpeg', 0.92);
    return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
};

export const processVideoFile = async (file, options) => {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Video editing is not supported by this browser. Upload the original clip instead.');
  }

  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = sourceUrl;
  video.preload = 'auto';
  video.playsInline = true;
  let sourceStream = null;
  let canvasStream = null;

  const cleanup = (stream, renderedStream) => {
    video.pause();
    stream?.getTracks().forEach((track) => track.stop());
    renderedStream?.getTracks().forEach((track) => track.stop());
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(sourceUrl);
  };

  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('Could not read the selected video.'));
    });

    const duration = await readVideoDuration(video);
    if (!duration) throw new Error('Could not read the selected video duration. Choose another video.');
    const start = Math.max(0, Math.min(options.trimStart, duration, 59.5));
    const end = Math.max(start, Math.min(options.trimEnd, duration, 60));
    if (end - start < 0.5) throw new Error('Choose a video clip at least half a second long.');

    const videoWidth = video.videoWidth || 720;
    const videoHeight = video.videoHeight || 1280;
    const ratio = aspectRatioFor(options.aspectRatio, videoWidth / videoHeight);
    const outputWidth = Math.round(ratio >= 1 ? 1080 : 1080 * ratio);
    const outputHeight = Math.round(outputWidth / ratio);
    const canvas = document.createElement('canvas');
    canvas.width = outputWidth;
    canvas.height = outputHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Video editing is not supported by this browser.');

    canvasStream = canvas.captureStream(30);
    sourceStream = video.captureStream?.() || video.mozCaptureStream?.();
    if (!sourceStream) {
      cleanup(null, canvasStream);
      throw new Error('Video editing is not supported by this browser. Upload the original clip instead.');
    }
    const audioTracks = options.mute ? [] : sourceStream.getAudioTracks();
    const outputStream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
    const mimeType = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ].find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      cleanup(sourceStream, canvasStream);
      throw new Error('This browser cannot export edited video. Upload the original clip instead.');
    }

    if (Math.abs(video.currentTime - start) > 0.05) {
      await new Promise((resolve, reject) => {
        video.onseeked = resolve;
        video.onerror = () => reject(new Error('Could not seek to the selected clip start.'));
        video.currentTime = start;
      });
    }

    const recorder = new MediaRecorder(outputStream, { mimeType });
    const chunks = [];
    return await new Promise((resolve, reject) => {
      let animationFrame = 0;
      const finish = () => {
        if (recorder.state === 'recording') recorder.stop();
      };
      const drawFrame = () => {
        if (recorder.state !== 'recording') return;
        if (video.currentTime >= end) {
          finish();
          return;
        }

        const sourceRatio = video.videoWidth / video.videoHeight;
        let cropWidth = video.videoWidth;
        let cropHeight = video.videoHeight;
        if (sourceRatio > ratio) cropWidth = cropHeight * ratio;
        else cropHeight = cropWidth / ratio;
        context.filter = options.filter || 'none';
        context.drawImage(
          video,
          (video.videoWidth - cropWidth) / 2,
          (video.videoHeight - cropHeight) / 2,
          cropWidth,
          cropHeight,
          0,
          0,
          outputWidth,
          outputHeight
        );
        animationFrame = requestAnimationFrame(drawFrame);
      };

      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        cancelAnimationFrame(animationFrame);
        cleanup(sourceStream, canvasStream);
        reject(new Error('Could not export the edited video.'));
      };
      recorder.onstop = () => {
        cancelAnimationFrame(animationFrame);
        cleanup(sourceStream, canvasStream);
        const blob = new Blob(chunks, { type: mimeType.split(';')[0] });
        if (!blob.size) {
          reject(new Error('The edited video was empty. Try another clip.'));
          return;
        }
        const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
        resolve(new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: blob.type }));
      };
      video.ontimeupdate = () => {
        if (video.currentTime >= end) finish();
      };
      video.onended = finish;
      recorder.start(250);
      video.play().then(drawFrame).catch(() => {
        finish();
        reject(new Error('Could not play the video for editing.'));
      });
    });
  } catch (error) {
    cleanup(sourceStream, canvasStream);
    throw error;
  }
};
