import sys
import os
import time
import json
import math
import queue
import subprocess
import threading
import numpy as np

try:
    import pyaudiowpatch as pyaudio
except ImportError:
    import pyaudio

try:
    from faster_whisper import WhisperModel
    HAS_WHISPER = True
except ImportError:
    HAS_WHISPER = False

DEFAULT_MODEL_PATH = r"C:\Users\Andree\AppData\Local\OmniVoice\hf_cache\models--deepdml--faster-whisper-large-v3-turbo-ct2\snapshots\4df90f75321148c3a29a9e2351b7ddf8f5b115a8"

whisper_model = None
is_recording = False
target_pid = 0

def log_event(data):
    try:
        sys.stdout.write(json.dumps(data) + "\n")
        sys.stdout.flush()
    except Exception:
        pass

def get_whisper():
    global whisper_model
    if whisper_model is None and HAS_WHISPER:
        model_source = DEFAULT_MODEL_PATH if os.path.exists(DEFAULT_MODEL_PATH) else "tiny"
        try:
            whisper_model = WhisperModel(model_source, device="cpu", compute_type="int8")
        except Exception:
            try:
                whisper_model = WhisperModel("tiny", device="cpu", compute_type="int8")
            except Exception:
                whisper_model = None
    return whisper_model

def decode_file_to_np(file_path):
    cmd = [
        "ffmpeg", "-nostdin", "-threads", "0", "-i", file_path,
        "-f", "s16le", "-ac", "1", "-ar", "16000", "-"
    ]
    try:
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        out, _ = p.communicate()
        if p.returncode != 0 or not out:
            return np.array([], dtype=np.float32)
        return np.frombuffer(out, dtype=np.int16).astype(np.float32) / 32768.0
    except Exception:
        return np.array([], dtype=np.float32)

def get_processes():
    processes = [
        {
            "pid": 0,
            "name": "system",
            "displayName": "Todo el Sistema (Altavoces / Auriculares)",
            "icon": "volume",
            "isSystem": True
        }
    ]
    seen_pids = set()
    try:
        from pycaw.pycaw import AudioUtilities
        import comtypes
        comtypes.CoInitialize()
        sessions = AudioUtilities.GetAllSessions()
        friendly_map = {
            "chrome.exe": "Google Chrome",
            "msedge.exe": "Microsoft Edge",
            "firefox.exe": "Mozilla Firefox",
            "brave.exe": "Brave Browser",
            "zoom.exe": "Zoom Meetings",
            "teams.exe": "Microsoft Teams",
            "discord.exe": "Discord",
            "spotify.exe": "Spotify",
            "vlc.exe": "VLC Media Player",
            "whatsapp.exe": "WhatsApp Desktop"
        }
        for session in sessions:
            if not session.Process:
                continue
            pid = session.ProcessId
            if pid in seen_pids or pid == 0:
                continue
            pname = session.Process.name()
            if pname.lower() in ("ledkeeper2.exe", "audiodg.exe"):
                continue
            seen_pids.add(pid)
            friendly = friendly_map.get(pname.lower(), pname.replace(".exe", "").capitalize())
            processes.append({
                "pid": pid,
                "name": pname,
                "displayName": f"{friendly} (PID: {pid})",
                "icon": "app",
                "isSystem": False
            })
    except Exception:
        pass
    finally:
        try:
            import comtypes
            comtypes.CoUninitialize()
        except Exception:
            pass
    return processes

