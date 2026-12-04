#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <audioclientactivationparams.h>
#include <audiopolicy.h>
#include <functiondiscoverykeys_devpkey.h>
#include <wrl.h>
#include <wrl/implements.h>
#include <nemo_speech/asr.h>
#include <atomic>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <filesystem>
#include <fstream>
#include <functional>
#include <memory>
#include <sstream>
#include <iostream>
#include <map>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

using Microsoft::WRL::ComPtr;
using Clock = std::chrono::steady_clock;
static std::atomic<bool> stopping{false};
static std::mutex outputMutex;
static std::mutex inferenceMutex;
static std::string utf8(const std::wstring& s) {
  if (s.empty()) return {};
  const int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0, nullptr, nullptr);
  std::string out(n, 0); WideCharToMultiByte(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), out.data(), n, nullptr, nullptr); return out;
}
static std::wstring wide(const std::string& s) {
  const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
  std::wstring out(n, 0); MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), out.data(), n); return out;
}
static std::string q(const std::string& s) {
  std::string out = "\""; const char* hex = "0123456789abcdef";
  for (unsigned char c : s) {
    if (c == '"' || c == '\\') { out += '\\'; out += c; }
    else if (c < 32) { out += "\\u00"; out += hex[c >> 4]; out += hex[c & 15]; }
    else out += c;
  } return out + '"';
}
static void emit(const std::string& s) { std::lock_guard<std::mutex> lock(outputMutex); std::cout << s << std::endl; }
static void hr(HRESULT value, const char* operation) {
  if (FAILED(value)) throw std::runtime_error(std::string(operation) + " (Windows " + std::to_string(static_cast<unsigned long>(value)) + ")");
}
static void asr(nemo_speech_asr_status value) {
  if (value != NEMO_SPEECH_ASR_OK) throw std::runtime_error(nemo_speech_asr_last_error());
}
static std::string friendly(IMMDevice* device) {
  ComPtr<IPropertyStore> store; hr(device->OpenPropertyStore(STGM_READ, &store), "Device properties");
  PROPVARIANT value; PropVariantInit(&value);
  hr(store->GetValue(PKEY_Device_FriendlyName, &value), "Device name");
  const std::string name = value.vt == VT_LPWSTR ? utf8(value.pwszVal) : "Audio";
  PropVariantClear(&value); return name;
}
static std::string deviceId(IMMDevice* device) {
  LPWSTR value = nullptr; hr(device->GetId(&value), "Device id");
  const std::string id = utf8(value); CoTaskMemFree(value); return id;
}
static void sources() {
  ComPtr<IMMDeviceEnumerator> devices;
  hr(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&devices)), "Audio devices");
  std::string json = "{\"type\":\"sources\",\"devices\":["; bool first = true;
  for (EDataFlow flow : {eCapture, eRender}) {
    ComPtr<IMMDevice> defaultDevice;std::string defaultId;
    if(SUCCEEDED(devices->GetDefaultAudioEndpoint(flow,eConsole,&defaultDevice)))defaultId=deviceId(defaultDevice.Get());
    ComPtr<IMMDeviceCollection> collection; hr(devices->EnumAudioEndpoints(flow, DEVICE_STATE_ACTIVE, &collection), "Enumerate audio");
    UINT count = 0; hr(collection->GetCount(&count), "Device count");
    for (UINT i = 0; i < count; ++i) {
      ComPtr<IMMDevice> device; hr(collection->Item(i, &device), "Device");
      if (!first) json += ','; first = false;
      json += "{\"id\":" + q(deviceId(device.Get())) + ",\"name\":" + q(friendly(device.Get())) +
        ",\"kind\":" + q(flow == eCapture ? "mic" : "system") + ",\"isDefault\":" + (deviceId(device.Get())==defaultId?"true":"false") + '}';
    }
  }
  json += "],\"processes\":["; first = true; std::map<DWORD, bool> seen;
  ComPtr<IMMDeviceCollection> outputs;
  hr(devices->EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE, &outputs), "Outputs");
  UINT outputsCount = 0; outputs->GetCount(&outputsCount);
  for (UINT d = 0; d < outputsCount; ++d) {
    ComPtr<IMMDevice> device; outputs->Item(d, &device);
    ComPtr<IAudioSessionManager2> manager;
    if (FAILED(device->Activate(__uuidof(IAudioSessionManager2), CLSCTX_ALL, nullptr, &manager))) continue;
    ComPtr<IAudioSessionEnumerator> sessions; if (FAILED(manager->GetSessionEnumerator(&sessions))) continue;
    int count = 0; sessions->GetCount(&count);
    for (int i = 0; i < count; ++i) {
      ComPtr<IAudioSessionControl> control; sessions->GetSession(i, &control);
      ComPtr<IAudioSessionControl2> session; if (FAILED(control.As(&session))) continue;
      DWORD pid = 0; session->GetProcessId(&pid); if (!pid || seen[pid] || pid == GetCurrentProcessId()) continue;
      seen[pid] = true; std::string name = "Programa " + std::to_string(pid);
      HANDLE process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, pid);
      if (!process) continue;
      if (WaitForSingleObject(process, 0) != WAIT_TIMEOUT) { CloseHandle(process); continue; }
      if (process) {
        wchar_t filename[32768]; DWORD length = 32768;
        if (QueryFullProcessImageNameW(process, 0, filename, &length)) name = utf8(std::filesystem::path(filename).filename().wstring());
        CloseHandle(process);
      }
      if (!first) json += ','; first = false;
      json += "{\"pid\":" + std::to_string(pid) + ",\"name\":" + q(name) + '}';
    }
  }
  emit(json + "]}");
}

