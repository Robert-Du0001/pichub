package scopes

import "github.com/goravel/framework/contracts/database/orm"

// 限定用户查询
func User(id uint) func(methods orm.Query) orm.Query {
	return func(query orm.Query) orm.Query {
		return query.Where("user_id", id)
	}
}
