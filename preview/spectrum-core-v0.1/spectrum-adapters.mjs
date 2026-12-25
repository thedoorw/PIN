import { quantizeRgba } from "./palette-quantizer.mjs";

const TXT_MODEL = "https://raw.githubusercontent.com/loadingio/txt2pal/c4f07ff89e56c97fc381a3aca46b63da9838b78d/dist/model/ldio-txt2pal-v1";
const WP_ROOT = "https://raw.githubusercontent.com/alganet/wordpalette/d60fa5952bea11004c436160e32a6cade05c2eb3/web/";
const ORT_SCRIPT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js";

function loadScript(src, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => globalThis[globalName] ? resolve(globalThis[globalName]) : reject(new Error(`${globalName} did not initialize`));
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.append(script);
  });
}

export function txt2palModule() {
  let model;
  return { id: "txt2pal", label: "Image palette experience", stage: "evidence", authority: 1,
    async run(theme) {
      const api = globalThis.txt2pal;
      if (!api) throw new Error("txt2pal runtime is not loaded.");
      model ??= await api.load(TXT_MODEL);
      const candidates = model.candidates(theme).sort((a, b) => b.score - a.score);
      return candidates[0].palette.map(hex => ({ hex, share: 1 / candidates[0].palette.length, confidence: 1 }));
    }
  };
}

function labToHex(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const xyz = [fx, fy, fz].map((f, i) => (f ** 3 > 216 / 24389 ? f ** 3 : (116 * f - 16) / (24389 / 27)) * [0.95047, 1, 1.08883][i]);
  const rgb = [[3.2404542,-1.5371385,-0.4985314],[-0.969266,1.8760108,0.041556],[0.0556434,-0.2040259,1.0572252]].map(row => {
    const c = row.reduce((s, v, i) => s + v * xyz[i], 0);
    const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, srgb)) * 255).toString(16).padStart(2, "0");
  });
  return `#${rgb.join("")}`;
}

export function wordPaletteModule() {
  let session, vocab;
  return { id: "wordpalette", label: "Human color associations", stage: "evidence", authority: 1,
    async run(theme) {
      const ort = await loadScript(ORT_SCRIPT, "ort");
      if (!session) {
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";
        vocab = await (await fetch(WP_ROOT + "vocab.json")).json();
        session = await ort.InferenceSession.create(WP_ROOT + "wordpalette.onnx", { executionProviders: ["wasm"] });
      }
      const words = [...new Set(theme.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z+#]+/g) ?? [])];
      if (!words.length) throw new Error("No English words found for WordPalette.");
      const all = [];
      for (const word of words) {
        if (word.length > vocab.max_len) continue;
        const chars = new BigInt64Array(vocab.max_len);
        for (let i = 0; i < word.length; i++) { const ix = vocab.chars.indexOf(word[i]); chars[i] = BigInt(ix >= 0 ? ix + 2 : vocab.unk); }
        const output = await session.run({ chars: new ort.Tensor("int64", chars, [1, vocab.max_len]) });
        const scale = vocab.scale;
        const slots = Array.from(output.props.data, (share, i) => ({ share, hex: labToHex(...scale.map((v, j) => v * output.lab_scaled.data[i * 3 + j])) }));
        const active = slots.filter(slot => slot.share >= 0.15);
        for (const slot of (active.length ? active : [slots.sort((a, b) => b.share - a.share)[0]])) all.push({ ...slot, share: slot.share / words.length, confidence: 1 });
      }
      return all;
    }
  };
}

/** Adapter contract for PaletteLab: caller supplies a reachable inference function.
 * No undocumented Hugging Face endpoint is assumed or called. */
export function paletteLabModule(infer) {
  if (typeof infer !== "function") return { id: "palettelab", label: "Semantic palette model", available: false, reason: "Needs a verified Gradio API or local inference runtime." };
  return { id: "palettelab", label: "Semantic palette model", stage: "evidence", authority: 1,
    async run(theme) { return infer(theme); }
  };
}

/** Matt-method adapter contract: optional image-generation provider, then palette extraction.
 * It remains inactive until its image provider and licensing are verified. */
export function mattContextModule(generateContextImage, extractPalette = quantizeRgba) {
  if (typeof generateContextImage !== "function")
    return { id: "matt-context", label: "Context image extraction", available: false, reason: "Needs an explicitly authorized image-generation provider." };
  return { id: "matt-context", label: "Context image extraction", stage: "evidence", authority: 1,
    async run(theme) {
      const imageData = await generateContextImage(theme);
      return extractPalette(imageData.data, imageData);
    }
  };
}
