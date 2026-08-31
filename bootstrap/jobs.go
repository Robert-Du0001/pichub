package bootstrap

import (
	"github.com/goravel/framework/contracts/queue"

	"pichub/app/jobs"
)

func Jobs() []queue.Job {
	return []queue.Job{
		&jobs.ScanFolder{},
	}
}
