//go:build portable

package main

import (
	"embed"
	"io/fs"
)

//go:embed all:embedded_assets
var portableAssets embed.FS

func embeddedWebDataFS() (webFS fs.FS, dataFS fs.FS, isPortable bool) {
	w, errW := fs.Sub(portableAssets, "embedded_assets/web")
	d, errD := fs.Sub(portableAssets, "embedded_assets/data")
	if errW != nil || errD != nil {
		return nil, nil, false
	}
	return w, d, true
}
