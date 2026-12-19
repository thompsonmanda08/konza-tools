package routes

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"

	"github.com/thompsonmanda08/konza-tools/backend/config"
	"github.com/thompsonmanda08/konza-tools/backend/handlers"
	"github.com/thompsonmanda08/konza-tools/backend/services"
)

const origin = "https://example.com"

// A reference made now, and one from before they held a time
var (
	reference    = madeAt(time.Now())
	oldReference = "konza-" + strings.Repeat("ab", 16)
)

func madeAt(at time.Time) string {
	return fmt.Sprintf("konza-%08x-%s", at.Unix(), strings.Repeat("ab", 11))
}

type fakeGateway struct {
	err    error
	status string
	calls  []string
}

func (g *fakeGateway) Charge(_ context.Context, reference, phone, amount string) error {
	g.calls = append(g.calls, reference+" "+phone+" "+amount)
	return g.err
}

func (g *fakeGateway) Status(context.Context, string) (string, error) { return g.status, g.err }

func call(t *testing.T, app *fiber.App, method, path, body string) (int, string) {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	res, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	raw, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return res.StatusCode, string(raw)
}

func paymentsApp(gateway handlers.Gateway) *fiber.App {
	app := fiber.New()
	addPayments(app, handlers.Payments{Gateway: gateway, Price: "5"})
	return app
}

func charge(phone, amount string) string {
	return fmt.Sprintf(`{"reference":%q,"phone":%q,"amount":%q}`, reference, phone, amount)
}

func TestRoutes(t *testing.T) {
	off := config.Config{WebOrigin: origin}
	on := config.Config{WebOrigin: origin, LipilaKey: "key", LipilaURL: "http://127.0.0.1:0", Price: "5"}

	tests := map[string]struct {
		cfg        config.Config
		path       string
		wantStatus int
		wantBody   string
	}{
		"health":                {off, "/health", http.StatusOK, `{"status":"ok"}`},
		"unknown path":          {off, "/nope", http.StatusNotFound, "Cannot GET /nope"},
		"price, payments off":   {off, "/payments/price", http.StatusNotFound, "Cannot GET /payments/price"},
		"price, payments on":    {on, "/payments/price", http.StatusOK, `{"amount":"5"}`},
		"status, not reachable": {on, "/payments/" + reference, http.StatusBadGateway, `{"error":"We could not check the payment."}`},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			status, body := call(t, New(tt.cfg), http.MethodGet, tt.path, "")
			if status != tt.wantStatus || body != tt.wantBody {
				t.Errorf("got %d %s, want %d %s", status, body, tt.wantStatus, tt.wantBody)
			}
		})
	}
}

func TestOnlyTheWebAppMayCallFromABrowser(t *testing.T) {
	for from, want := range map[string]string{origin: origin, "https://other.example": ""} {
		req := httptest.NewRequest(http.MethodGet, "/health", nil)
		req.Header.Set("Origin", from)
		res, err := New(config.Config{WebOrigin: origin}).Test(req)
		if err != nil {
			t.Fatal(err)
		}
		if got := res.Header.Get("Access-Control-Allow-Origin"); got != want {
			t.Errorf("from %s: allowed origin = %q, want %q", from, got, want)
		}
	}
}

func TestStartPayment(t *testing.T) {
	tests := map[string]struct {
		body       string
		err        error
		wantStatus int
		wantCharge bool
	}{
		"prompt sent":        {charge("0971234567", "5"), nil, 200, true},
		"not JSON":           {`{`, nil, 400, false},
		"reference not ours": {`{"reference":"txn-1","phone":"0971234567","amount":"5"}`, nil, 400, false},
		"reference too old":  {strings.Replace(charge("0971234567", "5"), reference, madeAt(time.Now().Add(-11*time.Minute)), 1), nil, 400, false},
		"reference ahead":    {strings.Replace(charge("0971234567", "5"), reference, madeAt(time.Now().Add(time.Hour)), 1), nil, 400, false},
		"reference, no time": {strings.Replace(charge("0971234567", "5"), reference, oldReference, 1), nil, 400, false},
		"bad phone":          {charge("123", "5"), nil, 400, false},
		"price changed":      {charge("0971234567", "4"), nil, 400, false},
		"number refused":     {charge("0971234567", "5"), services.ErrRejected, 400, true},
		"lipila refuses us":  {charge("0971234567", "5"), services.ErrUnavailable, 503, true},
		"may have been sent": {charge("0971234567", "5"), errors.New("timeout"), 502, true},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			gateway := &fakeGateway{err: tt.err}
			status, body := call(t, paymentsApp(gateway), http.MethodPost, "/payments", tt.body)
			if status != tt.wantStatus {
				t.Errorf("got %d %s, want %d", status, body, tt.wantStatus)
			}
			if (status != 200) != strings.Contains(body, `"error"`) {
				t.Errorf("body = %s", body)
			}
			if (len(gateway.calls) == 1) != tt.wantCharge {
				t.Errorf("charges = %v", gateway.calls)
			}
			if tt.wantCharge && gateway.calls[0] != reference+" 260971234567 5" {
				t.Errorf("charged %s", gateway.calls[0])
			}
		})
	}
}

