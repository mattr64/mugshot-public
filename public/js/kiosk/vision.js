// On-device detection. Nothing here leaves the browser.
// Faces run every frame; the heavier person detector is throttled.
import { FilesetResolver, FaceDetector, ObjectDetector } from '/vendor/mediapipe/vision_bundle.mjs';

const FACE_MODEL = '/vendor/models/face.tflite';
const PERSON_MODEL = '/vendor/models/person.tflite';

async function withDelegate(create) {
  try {
    return await create('GPU');
  } catch (err) {
    console.warn('GPU delegate unavailable, using CPU', err);
    return create('CPU');
  }
}

export async function createVision() {
  const fileset = await FilesetResolver.forVisionTasks('/vendor/mediapipe/wasm');
  const face = await withDelegate((delegate) =>
    FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: FACE_MODEL, delegate },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.55,
    }),
  );
  let person = null;
  let personLoading = null;
  let lastPersonAt = 0;
  let lastPeople = [];
  let lastTs = 0;

  const loadPerson = () =>
    (personLoading ||= withDelegate((delegate) =>
      ObjectDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: PERSON_MODEL, delegate },
        runningMode: 'VIDEO',
        scoreThreshold: 0.42,
        maxResults: 8,
        categoryAllowlist: ['person'],
      }),
    ).then((d) => (person = d)).catch((e) => console.warn('Person tracking disabled', e)));

  const toBox = (d, vw, vh) => {
    const b = d.boundingBox;
    return { x: b.originX / vw, y: b.originY / vh, w: b.width / vw, h: b.height / vh, score: d.categories?.[0]?.score ?? 0 };
  };

  // Second look for dim stands and faces in shadow: when nothing is found, try a brightened copy
  const lift = document.createElement('canvas');
  const liftCtx = lift.getContext('2d');
  let lastLiftAt = 0;
  let lifted = [];
  const secondLook = (video, ts) => {
    if (ts - lastLiftAt < 120) return lifted; // a few times a second is plenty
    lastLiftAt = ts;
    lift.width = 640;
    lift.height = Math.round((640 * video.videoHeight) / video.videoWidth);
    liftCtx.filter = 'brightness(2.6) contrast(.85)';
    liftCtx.drawImage(video, 0, 0, lift.width, lift.height);
    lastTs = ts + 0.5;
    lifted = face.detectForVideo(lift, lastTs).detections.map((d) => toBox(d, lift.width, lift.height));
    return lifted;
  };

  return {
    // Returns boxes normalised to 0..1 of the raw (un-mirrored) video frame.
    detect(video, { people = true } = {}) {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return { faces: [], people: lastPeople };
      let ts = performance.now();
      if (ts <= lastTs) ts = lastTs + 1;
      lastTs = ts;

      let faces = face.detectForVideo(video, ts).detections.map((d) => toBox(d, vw, vh));
      if (faces.length) lifted = [];
      else faces = secondLook(video, ts);

      if (people) {
        if (!person) loadPerson();
        else if (ts - lastPersonAt > 180) {
          lastPersonAt = ts;
          lastPeople = person.detectForVideo(video, ts).detections.map((d) => toBox(d, vw, vh));
        }
      } else lastPeople = [];
      return { faces, people: lastPeople };
    },
  };
}
