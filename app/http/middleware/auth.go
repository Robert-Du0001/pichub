package middleware

import (
	"sync"

	"pichub/app/facades"
	"pichub/app/http/response"
	"pichub/app/models"

	"github.com/goravel/framework/contracts/http"
	"github.com/goravel/framework/errors"
)

type Auth struct{}

func (m *Auth) Signature() string {
	return "Auth"
}

// userCreateMu 用户自动注册用的互斥锁：串行化「查询-创建」临界区，
// 防止多个请求同时首次访问同一 fn_id 时重复插入（fn_id 有唯一索引）。
// 注意：锁只对本进程内有效；多实例部署时需额外处理唯一键冲突。
var userCreateMu sync.Mutex

// getUserOrCreate 按 fn_id 查找用户，不存在则自动注册。
// 创建过程加锁 + 双重检查，避免并发重复创建。
func getUserOrCreate(fnID string) (models.User, error) {
	var user models.User

	// 第一层检查：已注册用户的大多数请求走这里，不加锁
	if err := facades.Orm().Query().Where("fn_id", fnID).FirstOrFail(&user); err == nil {
		return user, nil
	} else if !errors.Is(err, errors.OrmRecordNotFound) {
		return user, err
	}

	// 未找到 → 加锁进入临界区
	userCreateMu.Lock()
	defer userCreateMu.Unlock()

	// 双重检查：等待锁期间，别的请求可能已创建成功
	if err := facades.Orm().Query().Where("fn_id", fnID).FirstOrFail(&user); err == nil {
		return user, nil
	} else if !errors.Is(err, errors.OrmRecordNotFound) {
		return user, err
	}

	user = models.User{FnID: fnID}
	if err := facades.Orm().Query().Save(&user); err != nil {
		return user, err
	}

	return user, nil
}

func (m *Auth) Handle(ctx http.Context) {
	FnUserHeader := models.FnUserHeaderT{
		UserID:   ctx.Request().Header("X-Trim-Userid", "0"),
		IsAdmin:  ctx.Request().Header("X-Trim-Isadmin", "false"),
		UserName: ctx.Request().Header("X-Trim-Username", ""),
	}

	if FnUserHeader.UserID == "0" {
		_ = response.Unauthorized(ctx, "E1").Abort()
		return
	}

	// 判断此用户是否已存在，若不存在则自动注册（内部加锁防并发重复创建）
	user, err := getUserOrCreate(FnUserHeader.UserID)
	if err != nil {
		_ = response.Unauthorized(ctx, "E2").Abort()
		return
	}

	ctx.WithValue(models.FnUser, FnUserHeader)
	ctx.WithValue(models.UserID, user.ID)

	ctx.Request().Next()
}