func TestPaymentStatus(t *testing.T) {
	app := paymentsApp(&fakeGateway{status: services.StatusPaid})
	for reference, want := range map[string]string{
		reference:                               `{"secondsLeft":86`, // just under 86400
		oldReference:                            `{"status":"paid"}`,
		madeAt(time.Now().Add(-25 * time.Hour)): `{"status":"expired"}`,
	} {
		if status, body := call(t, app, http.MethodGet, "/payments/"+reference, ""); status != 200 || !strings.HasPrefix(body, want) {
			t.Errorf("%s: got %d %s, want %s", reference, status, body, want)
		}
	}
	if status, _ := call(t, app, http.MethodGet, "/payments/txn-1", ""); status != 400 {
		t.Errorf("another app's reference: got %d, want 400", status)
	}
}

func TestNewReferenceCanBePaidWith(t *testing.T) {
	gateway := &fakeGateway{}
	app := paymentsApp(gateway)
	_, body := call(t, app, http.MethodGet, "/payments/new", "")
	var answer struct{ Reference string }
	if err := json.Unmarshal([]byte(body), &answer); err != nil {
		t.Fatal(err)
	}
	request := strings.Replace(charge("0971234567", "5"), reference, answer.Reference, 1)
	if status, body := call(t, app, http.MethodPost, "/payments", request); status != 200 {
		t.Errorf("got %d %s", status, body)
	}
}

func TestClaim(t *testing.T) {
	gateway := &fakeGateway{status: services.StatusPending}
	app := paymentsApp(gateway)
	path := "/payments/" + reference

	if _, body := call(t, app, http.MethodPost, path+"/claim", ""); body != `{"status":"pending"}` {
		t.Errorf("not paid yet: got %s", body)
	}
	gateway.status = services.StatusPaid
	if _, body := call(t, app, http.MethodGet, path, ""); !strings.HasPrefix(body, `{"secondsLeft":86`) {
		t.Errorf("an early claim used it up: got %s", body)
	}
	// Twice, as when the first answer is lost
	for range 2 {
		if _, body := call(t, app, http.MethodPost, path+"/claim", ""); !strings.Contains(body, `"status":"paid"`) {
			t.Errorf("claim: got %s", body)
		}
	}
	_, body := call(t, app, http.MethodGet, path, "")
	var answer struct{ SecondsLeft int }
	if err := json.Unmarshal([]byte(body), &answer); err != nil || answer.SecondsLeft < 1 || answer.SecondsLeft > 600 {
		t.Errorf("after a claim, want at most 10 minutes left, got %s", body)
	}
}

func TestOnePhoneCannotBeFlooded(t *testing.T) {
	gateway := &fakeGateway{}
	app := paymentsApp(gateway)
	for range 5 {
		call(t, app, http.MethodPost, "/payments", charge("0971234567", "5"))
	}
	// The same number written another way is still the same number
	if status, _ := call(t, app, http.MethodPost, "/payments", charge("+260 971234567", "5")); status != 429 {
		t.Errorf("sixth prompt: got %d, want 429", status)
	}
	if status, _ := call(t, app, http.MethodPost, "/payments", charge("0961234567", "5")); status != 200 {
		t.Errorf("another number: got %d, want 200", status)
	}
	if len(gateway.calls) != 6 {
		t.Errorf("charges = %d, want 6", len(gateway.calls))
	}
}
