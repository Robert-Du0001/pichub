package middleware

import (
	"strings"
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

// userCreateMu 用户自动注册用的互斥锁：串行化本进程内的「插入」这一步。
// 多实例部署时锁管不到别的进程，那部分靠 users.fn_id 的唯一索引兜底（见 isUniqueViolation）。
var userCreateMu sync.Mutex

// isUniqueViolation 判断是否命中唯一索引冲突。
// goravel v1.18 的 errors 里只有 OrmRecordNotFound，没有「重复键」；gorm 的 ErrDuplicatedKey
// 又需要 TranslateError 才生效（框架没开），所以只能按各驱动的原始文案判断：
//
//	SQLite   : UNIQUE constraint failed: users.fn_id
//	MySQL    : Duplicate entry 'x' for key 'users.fn_id'
//	Postgres : duplicate key value violates unique constraint "users_fn_id_key"
func isUniqueViolation(err error) bool {
	if err == nil {
		return false
	}

	msg := strings.ToLower(err.Error())

	return strings.Contains(msg, "unique constraint failed") ||
		strings.Contains(msg, "duplicate entry") ||
		strings.Contains(msg, "duplicate key value violates unique constraint")
}

// getUserOrCreate 按 fn_id 查找用户，不存在则自动注册。
//
// 查询次数：已注册用户 1 次 SELECT；首次注册 1 次 SELECT + 1 次 INSERT。
// 并发（含多实例）下重复插入会命中唯一索引，此时不算失败，回查已有记录继续。
func getUserOrCreate(fnID string) (models.User, error) {
	var user models.User

	// 已注册用户的大多数请求走这里，只查一次、不加锁
	if err := facades.Orm().Query().Where("fn_id", fnID).FirstOrFail(&user); err == nil {
		return user, nil
	} else if !errors.Is(err, errors.OrmRecordNotFound) {
		return user, err
	}

	// 未注册：加锁后直接插入，不再重复 SELECT —— 并发窗口里的重复插入
	// 会被唯一索引挡住，走下面的冲突分支，成本比「再查一次」还低。
	userCreateMu.Lock()
	defer userCreateMu.Unlock()

	user = models.User{FnID: fnID}
	if err := facades.Orm().Query().Save(&user); err != nil {
		if isUniqueViolation(err) {
			// 别的进程/协程刚刚建好同一条记录，把这行查出来当结果用
			var existed models.User
			if lookupErr := facades.Orm().Query().Where("fn_id", fnID).FirstOrFail(&existed); lookupErr == nil {
				return existed, nil
			}
		}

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

	// 判断此用户是否已存在，若不存在则自动注册（内部加锁 + 唯一键冲突兜底）
	user, err := getUserOrCreate(FnUserHeader.UserID)
	if err != nil {
		_ = response.Unauthorized(ctx, "E2").Abort()
		return
	}

	ctx.WithValue(models.FnUser, FnUserHeader)
	ctx.WithValue(models.UserID, user.ID)

	ctx.Request().Next()
}
