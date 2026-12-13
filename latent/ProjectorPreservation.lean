namespace CityCircuit
variable {X : Type}
def update (add : X → X → X) (P Q F : X → X) (x : X) : X :=
  add (P x) (Q (F x))
theorem projector_step (add : X → X → X) (zero : X) (P Q F : X → X)
    (hp : ∀ x, P (P x) = P x) (hq : ∀ x, P (Q x) = zero)
    (ha : ∀ x y, P (add x y) = add (P x) (P y))
    (hz : ∀ x, add x zero = x) (x : X) :
    P (update add P Q F x) = P x := by
  simp only [update, ha, hp, hq, hz]
def evolve (T : Nat → X → X) : Nat → X → X
  | 0, x => x
  | n+1, x => T n (evolve T n x)
theorem projector_iterate (P : X → X) (T : Nat → X → X)
    (h : ∀ n x, P (T n x) = P x) (n : Nat) (x : X) :
    P (evolve T n x) = P x := by
  induction n with
  | zero => rfl
  | succ n ih => simp only [evolve, h, ih]
theorem census : 47 + 78 = 125 := by decide
#print axioms projector_step
#print axioms projector_iterate
end CityCircuit
