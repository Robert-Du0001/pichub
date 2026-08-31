package bootstrap

import (
	contractsfoundation "github.com/goravel/framework/contracts/foundation"
	"github.com/goravel/framework/foundation"
	"pichub/app/facades"
	"pichub/config"
	"pichub/routes"
)

func Boot() contractsfoundation.Application {
	return foundation.Setup().
		WithJobs(Jobs).
		WithMigrations(Migrations).
		WithRouting(func() {
			routes.Api()
			routes.Web()
		}).
		WithProviders(Providers).
		WithConfig(config.Boot).
		WithRunners(func() []contractsfoundation.Runner {
			return []contractsfoundation.Runner{
				NewSocketRouteRunner(facades.Config(), facades.Route()),
			}
		}).
		Create()
}
