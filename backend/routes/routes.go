// Package routes builds the HTTP app and registers every route.
package routes

import (
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/fiber/v2/middleware/recover"
	"github.com/gofiber/fiber/v2/utils"

	"github.com/thompsonmanda08/konza-tools/backend/config"
	"github.com/thompsonmanda08/konza-tools/backend/handlers"
	"github.com/thompsonmanda08/konza-tools/backend/services"
)

// New builds the app. Without a Lipila key there are no payment routes, and
// without an Anthropic key there is no writing help.
func New(cfg config.Config) *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:      "konza",
		BodyLimit:    64 * 1024, // user files never come here
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
		ProxyHeader:  cfg.ProxyHeader,
	})
	app.Use(recover.New())
	app.Use(cors.New(cors.Config{
		AllowOrigins: cfg.WebOrigin,
		AllowMethods: "GET,POST",
		AllowHeaders: "Content-Type",
		MaxAge:       3600,
	}))

	app.Get("/health", handlers.Health)

	if cfg.LipilaKey != "" {
		addPayments(app, handlers.Payments{
			Gateway: services.NewLipila(cfg.LipilaURL, cfg.LipilaKey),
			Price:   cfg.Price,
		})
	}
	if cfg.AnthropicKey != "" {
		addDrafts(app, handlers.Drafts{Writer: services.NewWriter(cfg.AnthropicKey)})
	}

	return app
}

// addDrafts registers the writing help. Each call costs us money before anyone
// pays, so there is a limit for one address and one for everybody together.
// shortcut: counts restart with the server, so also set a spend limit in the
// Anthropic Console, and move the counts to a shared store to run two servers.
func addDrafts(app *fiber.App, drafts handlers.Drafts) {
	app.Post("/cv/draft",
		limit(10, 10*time.Minute, func(c *fiber.Ctx) string { return c.IP() }),
		limit(200, 24*time.Hour, func(*fiber.Ctx) string { return "everybody" }),
		drafts.Create)
}

// addPayments registers the payment routes. The limits stop people from
// flooding a stranger's phone with prompts. The IP limits are loose because
// mobile networks put many users behind one address.
func addPayments(app *fiber.App, payments handlers.Payments) {
	byIP := func(c *fiber.Ctx) string { return c.IP() }
	payments.Uses = &handlers.Uses{}

	app.Get("/payments/price", payments.GetPrice)
	app.Get("/payments/new", payments.New)
	app.Post("/payments",
		limit(30, 10*time.Minute, byIP),
		limit(5, 10*time.Minute, handlers.PhoneOf),
		payments.Create)
	app.Get("/payments/:reference", limit(300, time.Minute, byIP), payments.Status)
	app.Post("/payments/:reference/claim", limit(300, time.Minute, byIP), payments.Claim)
}

// limit counts in memory and forgets. The app never writes the key anywhere.
func limit(max int, window time.Duration, key func(*fiber.Ctx) string) fiber.Handler {
	return limiter.New(limiter.Config{
		Max:        max,
		Expiration: window,
		// Copied because Fiber reuses the memory behind request strings
		KeyGenerator: func(c *fiber.Ctx) string { return utils.CopyString(key(c)) },
		// No usable key: let the handler refuse the request
		Next: func(c *fiber.Ctx) bool { return key(c) == "" },
		LimitReached: func(c *fiber.Ctx) error {
			return handlers.Fail(c, fiber.StatusTooManyRequests, "Too many tries. Wait a few minutes, then try again.")
		},
	})
}
