//go:build windows

package main

import (
	"os"
	"runtime"
	"syscall"
	"unsafe"

	"github.com/jchv/go-webview2"
)

var (
	user32DLL              = syscall.NewLazyDLL("user32.dll")
	gdi32DLL               = syscall.NewLazyDLL("gdi32.dll")
	user32ProcShowWindow   = user32DLL.NewProc("ShowWindow")
	user32ProcSetClassLong = user32DLL.NewProc("SetClassLongPtrW")
	user32ProcInvalidate   = user32DLL.NewProc("InvalidateRect")
	user32ProcUpdateWindow = user32DLL.NewProc("UpdateWindow")
	gdi32CreateSolidBrush  = gdi32DLL.NewProc("CreateSolidBrush")
)

const (
	swShowMaximized   = 3
	gclpHbrBackground = ^uintptr(9) // -10 (GCLP_HBRBACKGROUND)
	creamColorRefBGR  = 0x00F2F9FF  // #FFF9F2 in Win32 COLORREF (0x00BBGGRR)
)

// runNativeDesktopWindow hosts Schatetsu directly inside a standalone Win32 WebView2 window
// without opening an external web browser process.
func runNativeDesktopWindow(targetURL, dataPath string) bool {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	_ = os.MkdirAll(dataPath, 0o755)
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		Debug:     false,
		DataPath:  dataPath,
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title:  "Schatetsu — Polyglot Mecha Arena",
			Width:  1360,
			Height: 840,
			IconId: 1,
			Center: true,
		},
	})
	if w == nil {
		return false
	}
	defer w.Destroy()

	w.SetSize(1200, 700, webview2.HintMin)
	if hwnd := uintptr(w.Window()); hwnd != 0 {
		// Paint warm Schatetsu cream background immediately so Windows never flashes black on boot
		if brush, _, _ := gdi32CreateSolidBrush.Call(uintptr(creamColorRefBGR)); brush != 0 {
			_, _, _ = user32ProcSetClassLong.Call(hwnd, gclpHbrBackground, brush)
		}
		_, _, _ = user32ProcShowWindow.Call(hwnd, uintptr(swShowMaximized))
		_, _, _ = user32ProcInvalidate.Call(hwnd, 0, 1)
		_, _, _ = user32ProcUpdateWindow.Call(hwnd)
	}
	w.Navigate(targetURL)
	w.Run()
	return true
}

var _ = unsafe.Sizeof(0)
