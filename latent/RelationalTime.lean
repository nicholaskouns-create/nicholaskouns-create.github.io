/- The Corpus Callosum, Fiber 5: relational time, checked by Lean 4 core (no Mathlib). Run with desktop Lean: lean RelationalTime.lean -/
namespace Callosum
/-! Fiber 5, relational time, in whole numbers: the distance after n steps is the fraction 15ⁿ / 17ⁿ. -/
/-- Later means nearer: comparing two distances, cross-multiplied, orders the steps. -/
theorem later_is_nearer (m n : Nat) (h : m < n) : 15 ^ n * 17 ^ m < 15 ^ m * 17 ^ n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = m + (k + 1) := ⟨n - m - 1, by omega⟩
  have c : 15 ^ (k + 1) < 17 ^ (k + 1) := Nat.pow_lt_pow_left (by decide) (by omega)
  have p : 0 < 15 ^ m * 17 ^ m := Nat.mul_pos (Nat.pow_pos (by decide)) (Nat.pow_pos (by decide))
  calc 15 ^ (m + (k + 1)) * 17 ^ m = (15 ^ m * 17 ^ m) * 15 ^ (k + 1) := by rw [Nat.pow_add 15 m (k + 1)]; ac_rfl
    _ < (15 ^ m * 17 ^ m) * 17 ^ (k + 1) := Nat.mul_lt_mul_of_pos_left c p
    _ = 15 ^ m * 17 ^ (m + (k + 1)) := by rw [Nat.pow_add 17 m (k + 1)]; ac_rfl
/-- The step count is fixed by the distance: equal distances, equal steps. -/
theorem time_read (m n : Nat) (h : 15 ^ n * 17 ^ m = 15 ^ m * 17 ^ n) : m = n := by
  rcases Nat.lt_trichotomy m n with l | e | g
  · have := later_is_nearer m n l; omega
  · exact e
  · have := later_is_nearer n m g; omega
def phase (E t : Int) : Int := (-(E * t)) % 48
/-- Move the clock one reading on and the system with it: the whole state is the same state. -/
theorem timeless (E t : Int) : (phase E t - E) % 48 = phase E (t + 1) := by
  simp only [phase, Int.mul_add, Int.mul_one]; omega
theorem ring_closes (E t : Int) : phase E (t + 48) = phase E t := by
  simp only [phase, Int.mul_add]; omega
/-- The hand, sector 30 against sector 6, moves 4 forty-eighths of a turn for each reading. -/
theorem hand_law (t : Int) : (phase 1 t - phase 5 t) % 48 = 4 * t % 48 := by
  simp only [phase]; omega
theorem twelve_hours : (List.range 13).map (fun t => 4 * t % 48 * 360 / 48)
    = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 0] := by decide +kernel
/-- The share filed in the ledger after t steps, times 289ᵗ. -/
def filed : Nat → Nat
  | 0 => 0
  | t + 1 => 289 * filed t + 64 * 225 ^ t
theorem nothing_lost : ∀ t, 225 ^ t + filed t = 289 ^ t
  | 0 => rfl
  | t + 1 => by have := nothing_lost t; simp only [filed, Nat.pow_succ]; omega
theorem ledger_grows (t : Nat) : 289 * filed t < filed (t + 1) := by
  have : 0 < 225 ^ t := Nat.pow_pos (by decide)
  simp only [filed]; omega
end Callosum