def run_audio_capture():
    global is_recording
    p = pyaudio.PyAudio()

    # Find loopback
    loopback_dev = None
    try:
        loopback_dev = p.get_default_wasapi_loopback()
    except Exception:
        for i in range(p.get_device_count()):
            dev = p.get_device_info_by_index(i)
            if dev.get("isLoopbackDevice", False):
                loopback_dev = dev
                break

    # Find mic
    mic_dev = None
    try:
        mic_dev = p.get_default_input_device_info()
    except Exception:
        pass

    loopback_stream = None
    mic_stream = None

    lb_rate = 48000
    lb_channels = 2
    if loopback_dev:
        try:
            lb_rate = int(loopback_dev["defaultSampleRate"])
            lb_channels = int(loopback_dev["maxInputChannels"])
            loopback_stream = p.open(
                format=pyaudio.paInt16,
                channels=lb_channels,
                rate=lb_rate,
                input=True,
                input_device_index=loopback_dev["index"],
                frames_per_buffer=1024
            )
        except Exception:
            pass

    mic_rate = 16000
    mic_channels = 1
    if mic_dev:
        try:
            mic_rate = int(mic_dev["defaultSampleRate"])
            mic_channels = min(int(mic_dev["maxInputChannels"]), 2)
            mic_stream = p.open(
                format=pyaudio.paInt16,
                channels=mic_channels,
                rate=mic_rate,
                input=True,
                input_device_index=mic_dev["index"],
                frames_per_buffer=1024
            )
        except Exception:
            pass

    last_telemetry = time.time()
    lb_accum = []
    mic_accum = []
    lb_speech_frames = 0
    mic_speech_frames = 0

    while is_recording:
        lb_level = 0.0
        mic_level = 0.0

        if loopback_stream:
            try:
                data = loopback_stream.read(1024, exception_on_overflow=False)
                if data:
                    arr = np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0
                    if lb_channels > 1:
                        arr = arr.reshape(-1, lb_channels).mean(axis=1)
                    rms = float(np.sqrt(np.mean(arr**2) + 1e-12))
                    lb_level = min(1.0, max(0.0, rms * 4.0))
                    if lb_level > 0.02:
                        lb_accum.append(arr)
                        lb_speech_frames += 1
                    elif len(lb_accum) > 0:
                        lb_accum.append(arr)
            except Exception:
                pass

        if mic_stream:
            try:
                data = mic_stream.read(1024, exception_on_overflow=False)
                if data:
                    arr = np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0
                    if mic_channels > 1:
                        arr = arr.reshape(-1, mic_channels).mean(axis=1)
                    rms = float(np.sqrt(np.mean(arr**2) + 1e-12))
                    mic_level = min(1.0, max(0.0, rms * 4.0))
                    if mic_level > 0.02:
                        mic_accum.append(arr)
                        mic_speech_frames += 1
                    elif len(mic_accum) > 0:
                        mic_accum.append(arr)
            except Exception:
                pass

        now = time.time()
        if now - last_telemetry >= 0.06:
            is_speaking = lb_level > 0.03 or mic_level > 0.03
            log_event({
                "type": "telemetry",
                "micLevel": round(mic_level, 4),
                "systemLevel": round(lb_level, 4),
                "isSpeaking": is_speaking
            })
            last_telemetry = now

        if len(lb_accum) >= 45:
            if lb_speech_frames >= 10:
                audio_full = np.concatenate(lb_accum)
                threading.Thread(target=transcribe_live_chunk, args=(audio_full, lb_rate, "INTERLOCUTOR"), daemon=True).start()
            lb_accum = []
            lb_speech_frames = 0

        if len(mic_accum) >= 45:
            if mic_speech_frames >= 10:
                audio_full = np.concatenate(mic_accum)
                threading.Thread(target=transcribe_live_chunk, args=(audio_full, mic_rate, "TÚ"), daemon=True).start()
            mic_accum = []
            mic_speech_frames = 0

        time.sleep(0.01)

    if loopback_stream:
        try:
            loopback_stream.stop_stream()
            loopback_stream.close()
        except Exception:
            pass

    if mic_stream:
        try:
            mic_stream.stop_stream()
            mic_stream.close()
        except Exception:
            pass

    p.terminate()

def transcribe_live_chunk(samples, sample_rate, speaker):
    model = get_whisper()
    if not model or len(samples) == 0:
        return

    if sample_rate != 16000:
        target_len = int(len(samples) * (16000 / sample_rate))
        if target_len > 0:
            indices = np.linspace(0, len(samples) - 1, target_len)
            samples = np.interp(indices, np.arange(len(samples)), samples).astype(np.float32)

    try:
        segments, info = model.transcribe(samples, beam_size=1, language="es")
        text = " ".join([s.text.strip() for s in segments]).strip()
        if text:
            log_event({
                "type": "segment",
                "speaker": speaker,
                "text": text,
                "language": info.language,
                "duration": round(len(samples) / 16000.0, 2)
            })
    except Exception:
        pass

def process_batch_file(file_path, job_id, source_lang="auto", target_lang="es"):
    model = get_whisper()
    if not model:
        log_event({"type": "batch_error", "jobId": job_id, "error": "Modelo Whisper no disponible"})
        return

    try:
        log_event({"type": "batch_status", "jobId": job_id, "status": "decoding"})
        audio_np = decode_file_to_np(file_path)
        if len(audio_np) == 0:
            log_event({"type": "batch_error", "jobId": job_id, "error": "No se pudo decodificar el archivo multimedia"})
            return

        duration_sec = len(audio_np) / 16000.0
        log_event({"type": "batch_status", "jobId": job_id, "status": "transcribing", "duration": round(duration_sec, 2)})

        lang_arg = None if source_lang == "auto" else source_lang
        segments, info = model.transcribe(audio_np, beam_size=2, language=lang_arg)

        results = []
        for s in segments:
            results.append({
                "start": round(s.start, 3),
                "end": round(s.end, 3),
                "text": s.text.strip()
            })

        log_event({
            "type": "batch_completed",
            "jobId": job_id,
            "detectedLanguage": info.language,
            "duration": round(duration_sec, 2),
            "segments": results
        })
    except Exception as e:
        log_event({"type": "batch_error", "jobId": job_id, "error": str(e)})

def main():
    global is_recording, target_pid
    log_event({"type": "ready", "whisperAvailable": HAS_WHISPER})

    capture_thread = None

    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except Exception:
            continue

        action = msg.get("action")

        if action == "get_processes":
            procs = get_processes()
            log_event({"type": "processes", "data": procs})

        elif action == "start_capture":
            target_pid = msg.get("targetPid", 0)
            if not is_recording:
                is_recording = True
                capture_thread = threading.Thread(target=run_audio_capture, daemon=True)
                capture_thread.start()
                log_event({"type": "capture_started", "targetPid": target_pid})

        elif action == "stop_capture":
            is_recording = False
            log_event({"type": "capture_stopped"})

        elif action == "transcribe_file":
            file_path = msg.get("filePath")
            job_id = msg.get("jobId")
            source_lang = msg.get("sourceLang", "auto")
            target_lang = msg.get("targetLang", "es")
            threading.Thread(
                target=process_batch_file,
                args=(file_path, job_id, source_lang, target_lang),
                daemon=True
            ).start()

        elif action == "quit":
            is_recording = False
            break

if __name__ == "__main__":
    main()
