package main

import (
	"pichub/bootstrap"
)

func main() {
	app := bootstrap.Boot()

	app.Start()
}
