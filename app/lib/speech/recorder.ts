// app/lib/speech/recorder.ts
// 말을 녹음한다 (아이폰과 아이패드). 말이 끝나고 잠시 조용하면 저절로 멈춘다
// 숫자는 아이폰 시험에서 정했다: 말소리 0.1~0.2, 조용할 때 0.02 아래 (2026-12-29)

const LOUD = 0.02;
// 이 시간 안에 말이 없으면 보내지 않고 끝낸다
const NO_SPEECH_MS = 5000;

export type RecordingEnd =
  | { kind: 'audio'; blob: Blob }
  | { kind: 'silent' }
  | { kind: 'denied' }
  | { kind: 'failed' };

export interface Recording {
  // 여기까지 들은 말을 쓴다
  stop: () => void;
  // 버린다 (화면을 떠날 때). onEnd를 부르지 않는다
  cancel: () => void;
}

export function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof AudioContext !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function startRecording({
  maxMs,
  silenceMs,
  onEnd,
}: {
  maxMs: number;
  // 말한 뒤 이만큼 조용하면 다 말한 것으로 본다
  silenceMs: number;
  onEnd: (end: RecordingEnd) => void;
}): Recording {
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let isDone = false;
  let hasSpoken = false;
  // 소리 크기를 잴 수 없으면(iOS가 막았을 때) 조용하다고 버리지 않는다
  let canMeasure = false;
  // iOS는 누른 그 순간에 만들어야 소리 크기를 잴 수 있다
  const context = new AudioContext();
  void context.resume().catch(() => {});

  const release = () => {
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    void context.close().catch(() => {});
  };
  const finish = (end: RecordingEnd) => {
    if (isDone) return;
    isDone = true;
    release();
    onEnd(end);
  };
  const stop = () => {
    // 마이크가 켜지기 전에 멈췄으면 들은 말이 없다
    if (!recorder) finish({ kind: 'silent' });
    else if (recorder.state !== 'inactive') recorder.stop();
  };

  const run = async () => {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (isDone) return release();
    void context.resume().catch(() => {});
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const chunks: Blob[] = [];
    const active = new MediaRecorder(stream);
    recorder = active;
    active.ondataavailable = event => chunks.push(event.data);
    active.onerror = () => finish({ kind: 'failed' });
    active.onstop = () =>
      finish(
        canMeasure && !hasSpoken
          ? { kind: 'silent' }
          : {
              kind: 'audio',
              blob: new Blob(chunks, { type: active.mimeType }),
            },
      );
    active.start();
    const startedAt = performance.now();
    let lastLoudAt = startedAt;
    timer = setInterval(() => {
      const now = performance.now();
      if (context.state === 'running') {
        canMeasure = true;
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, value) => sum + value * value, 0);
        if (Math.sqrt(power / samples.length) > LOUD) {
          hasSpoken = true;
          lastLoudAt = now;
        }
      }
      const isOver =
        now - startedAt > maxMs ||
        (hasSpoken && now - lastLoudAt > silenceMs) ||
        (canMeasure && !hasSpoken && now - startedAt > NO_SPEECH_MS);
      if (isOver) stop();
    }, 50);
  };
  run().catch((error: Error) =>
    finish({ kind: error.name === 'NotAllowedError' ? 'denied' : 'failed' }),
  );

  return {
    stop,
    cancel: () => {
      isDone = true;
      release();
    },
  };
}
