# Distributed components

TYN includes a separately executed Windows audio/inference worker built from native/transcriptor-engine, linked against NVIDIA NeMo-Speech.cpp v0.2.0 Vulkan SDK. The SDK license and third-party notices are in nemo-speech/.

SDK source and release: https://github.com/NVIDIA/NeMo-Speech.cpp/tree/v0.2.0

FFmpeg is a separately executed audio/video decoder. GPL license: FFmpeg-GPL.txt. Upstream source: https://ffmpeg.org/download.html ; distributor: https://www.gyan.dev/ffmpeg/builds/ . Build/version can be obtained from bin/ffmpeg.exe -version.

Model weights are not bundled in the portable. Downloads are initiated from the app, with pinned upstream revisions, byte sizes and SHA-256:

- NVIDIA Nemotron 3.5 ASR Streaming 0.6B: NVIDIA Open Model License / OpenMDW 1.1. https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b
- OPUS-MT English/Spanish: Apache-2.0. https://huggingface.co/Helsinki-NLP/opus-mt-en-es and https://huggingface.co/Helsinki-NLP/opus-mt-es-en . ONNX conversions: https://huggingface.co/Xenova/opus-mt-en-es and https://huggingface.co/Xenova/opus-mt-es-en .

The application dependencies include Electron, ONNX Runtime/DirectML, Transformers.js, React and better-sqlite3 with their licenses in the packaged dependency folders. Audio and transcript text are not sent to model hosting services.

Optional advanced translation: TranslateGemma 4B Q4_K_M (Google Gemma Terms, Google-Gemma-Terms.html), downloaded separately from mradermacher/translategemma-4b-it-GGUF, revision d37868f759d2f817a43d28dd80cf9f982ffa62fd. Both directions share one 2,489,909,760-byte model. Original: https://huggingface.co/google/translategemma-4b-it . Runtime: llama.cpp b12000, MIT (llama-cpp-advanced-LICENSE.txt). Pinned runtime and notice hashes are in advanced-runtime-manifest.json. The runtime runs locally behind authenticated loopback HTTP and an owned Windows Job Object; model hosting receives downloads only.
