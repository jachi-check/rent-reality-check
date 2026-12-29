/** 방의 벽, 바닥, 천장, 창, 문을 가르는 모델(ColorKeyLab, Apache-2.0). 파일이 바뀌어도 같은 것을 받게 커밋으로 못 박았다. */
const MODEL = "https://huggingface.co/ColorKeyLab/depth-anything-v2-small-room-structure/resolve/ca728bf840b41fc3e02687ced54f2d15d38d6d43/onnx/model_quantized.onnx";
/** onnxruntime-web(MIT) */
const RUNTIME = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";

/** 워커에서 도는 코드. /scan처럼 COEP 헤더가 걸린 화면은 같은 헤더가 없는 워커 파일을 열지 못한다. Blob은 화면의 헤더를 물려받아서, 헤더를 다른 주소에까지 걸지 않아도 된다. */
const CODE = `
import * as ort from "${RUNTIME}ort.wasm.bundle.min.mjs";
ort.env.wasm.wasmPaths = "${RUNTIME}";
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
ort.env.logLevel = "error";
const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225];
let session;

async function download(url) {
  const store = await self.caches?.open("room-model").catch(() => null), kept = await store?.match(url), res = kept ?? await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  const total = Number(res.headers.get("content-length")) || 31237376, parts = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    postMessage({ part: Math.min(1, (got += value.length) / total) });
  }
  const file = new Blob(parts);
  if (!kept) store?.put(url, new Response(file)).catch(() => {});
  return file.arrayBuffer();
}
async function read({ data: px, width, height }) {
  const cells = width * height, input = new Float32Array(3 * cells);
  for (let i = 0; i < cells; i++) for (let c = 0; c < 3; c++) input[c * cells + i] = (px[i * 4 + c] / 255 - MEAN[c]) / SPREAD[c];
  const { structure_logits: out } = await session.run({ pixel_values: new ort.Tensor("float32", input, [1, 3, height, width]) });
  return { scores: Float32Array.from(out.data), rows: out.dims[2], cols: out.dims[3] };
}
onmessage = async ({ data }) => {
  let failed = "download";
  try {
    if (data.url) {
      const file = await download(data.url);
      failed = "run";
      session = await ort.InferenceSession.create(file, { executionProviders: ["wasm"] });
      postMessage({ ready: true });
    } else {
      failed = "run";
      postMessage(await read(data));
    }
  } catch (error) {
    console.error(error);
    postMessage({ failed });
  }
};`;

/** 모델을 받지 못했는지(download), 이 기기에서 돌리지 못하는지(run) */
export type Failure = "download" | "run";
/** 칸마다 여섯 갈래의 점수. frame.ts의 chancesOf가 확률로 바꾼다. */
export type Reading = { scores: Float32Array; cols: number; rows: number };
type Reply = { part: number } | { ready: true } | Reading | { failed: Failure };

export type Reader = {
  /** 모델이 준비되면 끝난다. 실패하면 Failure로 거절한다. */
  ready: Promise<unknown>;
  /** 사진 한 장을 읽는다. 앞의 사진이 끝난 뒤에 불러야 한다. */
  read: (photo: ImageData) => Promise<Reading>;
  close: () => void;
};
/** 화면이 멈추지 않게 모델을 따로 돌린다. onPart에는 받은 비율(0~1)을 알려 준다. */
export function openReader(onPart: (part: number) => void): Reader {
  const address = URL.createObjectURL(new Blob([CODE], { type: "text/javascript" })), worker = new Worker(address, { type: "module" });
  const ask = <T>(message: { url: string } | ImageData) => new Promise<T>((resolve, reject: (why: Failure) => void) => {
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ("part" in data) onPart(data.part);
      else if ("failed" in data) reject(data.failed);
      else resolve(data as T);
    };
    worker.onerror = () => reject("download");
    worker.postMessage(message);
  });
  return {
    ready: ask({ url: MODEL }),
    read: (photo) => ask<Reading>(photo),
    close: () => { worker.terminate(); URL.revokeObjectURL(address); },
  };
}
