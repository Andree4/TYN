#define NOMINMAX
#include <windows.h>
#include <gdiplus.h>
#include <string>
#include <cmath>
using namespace Gdiplus;
static HANDLE parentProcess;
static int tick;
static LRESULT CALLBACK windowProc(HWND window, UINT message, WPARAM w, LPARAM l) {
  if (message == WM_TIMER) {
    if (!parentProcess || WaitForSingleObject(parentProcess, 0) != WAIT_TIMEOUT) DestroyWindow(window);
    else { ++tick; InvalidateRect(window, nullptr, FALSE); }
    return 0;
  }
  if (message == WM_PAINT) {
    PAINTSTRUCT paint; HDC dc = BeginPaint(window, &paint);
    Bitmap frame(360, 190); Graphics g(&frame); g.SetSmoothingMode(SmoothingModeAntiAlias);
    g.Clear(Color(255,17,17,19));
    Pen border(Color(255,52,52,57));
    GraphicsPath outline; outline.AddArc(0,0,32,32,180,90); outline.AddArc(327,0,32,32,270,90); outline.AddArc(327,157,32,32,0,90); outline.AddArc(0,157,32,32,90,90); outline.CloseFigure(); g.DrawPath(&border,&outline);
    FontFamily family(L"Segoe UI"); Font title(&family,24,FontStyleBold,UnitPixel), text(&family,13,FontStyleRegular,UnitPixel);
    StringFormat format; format.SetAlignment(StringAlignmentCenter);
    SolidBrush white(Color(255,244,244,245)), muted(Color(255,170,170,179));
    g.DrawString(L"T Y N",-1,&title,RectF(0,45,360,40),&format,&white);
    g.DrawString(L"Preparando tu espacio",-1,&text,RectF(0,96,360,24),&format,&muted);
    BOOL animations = TRUE; SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION,0,&animations,0);
    for(int i=0;i<3;++i) { float wave=animations ? (std::sin(tick*.21f-i*.9f)+1)/2 : 1; SolidBrush dot(Color(static_cast<BYTE>(70+185*wave),130,229,181)); g.FillEllipse(&dot,163.f+i*14,136.f-wave*3,5.f,5.f); }
    Graphics screen(dc); screen.DrawImage(&frame,0,0); EndPaint(window,&paint); return 0;
  }
  if (message == WM_ERASEBKGND) return 1;
  if (message == WM_DESTROY) { PostQuitMessage(0); return 0; }
  return DefWindowProcW(window,message,w,l);
}
int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,LPWSTR command,int) {
  const DWORD parent = wcstoul(command,nullptr,10);
  parentProcess=OpenProcess(SYNCHRONIZE,FALSE,parent); if(!parentProcess)return 1;
  ULONG_PTR token; GdiplusStartupInput startup; if(GdiplusStartup(&token,&startup,nullptr)!=Ok)return 1;
  WNDCLASSW cls{}; cls.lpfnWndProc=windowProc; cls.hInstance=instance; cls.lpszClassName=L"TYN.Portable.Loading"; cls.hCursor=LoadCursor(nullptr,IDC_ARROW); RegisterClassW(&cls);
  std::wstring title=L"TYN.Loading."+std::to_wstring(parent);
  HWND window=CreateWindowExW(WS_EX_TOOLWINDOW|WS_EX_TOPMOST,cls.lpszClassName,title.c_str(),WS_POPUP,(GetSystemMetrics(SM_CXSCREEN)-360)/2,(GetSystemMetrics(SM_CYSCREEN)-190)/2,360,190,nullptr,nullptr,instance,nullptr);
  if(window){SetWindowRgn(window,CreateRoundRectRgn(0,0,361,191,32,32),TRUE);SetTimer(window,1,33,nullptr);ShowWindow(window,SW_SHOWNOACTIVATE);MSG msg;while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}}
  GdiplusShutdown(token); CloseHandle(parentProcess);return 0;
}
