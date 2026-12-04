// Included after Recognizer/Capture: one model, independently owned inputs.
// Control protocol is bounded TSV; UTF-8 device identifiers are hex encoded.
struct InputConfiguration {
  std::string id, source="off", device, language="auto", mode="fixed";
  DWORD pid=0;uint64_t version=0;
};
static std::string unhex(const std::string& value) {
  if(value.size()%2 || value.size()>131072)throw std::runtime_error("Identificador de dispositivo inválido");
  std::string result;
  auto digit=[](char c)->int{if(c>='0'&&c<='9')return c-'0';if(c>='a'&&c<='f')return c-'a'+10;if(c>='A'&&c<='F')return c-'A'+10;throw std::runtime_error("Control inválido");};
  for(size_t i=0;i<value.size();i+=2)result+=char(digit(value[i])*16+digit(value[i+1]));
  return result;
}
class DynamicInput {
  nemo_speech_asr_recognizer* model; Clock::time_point origin;
  std::mutex mutex;InputConfiguration desired;std::thread worker;
  std::atomic_bool stopped{true},running{false};uint64_t epoch=0;
  std::string sample;bool paced;
  void notify(const InputConfiguration& config,const std::string& status,const std::string& error="") {
    emit("{\"type\":\"input-state\",\"inputId\":"+q(config.id)+",\"source\":"+q(config.source)+",\"configurationVersion\":"+std::to_string(config.version)+",\"status\":"+q(status)+",\"error\":"+q(error)+"}");
  }
public:
  DynamicInput(nemo_speech_asr_recognizer* model,Clock::time_point origin,std::string sample,bool paced):model(model),origin(origin),sample(std::move(sample)),paced(paced){}
  ~DynamicInput(){stop();}
  void stop(){stopped=true;if(worker.joinable())worker.join();running=false;}
  void configure(const InputConfiguration& next) {
    InputConfiguration old;{std::lock_guard<std::mutex> lock(mutex);old=desired;}
    const bool reconnect=!running || old.source!=next.source || old.device!=next.device || old.pid!=next.pid;
    if(next.source=="off" || reconnect)stop();
    {std::lock_guard<std::mutex> lock(mutex);desired=next;}
    if(next.source=="off"){notify(next,"off");return;}
    if(!reconnect){notify(next,"reconfiguring");return;}
    stopped=false;running=true;const auto instance=++epoch;notify(next,"connecting");
    worker=std::thread([this,next,instance]{
      CoInitializeEx(nullptr,COINIT_MULTITHREADED);
      try{
        Recognizer input;input.source=next.source;input.inputId=next.id;input.epoch=std::to_string(instance)+"-";input.configurationVersion=next.version;
        input.baseOffset=std::chrono::duration<double>(Clock::now()-origin).count();
        {std::lock_guard<std::mutex> lock(inferenceMutex);input.share(model,next.language);}
        auto applied=next;auto requestedAt=Clock::now(),quietSince=Clock::now();uint64_t pendingVersion=next.version;std::string pendingLanguage=next.language,pendingMode=next.mode;
        auto control=[&](Recognizer& recognizer,bool quiet){
          InputConfiguration wanted;{std::lock_guard<std::mutex> lock(mutex);wanted=desired;}
          if(wanted.version!=pendingVersion || wanted.language!=pendingLanguage || wanted.mode!=pendingMode){requestedAt=Clock::now();pendingVersion=wanted.version;pendingLanguage=wanted.language;pendingMode=wanted.mode;}
          const bool changed=wanted.version!=applied.version || wanted.language!=applied.language || wanted.mode!=applied.mode;
          if(!quiet)quietSince=Clock::now();
          if(changed && (recognizer.sawFinal || (quiet && Clock::now()-quietSince>std::chrono::milliseconds(250)) || Clock::now()-requestedAt>std::chrono::seconds(2))){
            recognizer.reset(wanted.language,wanted.version,!recognizer.sawFinal||!recognizer.previous.empty());applied=wanted;notify(applied,"listening");
          }else if(recognizer.sawFinal && applied.language=="auto"){
            // Auto is reconsidered at utterance boundaries, never every token.
            recognizer.reset("auto",applied.version,!recognizer.previous.empty());
          }else if(!changed){
            recognizer.sawFinal=false;
          }
        };
        std::map<std::string,std::string> options{{"source",next.source},{"device",next.device},{"pid",std::to_string(next.pid)}};
        if(sample.empty())live(input,options,&stopped,control);
        else {emit("{\"type\":\"listening\",\"source\":"+q(input.source)+input.metadata()+"}");file(input,sample,paced,&stopped,control);}
        if(!stopped && !stopping)input.finish();
        notify(applied,"off");
      }catch(const std::exception& error){InputConfiguration current;{std::lock_guard<std::mutex> lock(mutex);current=desired;}notify(current,"error",error.what());}
      running=false;CoUninitialize();
    });
  }
};
static void dynamicSession(const std::map<std::string,std::string>& args) {
  struct Commands {std::mutex mutex;std::deque<std::string> lines;};
  auto commands=std::make_shared<Commands>();
  std::thread([commands]{std::string line;while(std::getline(std::cin,line)){if(line=="stop"){stopping=true;return;}std::lock_guard<std::mutex> lock(commands->mutex);
    for(const std::string prefix:{"input\toutput\t","input\tmic\t"})if(line.rfind(prefix,0)==0)commands->lines.erase(std::remove_if(commands->lines.begin(),commands->lines.end(),[&](const std::string& old){return old.rfind(prefix,0)==0;}),commands->lines.end());
    if(commands->lines.size()<64)commands->lines.push_back(line);else emit("{\"type\":\"control-error\",\"error\":\"Demasiados cambios pendientes\"}");
  }stopping=true;}).detach();
  Recognizer root;root.emitResults=false;root.open(args.at("model"),"en-US",args.count("context")?std::stoi(args.at("context")):6,args.count("silence-ms")?std::stoi(args.at("silence-ms")):600);
  // Compile the Vulkan path before opening real capture. No private audio is
  // acquired during this preparation and no warm-up result leaves the worker.
  for(int i=0;i<12&&!stopping;++i)root.push(std::vector<float>(2560,0.f),16000);
  nemo_speech_asr_stream_close(root.stream);root.stream=nullptr;
  if(stopping)return;
  emit("{\"type\":\"ready\",\"backend\":\"vulkan\",\"dynamic\":true}");
  const auto origin=Clock::now();const bool paced=args.count("pace")>0;
  DynamicInput output(root.recognizer,origin,args.count("dynamic-file-output")?args.at("dynamic-file-output"):"",paced);
  DynamicInput mic(root.recognizer,origin,args.count("dynamic-file-mic")?args.at("dynamic-file-mic"):"",paced);
  // Start inputs only after receiving the latest desired snapshot. A mic
  // disabled while the model was loading must never be opened.
  while(!stopping){
    std::string line;{std::lock_guard<std::mutex> lock(commands->mutex);if(!commands->lines.empty()){line=std::move(commands->lines.front());commands->lines.pop_front();}}
    if(line.empty()){Sleep(5);continue;}
    try{
      std::vector<std::string> fields;size_t start=0;for(size_t i=0;i<=line.size();++i)if(i==line.size()||line[i]=='\t'){fields.push_back(line.substr(start,i-start));start=i+1;}
      if(fields.size()!=8||fields[0]!="input"||(fields[1]!="output"&&fields[1]!="mic")||fields[5].size()>16||(fields[2]!="off"&&fields[2]!="mic"&&fields[2]!="system"&&fields[2]!="process")||(fields[6]!="fixed"&&fields[6]!="stable"&&fields[6]!="continuous"))throw std::runtime_error("Control de entrada inválido");
      InputConfiguration config;config.id=fields[1];config.source=fields[2];config.device=unhex(fields[3]);config.pid=std::stoul(fields[4]);config.language=fields[5];config.mode=fields[6];config.version=std::stoull(fields[7]);
      if((config.id=="mic"&&config.source!="mic"&&config.source!="off")||(config.id=="output"&&config.source=="mic"))throw std::runtime_error("Fuente de entrada inválida");
      (config.id=="mic"?mic:output).configure(config);
    }catch(const std::exception& error){emit("{\"type\":\"control-error\",\"error\":"+q(error.what())+"}");}
  }
  output.stop();mic.stop();emit("{\"type\":\"completed\"}");
}
