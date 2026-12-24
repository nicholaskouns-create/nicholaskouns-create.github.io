/- The Corpus Callosum: exact claims, checked by Lean 4 core (no Mathlib). -/
namespace Callosum
def m5 : List Int := [-2, -1, 0, 1, 2]
def count (M : Int) : Nat :=
  m5.foldl (fun s a => m5.foldl (fun s b => m5.foldl (fun s c => if a + b + c = M then s + 1 else s) s) s) 0
def dimJ (J : Nat) : Nat := (2 * J + 1) * (count J - count (J + 1))
theorem census : (List.range 7).map dimJ = [1, 9, 25, 28, 27, 22, 13] := by decide +kernel
theorem kernel47 : dimJ 2 + dimJ 5 = 47 := by decide +kernel
def walk : Nat → Nat → Nat
  | 0, z => z
  | n + 1, z => walk n (z * z % 5875)
def avoids : Nat → Nat → Nat → Bool
  | 0, _, _ => true
  | n + 1, z, t => let w := z * z % 5875; (w != t) && avoids n w t
theorem period220 : walk 2 2 = 16 ∧ walk 220 16 = 16 ∧ avoids 219 16 16 = true := by decide +kernel
def step (p q p' q' : Nat) (s : Nat × Nat) : Nat × Nat := (s.1 * p / q, s.2 * p' / q' + 1)
def tube (p q p' q' S : Nat) : Nat → Nat × Nat
  | 0 => (S, S)
  | n + 1 => step p q p' q' (tube p q p' q' S n)
/-- The tube encloses S·(p/q)ⁿ for every n, written without division. -/
theorem tube_sound (p q S : Nat) (h : 0 < q) : ∀ n,
    (tube p q p q S n).1 * q ^ n ≤ S * p ^ n ∧ S * p ^ n ≤ (tube p q p q S n).2 * q ^ n
  | 0 => by simp [tube]
  | n + 1 => by
    have ⟨a, b⟩ := tube_sound p q S h n
    have l : (tube p q p q S n).1 * p / q * q ≤ (tube p q p q S n).1 * p := Nat.div_mul_le_self _ _
    have u : (tube p q p q S n).2 * p ≤ ((tube p q p q S n).2 * p / q + 1) * q :=
      Nat.le_of_lt (by rw [Nat.mul_comm _ q]; exact Nat.lt_mul_div_succ _ h)
    constructor
    · calc (tube p q p q S n).1 * p / q * q ^ (n + 1)
          = ((tube p q p q S n).1 * p / q * q) * q ^ n := by rw [Nat.pow_succ]; ac_rfl
        _ ≤ ((tube p q p q S n).1 * p) * q ^ n := Nat.mul_le_mul_right _ l
        _ = ((tube p q p q S n).1 * q ^ n) * p := by ac_rfl
        _ ≤ (S * p ^ n) * p := Nat.mul_le_mul_right _ a
        _ = S * p ^ (n + 1) := by rw [Nat.pow_succ]; ac_rfl
    · calc S * p ^ (n + 1) = (S * p ^ n) * p := by rw [Nat.pow_succ]; ac_rfl
        _ ≤ ((tube p q p q S n).2 * q ^ n) * p := Nat.mul_le_mul_right _ b
        _ = ((tube p q p q S n).2 * p) * q ^ n := by ac_rfl
        _ ≤ (((tube p q p q S n).2 * p / q + 1) * q) * q ^ n := Nat.mul_le_mul_right _ u
        _ = ((tube p q p q S n).2 * p / q + 1) * q ^ (n + 1) := by rw [Nat.pow_succ]; ac_rfl
end Callosum