class Activation final : public Microsoft::WRL::RuntimeClass<Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>, IActivateAudioInterfaceCompletionHandler, Microsoft::WRL::FtmBase> {
public:
  HANDLE event = CreateEvent(nullptr, FALSE, FALSE, nullptr);
  HRESULT result = E_PENDING; ComPtr<IAudioClient> client;
  ~Activation() { if (event) CloseHandle(event); }
  STDMETHOD(ActivateCompleted)(IActivateAudioInterfaceAsyncOperation* operation) override {
    ComPtr<IUnknown> object; HRESULT activated = E_FAIL;
    result = operation->GetActivateResult(&activated, &object);
    if (SUCCEEDED(result)) result = activated;
    if (SUCCEEDED(result)) result = object.As(&client);
    SetEvent(event); return S_OK;
  }
};
struct Capture {
  ComPtr<IAudioClient> client; ComPtr<IAudioCaptureClient> reader;
  WAVEFORMATEX* format = nullptr; bool started = false;
  HANDLE targetProcess = nullptr;
  ~Capture() { if (started) client->Stop(); if (format) CoTaskMemFree(format); if(targetProcess)CloseHandle(targetProcess); }
  void open(const std::string& source, const std::string& id, DWORD pid) {
    if (source == "process") {
      if (!pid) throw std::runtime_error("Selecciona un programa válido");
      targetProcess = OpenProcess(SYNCHRONIZE, FALSE, pid);
      if (!targetProcess) throw std::runtime_error("No se puede acceder al programa elegido; actualiza la lista de fuentes");
      AUDIOCLIENT_ACTIVATION_PARAMS params{};
      params.ActivationType = AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
      params.ProcessLoopbackParams.TargetProcessId = pid;
      params.ProcessLoopbackParams.ProcessLoopbackMode = PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
      PROPVARIANT property{}; property.vt = VT_BLOB;
      property.blob.cbSize = sizeof(params); property.blob.pBlobData = reinterpret_cast<BYTE*>(&params);
      auto callback = Microsoft::WRL::Make<Activation>(); ComPtr<IActivateAudioInterfaceAsyncOperation> operation;
      hr(ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK, __uuidof(IAudioClient), &property, callback.Get(), &operation), "Captura por programa (requiere Windows compatible)");
      if (WaitForSingleObject(callback->event, 10000) != WAIT_OBJECT_0) throw std::runtime_error("El programa no respondió a la captura");
      hr(callback->result, "Activar captura por programa"); client = callback->client;
      format = static_cast<WAVEFORMATEX*>(CoTaskMemAlloc(sizeof(WAVEFORMATEX)));
      *format = {}; format->wFormatTag = WAVE_FORMAT_PCM; format->nChannels = 2; format->nSamplesPerSec = 44100;
      format->wBitsPerSample = 16; format->nBlockAlign = 4; format->nAvgBytesPerSec = 176400;
    } else {
      ComPtr<IMMDeviceEnumerator> devices; ComPtr<IMMDevice> device;
      hr(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&devices)), "Audio devices");
      if (id.empty()) hr(devices->GetDefaultAudioEndpoint(source == "mic" ? eCapture : eRender, eConsole, &device), "Dispositivo predeterminado");
      else hr(devices->GetDevice(wide(id).c_str(), &device), "Dispositivo elegido");
      hr(device->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, &client), "Activar audio");
      hr(client->GetMixFormat(&format), "Formato de audio");
    }
    if (format->nSamplesPerSec < 8000 || format->nSamplesPerSec > 96000) throw std::runtime_error("Selecciona un dispositivo configurado entre 8 y 96 kHz");
    hr(client->Initialize(AUDCLNT_SHAREMODE_SHARED, source == "mic" ? 0 : AUDCLNT_STREAMFLAGS_LOOPBACK, 1000000, 0, format, nullptr), "Inicializar captura");
    hr(client->GetService(IID_PPV_ARGS(&reader)), "Leer audio");
    hr(client->Start(), "Iniciar audio"); started = true;
  }
  std::vector<float> read() {
    if(targetProcess && WaitForSingleObject(targetProcess,0)==WAIT_OBJECT_0)throw std::runtime_error("La aplicación elegida se cerró; selecciona otra fuente e inicia una nueva sesión");
    UINT frames = 0; hr(reader->GetNextPacketSize(&frames), "Estado del dispositivo");
    if (!frames) return {};
    BYTE* data = nullptr; DWORD flags = 0; hr(reader->GetBuffer(&data, &frames, &flags, nullptr, nullptr), "Leer dispositivo");
    std::vector<float> mono(frames, 0.f);
    const bool floating = format->wFormatTag == WAVE_FORMAT_IEEE_FLOAT ||
      (format->wFormatTag == WAVE_FORMAT_EXTENSIBLE && IsEqualGUID(reinterpret_cast<WAVEFORMATEXTENSIBLE*>(format)->SubFormat, KSDATAFORMAT_SUBTYPE_IEEE_FLOAT));
    if (!(flags & AUDCLNT_BUFFERFLAGS_SILENT)) {
      for (UINT i = 0; i < frames; ++i) for (WORD c = 0; c < format->nChannels; ++c) {
        const BYTE* p = data + i * format->nBlockAlign + c * format->wBitsPerSample / 8; float value = 0;
        if (floating && format->wBitsPerSample == 32) std::memcpy(&value, p, 4);
        else if (!floating && format->wBitsPerSample == 16) { int16_t v; std::memcpy(&v, p, 2); value = v / 32768.f; }
        else if (!floating && format->wBitsPerSample == 32) { int32_t v; std::memcpy(&v, p, 4); value = v / 2147483648.f; }
        else if (!floating && format->wBitsPerSample == 24) { int32_t v = p[0] | (p[1] << 8) | (p[2] << 16); if (v & 0x800000) v |= ~0xffffff; value = v / 8388608.f; }
        else { reader->ReleaseBuffer(frames); throw std::runtime_error("Formato de dispositivo no compatible"); }
        if (std::isfinite(value)) mono[i] += value / format->nChannels;
      }
    }
    hr(reader->ReleaseBuffer(frames), "Liberar audio"); return mono;
  }
};

