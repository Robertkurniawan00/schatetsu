//go:build !windows

package main

func runNativeDesktopWindow(_, _ string) bool {
	return false
}
