package handlers

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log"
	"regexp"
	"strconv"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/utils"

	"github.com/thompsonmanda08/konza-tools/backend/services"
)

// Gateway is the payment provider.
type Gateway interface {
	Charge(ctx context.Context, reference, phone, amount string) error
	Status(ctx context.Context, reference string) (string, error)
}

// What we add to the provider's statuses, for a payment that was paid.
const (
	StatusExpired = "expired"
	StatusUsed    = "used"
)

const (
	useWithin = 24 * time.Hour
	// A used payment still works for a moment, so that a lost answer or a
	// closed page does not cost the payer their result.
	useAgainWithin = 10 * time.Minute
	// How old a reference may be when the payer is charged.
	chargeWithin = 10 * time.Minute
)

// Payments starts and checks payments. It writes nothing down: the payer's
// device keeps the reference and the provider keeps the record.
type Payments struct {
	Gateway Gateway
	Price   string
	Uses    *Uses
}

// Uses remembers when each payment was first used, in memory.
// shortcut: it restarts with the server, so a payment can then be used again
// until its 24 hours end. Move it to a shared store to run two servers.
type Uses struct {
	mu    sync.Mutex
	first map[string]time.Time
}

func (u *Uses) firstUse(reference string) (time.Time, bool) {
	u.mu.Lock()
	defer u.mu.Unlock()
	at, ok := u.first[reference]
	return at, ok
}

func (u *Uses) add(reference string, now time.Time) {
	u.mu.Lock()
	defer u.mu.Unlock()
	if u.first == nil {
		u.first = map[string]time.Time{}
	}
	for old, at := range u.first {
		if now.Sub(at) > useWithin { // refused by its age from here on
			delete(u.first, old)
		}
	}
	if _, ok := u.first[reference]; !ok {
		u.first[reference] = now
	}
}

type chargeRequest struct {
	Reference string `json:"reference"`
	Phone     string `json:"phone"`
	Amount    string `json:"amount"`
}

// The browser asks for a reference before it pays, so it can find the payment
// again when our answer is lost. The prefix keeps this API from looking up
// other apps' payments on the same Lipila account.
//
// The first part is the time we made it. Create takes only a fresh one, so a
// paid reference proves when it was paid. The second form is the old one, with
// no time in it: payments made before 20 December 2026 do not expire.
var referenceRE = regexp.MustCompile(`^konza-(?:([0-9a-f]{8})-[0-9a-f]{22}|[0-9a-f]{32})$`)

func newReference(now time.Time) string {
	random := make([]byte, 11)
	_, _ = rand.Read(random) // never fails
	return fmt.Sprintf("konza-%08x-%x", now.Unix(), random)
}

// madeAt returns when we made a reference, and false for an old one.
func madeAt(reference string) (time.Time, bool) {
	match := referenceRE.FindStringSubmatch(reference)
	if match == nil || match[1] == "" {
		return time.Time{}, false
	}
	seconds, err := strconv.ParseInt(match[1], 16, 64)
	return time.Unix(seconds, 0), err == nil
}

// isFresh says whether a reference may be charged now. A little time ahead is
// allowed, for a second server with another clock.
func isFresh(reference string, now time.Time) bool {
	at, ok := madeAt(reference)
	age := now.Sub(at)
	return ok && age <= chargeWithin && age >= -time.Minute
}

// PhoneOf returns the normalized phone number of a charge request, or "".
func PhoneOf(c *fiber.Ctx) string {
	var body chargeRequest
	if c.BodyParser(&body) != nil {
		return ""
	}
	return services.NormalizePhone(body.Phone)
}

// GetPrice answers with the price of one use, in kwacha.
func (p Payments) GetPrice(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{"amount": p.Price})
}

// New answers with a reference to pay with.
func (p Payments) New(c *fiber.Ctx) error {
	return c.JSON(fiber.Map{"reference": newReference(time.Now())})
}

// Create sends a payment prompt to the payer's phone.
//
// 400, 429 and 503 with an "error" field mean that no prompt was sent. After
// 502 one may have been, so the caller must check the status.
func (p Payments) Create(c *fiber.Ctx) error {
	var body chargeRequest
	if err := c.BodyParser(&body); err != nil || !isFresh(body.Reference, time.Now()) {
		return Fail(c, fiber.StatusBadRequest, "The payment request was not valid. Reload the page and try again.")
	}
	phone := services.NormalizePhone(body.Phone)
	if phone == "" {
		return Fail(c, fiber.StatusBadRequest, "Enter a Zambian mobile number, such as 0971234567.")
	}
	if body.Amount != p.Price { // never charge a price the payer did not see
		return Fail(c, fiber.StatusBadRequest, "The price has changed to K"+p.Price+". Try again if you agree.")
	}

	err := p.Gateway.Charge(c.UserContext(), body.Reference, phone, p.Price)
	switch {
	case err == nil:
		return c.JSON(fiber.Map{"status": services.StatusPending})
	case errors.Is(err, services.ErrRejected):
		return Fail(c, fiber.StatusBadRequest, "This number cannot pay. Check it, or use another mobile money number.")
	case errors.Is(err, services.ErrUnavailable):
		log.Printf("payment not started: %v", err)
		return Fail(c, fiber.StatusServiceUnavailable, "Payment is not available right now. Try again later.")
	}
	log.Printf("payment start unclear: %v", err)
	return Fail(c, fiber.StatusBadGateway, "We could not confirm that the payment started.")
}

// Status answers with paid, pending, failed, not_found, expired or used. With
// paid comes secondsLeft, the time left to use it, if it has a limit.
func (p Payments) Status(c *fiber.Ctx) error {
	return p.answer(c, false)
}

// Claim uses up a payment, and answers like Status. Only paid means yes.
func (p Payments) Claim(c *fiber.Ctx) error {
	return p.answer(c, true)
}

func (p Payments) answer(c *fiber.Ctx, use bool) error {
	reference := utils.CopyString(c.Params("reference")) // Fiber reuses its memory
	if !referenceRE.MatchString(reference) {
		return Fail(c, fiber.StatusBadRequest, "The payment reference is not valid.")
	}
	status, err := p.Gateway.Status(c.UserContext(), reference)
	if err != nil {
		log.Printf("payment check failed: %v", err)
		return Fail(c, fiber.StatusBadGateway, "We could not check the payment.")
	}
	if status != services.StatusPaid {
		return c.JSON(fiber.Map{"status": status})
	}
	now := time.Now()
	status, left := p.usable(reference, now)
	if status == services.StatusPaid && use {
		p.Uses.add(reference, now)
	}
	if left == 0 {
		return c.JSON(fiber.Map{"status": status})
	}
	return c.JSON(fiber.Map{"status": status, "secondsLeft": int(left.Seconds())})
}

// usable says whether a paid payment can still be used, and for how long. Zero
// means no limit, or that it cannot.
func (p Payments) usable(reference string, now time.Time) (string, time.Duration) {
	var left time.Duration
	if at, ok := madeAt(reference); ok {
		if left = at.Add(useWithin).Sub(now); left <= 0 {
			return StatusExpired, 0
		}
	}
	if at, ok := p.Uses.firstUse(reference); ok {
		again := at.Add(useAgainWithin).Sub(now)
		if again <= 0 {
			return StatusUsed, 0
		}
		if left == 0 || again < left {
			left = again
		}
	}
	return services.StatusPaid, left
}

// Fail answers with an error the page can show.
func Fail(c *fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(fiber.Map{"error": message})
}
