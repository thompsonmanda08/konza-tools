package handlers

import (
	"testing"
	"time"

	"github.com/thompsonmanda08/konza-tools/backend/services"
)

func TestUsable(t *testing.T) {
	start := time.Unix(1_800_000_000, 0)
	reference := newReference(start)
	old := "konza-abababababababababababababababab"

	tests := map[string]struct {
		reference string
		usedAfter time.Duration // 0: not used
		after     time.Duration
		want      string
		wantLeft  time.Duration
	}{
		"just paid":                {reference, 0, time.Hour, services.StatusPaid, 23 * time.Hour},
		"a day later":              {reference, 0, 24 * time.Hour, StatusExpired, 0},
		"just used":                {reference, time.Hour, time.Hour + time.Minute, services.StatusPaid, 9 * time.Minute},
		"used a while ago":         {reference, time.Hour, time.Hour + 10*time.Minute, StatusUsed, 0},
		"used just before a day":   {reference, 24*time.Hour - time.Minute, 24 * time.Hour, StatusExpired, 0},
		"old reference":            {old, 0, 1000 * time.Hour, services.StatusPaid, 0},
		"old reference, used":      {old, time.Hour, 2 * time.Hour, StatusUsed, 0},
		"old reference, just used": {old, time.Hour, time.Hour + time.Minute, services.StatusPaid, 9 * time.Minute},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			payments := Payments{Uses: &Uses{}}
			if tt.usedAfter > 0 {
				payments.Uses.add(tt.reference, start.Add(tt.usedAfter))
			}
			got, left := payments.usable(tt.reference, start.Add(tt.after))
			if got != tt.want || left != tt.wantLeft {
				t.Errorf("got %s %s, want %s %s", got, left, tt.want, tt.wantLeft)
			}
		})
	}
}

func TestUsesKeepsTheFirstTimeAndForgetsOldOnes(t *testing.T) {
	start := time.Unix(1_800_000_000, 0)
	uses := &Uses{}
	uses.add("a", start)
	uses.add("a", start.Add(time.Hour)) // a later claim must not extend it
	if at, _ := uses.firstUse("a"); !at.Equal(start) {
		t.Errorf("first use moved to %s", at)
	}
	uses.add("b", start.Add(25*time.Hour))
	if _, ok := uses.firstUse("a"); ok {
		t.Error("an old use was kept")
	}
}
