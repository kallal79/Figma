/**
 * Real-time WebGL Canvas + Web Audio Clip Recorder (.webm).
 * Captures canvas stream + procedural audio stream directly in the browser.
 */
export class FilmClipRecorder {
  constructor(canvas, audioEngine) {
    this.canvas = canvas;
    this.audio = audioEngine;
    this.recorder = null;
    this.chunks = [];
    this.isRecording = false;
    this.startTime = 0;
  }

  isSupported() {
    return typeof MediaRecorder !== 'undefined' && typeof this.canvas.captureStream === 'function';
  }

  start() {
    if (this.isRecording || !this.isSupported()) return false;
    const videoStream = this.canvas.captureStream(30);
    const tracks = [...videoStream.getVideoTracks()];

    const audioStream = this.audio?.getAudioStream?.();
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }

    const combined = new MediaStream(tracks);
    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    this.chunks = [];
    this.recorder = mimeType ? new MediaRecorder(combined, { mimeType }) : new MediaRecorder(combined);

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.recorder.onstop = () => {
      const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `the-last-thought-clip-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.chunks = [];
    };

    this.recorder.start(250);
    this.isRecording = true;
    this.startTime = performance.now();
    return true;
  }

  stop() {
    if (!this.isRecording || !this.recorder) return false;
    this.isRecording = false;
    try {
      this.recorder.stop();
    } catch {}
    return true;
  }

  getElapsedSeconds() {
    if (!this.isRecording) return 0;
    return (performance.now() - this.startTime) / 1000;
  }
}

