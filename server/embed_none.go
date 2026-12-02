//go:build !portable

package main

import "io/fs"

func embeddedWebDataFS() (webFS fs.FS, dataFS fs.FS, isPortable bool) {
	return nil, nil, false
}