struct Recognizer {
  nemo_speech_asr_recognizer* recognizer = nullptr;
  nemo_speech_asr_stream* stream = nullptr;
  bool ownsModel = true;
  std::string source = "file";
  std::string activeLanguage;
  std::string lastDetectedLanguage;
  std::string inputId, epoch;
  std::atomic<uint64_t> configurationVersion{0};
  std::atomic<double> speechSeconds{0};
  double baseOffset = 0, consumed = 0;
  bool sawFinal = false;
  bool emitResults = true;
  std::string metadata() const {
    return inputId.empty() ? "" : ",\"inputId\":"+q(inputId)+",\"configurationVersion\":"+std::to_string(configurationVersion.load())+",\"speechSeconds\":"+std::to_string(speechSeconds.load());
  }
  double utteranceStart = 0; uint64_t index = 0; std::string previous;
  ~Recognizer() { std::lock_guard<std::mutex> lock(inferenceMutex);if (stream) nemo_speech_asr_stream_close(stream); if (recognizer && ownsModel) nemo_speech_asr_destroy(recognizer); }
  void open(const std::string& model, const std::string& language, int context = 6, int silence = 600) {
    nemo_speech_asr_backend_config backend{sizeof(backend), 0};
    nemo_speech_asr_model_config weights{sizeof(weights), model.c_str(), "Nemotron 3.5"};
    nemo_speech_asr_endpointing_config endpoint{sizeof(endpoint), true, false, silence};
    nemo_speech_asr_streaming_config streaming{sizeof(streaming), .16f, 0.f, 0.f, context};
    nemo_speech_asr_recognizer_config config{}; config.size = sizeof(config);
    config.backend = &backend; config.model = &weights; config.endpointing = &endpoint; config.streaming = &streaming;
    // Vulkan model is shared; serialize inference instead of concurrent microbatches.
    asr(nemo_speech_asr_create(&config, &recognizer));
    start(language);
  }
  void share(nemo_speech_asr_recognizer* model, const std::string& language) { recognizer=model;ownsModel=false;start(language); }
  void start(const std::string& language) {
    activeLanguage=language;
    auto options = nemo_speech_asr_recognition_options_default();
    options.language_code = activeLanguage.c_str(); options.interim_results = true;
    options.enable_word_time_offsets = true; options.enable_automatic_punctuation = true;
    asr(nemo_speech_asr_streaming_recognize(recognizer, &options, &stream));
  }
  void drain() {
    while (true) {
      nemo_speech_asr_result* result = nullptr; asr(nemo_speech_asr_stream_next(stream, &result));
      if (!result) break;
      const bool final = nemo_speech_asr_result_is_final(result);
      const char* value = nemo_speech_asr_result_transcript(result, 0);
      const std::string text = value ? value : "";
      double start = utteranceStart, end = nemo_speech_asr_result_audio_processed(result);
      const size_t words = nemo_speech_asr_result_word_count(result, 0);
      if (words) { start = nemo_speech_asr_result_word_start_time(result, 0, 0) / 1000.0; end = nemo_speech_asr_result_word_end_time(result, 0, words - 1) / 1000.0; }
      if (!text.empty() && (text != previous || final)) {
        const auto languageCount=nemo_speech_asr_result_language_count(result,0);
        const char* lang = languageCount ? nemo_speech_asr_result_language_code(result, 0, languageCount-1) : "";
        if(lang&&*lang)lastDetectedLanguage=lang;
        if((!lang||!*lang)&&activeLanguage!="auto")lang=activeLanguage.c_str();
        if((!lang||!*lang)&&activeLanguage=="auto")lang=lastDetectedLanguage.c_str();
        if(emitResults)emit("{\"type\":\"segment\",\"source\":"+q(source)+",\"id\":" + q(epoch+std::to_string(index)) + ",\"text\":" + q(text) +
          ",\"startTime\":" + std::to_string(baseOffset+start) + ",\"endTime\":" + std::to_string(baseOffset+std::max(start, end)) +
          ",\"isPartial\":" + (final ? "false" : "true") + ",\"language\":" + q(lang ? lang : "") + metadata() + '}');
        previous = text;
      }
      if (final) { ++index; previous.clear(); utteranceStart = end; sawFinal = true; }
      nemo_speech_asr_result_destroy(result);
    }
  }
  void push(const std::vector<float>& audio, int rate) { std::lock_guard<std::mutex> lock(inferenceMutex);double energy=0;for(float v:audio)energy+=v*v;const double seconds=double(audio.size())/rate;consumed+=seconds;if(!audio.empty()&&std::sqrt(energy/audio.size())>.008)speechSeconds.store(speechSeconds.load()+seconds); asr(nemo_speech_asr_stream_push_f32(stream, audio.data(), audio.size(), rate)); drain(); }
  void finish() { std::lock_guard<std::mutex> lock(inferenceMutex); asr(nemo_speech_asr_stream_finish(stream)); drain(); }
  void reset(const std::string& language, uint64_t version, bool flush) {
    std::lock_guard<std::mutex> lock(inferenceMutex);
    if(flush){asr(nemo_speech_asr_stream_finish(stream));drain();}
    if(!previous.empty())++index;
    nemo_speech_asr_stream_close(stream);stream=nullptr;baseOffset+=consumed;consumed=0;utteranceStart=0;previous.clear();sawFinal=false;configurationVersion=version;start(language);
  }
};

