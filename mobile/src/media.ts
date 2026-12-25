import { sha256 } from "@noble/hashes/sha2.js";
import { File, Paths } from "expo-file-system";
import { opusDecode, opusStart, opusStop } from "expo-opus";
import { AppState } from "react-native";
import { initWhisper } from "whisper.rn/index";
import { envelope, unpack, wav } from "./audio";
import { toHex } from "./pendant/bytes";
import { openQueue } from "./queue";

const model = () => new File(Paths.document, "whisper-tiny.bin");
const bytes = 77691713;
export const installed = () => model().exists && model().size === bytes;

export async function install() {
  const temp = new File(Paths.cache, "whisper.part");
  try {
    await File.downloadFileAsync("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin",
      temp, { idempotent: true });
    const hash = sha256.create();
    const handle = temp.open();
    try {
      for (let offset = 0; offset < temp.size; offset += 1048576) {
        hash.update(await handle.readBytes(Math.min(1048576, temp.size - offset)));
      }
    } finally {
      handle.close();
    }
    if (toHex(hash.digest()) !== "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21") {
      throw new Error("The speech model download was incomplete. Try again.");
    }
    if (model().exists) model().delete();
    temp.move(model());
  } catch (error) {
    if (temp.exists) temp.delete();
    throw error;
  }
}

export async function renderAudio(id: number, purpose: "play" | "speech", peaks?: (values: number[]) => void) {
  const pages = await (await openQueue()).library.audio(id);
  const pcm: Uint8Array[] = [];
  // The decoder has one state. Never interleave two clips.
  opusStart();
  try {
    for (const { data } of pages) {
      for (const packet of unpack(data).packets) {
        const samples = opusDecode(packet.slice(), packet.length);
        if (!samples.length) throw new Error("Part of this recording could not be decoded.");
        pcm.push(samples);
      }
    }
  } finally {
    opusStop();
  }
  peaks?.(envelope(pcm, 64));
  const file = new File(Paths.cache, purpose + "-" + id + ".wav");
  file.create({ overwrite: true });
  await file.write(wav(pcm));
  return file;
}

export async function transcribe(active: () => boolean, updated: () => void) {
  const { library } = await openQueue();
  let clip = await library.next();
  if (!clip || !active()) return;
  const whisper = await initWhisper({ filePath: model().uri, useGpu: false, useCoreMLIos: false });
  try {
    while (clip && active() && AppState.currentState === "active") {
      const file = await renderAudio(clip.id, "speech");
      try {
        const result = await whisper.transcribe(file.uri, { language: "auto" }).promise;
        if (result.isAborted) return;
        await library.transcribed(clip, result.result.trim());
        updated();
      } finally {
        if (file.exists) file.delete();
      }
      clip = await library.next();
    }
  } finally {
    await whisper.release();
  }
}
