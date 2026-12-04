#include <windows.h>
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

// The only inheritor of the job handle is this host. Parent stdin EOF and host
// crashes both close it, terminating only the process tree launched below.
static std::wstring quote(const std::wstring& value) {
  std::wstring out=L"\""; size_t slashes=0;
  for(wchar_t c:value) {
    if(c==L'\\'){++slashes;continue;}
    out.append(c==L'"'?slashes*2+1:slashes,L'\\');slashes=0;out+=c;
  }
  out.append(slashes*2,L'\\');out+=L'"';return out;
}
int wmain(int argc,wchar_t** argv) {
  if(argc<2)return 2;
  HANDLE job=CreateJobObjectW(nullptr,nullptr);
  if(!job)return 3;
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags=JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if(!SetInformationJobObject(job,JobObjectExtendedLimitInformation,&limits,sizeof(limits))){CloseHandle(job);return 4;}
  SECURITY_ATTRIBUTES attributes{sizeof(attributes),nullptr,TRUE};
  HANDLE input=CreateFileW(L"NUL",GENERIC_READ,FILE_SHARE_READ|FILE_SHARE_WRITE,&attributes,OPEN_EXISTING,0,nullptr);
  STARTUPINFOW startup{};startup.cb=sizeof(startup);startup.dwFlags=STARTF_USESTDHANDLES;
  startup.hStdInput=input;startup.hStdOutput=GetStdHandle(STD_OUTPUT_HANDLE);startup.hStdError=GetStdHandle(STD_ERROR_HANDLE);
  SetHandleInformation(startup.hStdOutput,HANDLE_FLAG_INHERIT,HANDLE_FLAG_INHERIT);
  SetHandleInformation(startup.hStdError,HANDLE_FLAG_INHERIT,HANDLE_FLAG_INHERIT);
  std::wstring command;for(int i=1;i<argc;++i){if(i>1)command+=L' ';command+=quote(argv[i]);}
  PROCESS_INFORMATION child{};
  if(!CreateProcessW(argv[1],command.data(),nullptr,nullptr,TRUE,CREATE_SUSPENDED|CREATE_NO_WINDOW,nullptr,nullptr,&startup,&child)){CloseHandle(input);CloseHandle(job);return 5;}
  CloseHandle(input);
  if(!AssignProcessToJobObject(job,child.hProcess)){TerminateProcess(child.hProcess,6);CloseHandle(child.hThread);CloseHandle(child.hProcess);CloseHandle(job);return 6;}
  ResumeThread(child.hThread);CloseHandle(child.hThread);
  std::atomic<bool> stopped{false};
  std::thread([&stopped]{std::string line;while(std::getline(std::cin,line)){if(line=="stop")break;}stopped=true;}).detach();
  while(!stopped && WaitForSingleObject(child.hProcess,50)==WAIT_TIMEOUT){}
  if(stopped)TerminateJobObject(job,0);
  WaitForSingleObject(child.hProcess,5000);
  DWORD code=1;GetExitCodeProcess(child.hProcess,&code);
  CloseHandle(child.hProcess);CloseHandle(job);
  ExitProcess(code); // Ends the detached stdin observer, including on child failure.
}