static void file(Recognizer& recognizer, const std::string& path, bool paced=false, std::atomic_bool* localStop=nullptr, std::function<void(Recognizer&,bool)> control={}) {
  std::ifstream input(std::filesystem::u8path(path), std::ios::binary);
  char riff[12]; input.read(riff, 12);
  if (!input || std::memcmp(riff, "RIFF", 4) || std::memcmp(riff + 8, "WAVE", 4)) throw std::runtime_error("WAV inválido");
  uint16_t encoding = 0, channels = 0, bits = 0; uint32_t rate = 0, bytes = 0;
  while (input) {
    char id[4]; uint32_t size = 0; input.read(id, 4); input.read(reinterpret_cast<char*>(&size), 4); if (!input) break;
    if (!std::memcmp(id, "fmt ", 4)) {
      if (size < 16 || size > 1024) throw std::runtime_error("Formato WAV inválido");
      std::vector<char> fmt(size); input.read(fmt.data(), size);
      std::memcpy(&encoding, fmt.data(), 2); std::memcpy(&channels, fmt.data()+2, 2); std::memcpy(&rate, fmt.data()+4, 4); std::memcpy(&bits, fmt.data()+14, 2);
    } else if (!std::memcmp(id, "data", 4)) { bytes = size; break; }
    else input.seekg(size, std::ios::cur);
    if (size & 1) input.seekg(1, std::ios::cur);
  }
  if (encoding != 1 || channels != 1 || bits != 16 || rate != 16000 || !bytes) throw std::runtime_error("Se requiere WAV PCM16 mono 16 kHz");
  const auto audioStart=Clock::now();
  uint64_t read = 0; std::vector<int16_t> pcm(2560); // bounded 160 ms
  while (read < bytes && !stopping && !(localStop && localStop->load())) {
    const auto count = static_cast<std::streamsize>(std::min<uint64_t>(pcm.size()*2, bytes-read));
    input.read(reinterpret_cast<char*>(pcm.data()), count); const auto actual = input.gcount();
    if (actual != count) throw std::runtime_error("Archivo WAV truncado");
    read += actual; std::vector<float> audio(actual/2);
    for (size_t i=0; i<audio.size(); ++i) audio[i]=pcm[i]/32768.f;
    if(paced)std::this_thread::sleep_until(audioStart+std::chrono::milliseconds(read*1000/32000));
    if(control)control(recognizer,false);
    recognizer.push(audio, 16000);
    if(control)control(recognizer,false);
    emit("{\"type\":\"progress\",\"source\":"+q(recognizer.source)+",\"progress\":" + std::to_string(read*100.0/bytes) + '}');
  }
}
static void live(Recognizer& recognizer, const std::map<std::string,std::string>& args, std::atomic_bool* localStop=nullptr, std::function<void(Recognizer&,bool)> control={}) {
  Capture capture; capture.open(args.at("source"), args.count("device") ? args.at("device") : "", args.count("pid") ? std::stoul(args.at("pid")) : 0);
  const int rate = capture.format->nSamplesPerSec;
  std::mutex mutex; std::condition_variable available; std::deque<std::vector<float>> queue;
  size_t queued = 0; bool ended = false; std::exception_ptr failure;
  std::thread producer([&] {
    CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    try {
      auto idle = Clock::now(); auto telemetry = idle;
      while (!stopping && !(localStop && localStop->load())) {
        auto audio = capture.read(); const auto now = Clock::now();
        if (audio.empty() && std::chrono::duration<double>(now-idle).count() >= .05) { audio.assign(rate/20,0.f); idle=now; }
        else if (!audio.empty()) idle=now;
        if (audio.empty()) { Sleep(5); continue; }
        if (std::chrono::duration<double>(now-telemetry).count() > .1) {
          double sum=0; for(float sample:audio)sum+=sample*sample;
          emit("{\"type\":\"level\",\"source\":"+q(recognizer.source)+",\"level\":"+std::to_string(std::min(1.,std::sqrt(sum/audio.size())*4))+recognizer.metadata()+"}"); telemetry=now;
        }
        { std::lock_guard<std::mutex> lock(mutex);
          if (queued+audio.size() > static_cast<size_t>(rate*5)) throw std::runtime_error("La GPU no mantiene el ritmo: cola de audio llena");
          queued+=audio.size(); queue.push_back(std::move(audio)); }
        available.notify_one();
      }
    } catch (...) { std::lock_guard<std::mutex> lock(mutex); failure=std::current_exception();if(localStop)*localStop=true;else stopping=true; }
    { std::lock_guard<std::mutex> lock(mutex); ended=true; } available.notify_one(); CoUninitialize();
  });
  emit("{\"type\":\"listening\",\"source\":"+q(recognizer.source)+",\"backend\":\"vulkan\""+recognizer.metadata()+"}");
  try {
    while (true) {
      std::vector<float> audio;
      { std::unique_lock<std::mutex> lock(mutex); available.wait(lock,[&]{return ended||!queue.empty();});
        if(queue.empty() || (localStop && localStop->load()))break; audio=std::move(queue.front());queue.pop_front();queued-=audio.size(); }
      double energy=0;for(float v:audio)energy+=v*v;
      const bool quiet=audio.empty() || std::sqrt(energy/audio.size())<.008;
      if(control)control(recognizer,quiet);
      recognizer.push(audio,rate);
      if(control)control(recognizer,quiet);
    }
    producer.join(); if(failure)std::rethrow_exception(failure);
  } catch (...) {if(localStop)*localStop=true;else stopping=true; producer.joinable()?producer.join():void(); throw; }
}
#include "dynamic-inputs.h"
static void monitorAudio(const std::map<std::string,std::string>& args) {
  const auto source=args.at("source"); Capture capture;
  capture.open(source,args.count("device")?args.at("device"):"",args.count("pid")?std::stoul(args.at("pid")):0);
  emit("{\"type\":\"listening\",\"source\":"+q(source)+"}");
  const auto deadline=Clock::now()+std::chrono::seconds(8);auto last=Clock::now();double sum=0;size_t samples=0;
  while(!stopping && Clock::now()<deadline){
    const auto audio=capture.read();const auto now=Clock::now();
    for(float sample:audio)sum+=sample*sample;samples+=audio.size();
    if(now-last>=std::chrono::milliseconds(80)){
      const double level=samples==0?0:std::min(1.,std::sqrt(sum/samples)*4);sum=0;samples=0;
      emit("{\"type\":\"level\",\"source\":"+q(source)+",\"level\":"+std::to_string(level)+"}");last=now;
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(5));
  }
}
int wmain(int argc, wchar_t** argv) {
  try {
    hr(CoInitializeEx(nullptr, COINIT_MULTITHREADED), "COM");
    if (argc==2 && std::wstring(argv[1])==L"--sources") { sources(); CoUninitialize(); return 0; }
    std::map<std::string,std::string> args;
    for(int i=1;i+1<argc;i+=2)args[utf8(argv[i]).substr(2)]=utf8(argv[i+1]);
    if(!args.count("test-audio")&&(!args.count("model")||!args.count("language")))throw std::runtime_error("Modelo e idioma requeridos");
    if(args.count("dynamic")){dynamicSession(args);CoUninitialize();return 0;}
    const bool stopOnOwnerExit=args.count("managed") || !args.count("file");
    std::thread([stopOnOwnerExit]{std::string command;while(std::getline(std::cin,command))if(command=="stop"){stopping=true;return;} if(stopOnOwnerExit)stopping=true; }).detach();
    if(args.count("test-audio")){
      if(args.count("also-mic")){
        std::exception_ptr failure;std::mutex mutex;
        auto run=[&](const std::map<std::string,std::string>& options){CoInitializeEx(nullptr,COINIT_MULTITHREADED);try{monitorAudio(options);}catch(...){std::lock_guard<std::mutex> lock(mutex);if(!failure)failure=std::current_exception();stopping=true;}CoUninitialize();};
        auto mic=args;mic["source"]="mic";mic["device"]=args.at("also-mic");mic["pid"]="0";
        std::thread first([&]{run(args);}),second([&]{run(mic);});first.join();second.join();if(failure)std::rethrow_exception(failure);
      }else monitorAudio(args);
      emit("{\"type\":\"completed\"}");CoUninitialize();return 0;
    }
    const bool dual=args.count("also-mic")||args.count("also-file");
    Recognizer recognizer;recognizer.source=args.count("file")?"file":args.at("source");recognizer.open(args.at("model"),args.at("language"),args.count("context")?std::stoi(args.at("context")):6,args.count("silence-ms")?std::stoi(args.at("silence-ms")):600);
    emit("{\"type\":\"ready\",\"backend\":\"vulkan\"}");
    if(dual && !stopping){
      Recognizer microphone;microphone.source="mic";microphone.share(recognizer.recognizer,args.at("language"));
      std::exception_ptr failure;std::mutex failureMutex;
      auto run=[&](Recognizer& input,const std::map<std::string,std::string>& options){
        CoInitializeEx(nullptr,COINIT_MULTITHREADED);
        try{if(options.count("file"))file(input,options.at("file"),options.count("pace")>0);else live(input,options);input.finish();}
        catch(...){std::lock_guard<std::mutex> lock(failureMutex);if(!failure)failure=std::current_exception();stopping=true;}
        CoUninitialize();
      };
      auto micArgs=args;micArgs["source"]="mic";micArgs["pid"]="0";micArgs["device"]=args.count("also-mic")?args.at("also-mic"):"";
      micArgs.erase("file");if(args.count("also-file"))micArgs["file"]=args.at("also-file");
      std::thread first([&]{run(recognizer,args);});std::thread second([&]{run(microphone,micArgs);});
      first.join();second.join();if(failure)std::rethrow_exception(failure);
    }else{if(!stopping){if(args.count("file"))file(recognizer,args.at("file"),args.count("pace")>0);else live(recognizer,args);}recognizer.finish();}
    emit(std::string("{\"type\":\"")+(stopping?"stopped":"completed")+"\"}");
    CoUninitialize(); return 0;
  } catch(const std::exception& error) { emit("{\"type\":\"error\",\"error\":"+q(error.what())+"}"); return 1; }
}
