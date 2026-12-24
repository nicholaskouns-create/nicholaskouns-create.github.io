/- Three Riemann hypotheses in base 5.  Nicholas Shane Kouns, DO, with Claude, 23 December 2026.
   Lean 4 core only, no Mathlib.  Run:  lean RH5.lean -/

/- I. Proven: every curve y^2 = x^3 + a x + b over the field with five elements.
   Its zeta function is (1 - t T + 5 T^2) / ((1 - T)(1 - 5 T)) with t = 6 - #points,
   and both zeros lie on |T| = 5^(-1/2) exactly when t^2 ≤ 4 * 5. -/
def F5 : List Int := [0, 1, 2, 3, 4]
def points (a b : Int) : Int :=
  1 + F5.foldl (fun acc x => acc + ((F5.filter fun y => (y*y - (x*x*x + a*x + b)) % 5 == 0).length : Int)) 0
def smooth (a b : Int) : Bool := (4*a*a*a + 27*b*b) % 5 != 0
def onCriticalLine (a b : Int) : Bool := let t := 6 - points a b; decide (t * t ≤ 4 * 5)

theorem riemann_hypothesis_base5 :
    F5.all (fun a => F5.all fun b => !smooth a b || onCriticalLine a b) = true := by decide

theorem twenty_curves : (F5.foldl (fun n a => n + (F5.filter fun b => smooth a b).length) 0) = 20 := by decide

/- II. The 125 states, written as three base-5 digits.  Twice an eigenvalue is u + v √5
   with whole numbers u and v, so every test is exact. -/
def leSqrt5 (v w : Int) : Bool :=                     -- v √5 ≤ w
  if v ≤ 0 then decide (0 ≤ w) || decide (w * w ≤ 5 * v * v)
  else decide (0 ≤ w) && decide (5 * v * v ≤ w * w)
def dot (x s : Int × Int × Int) : Int := (x.1 * s.1 + x.2.1 * s.2.1 + x.2.2 * s.2.2) % 5
def twiceEig (gens : List (Int × Int × Int)) (x : Int × Int × Int) : Int × Int :=
  gens.foldl (fun (uv : Int × Int) s =>
    let r := dot x s
    if r == 0 then (uv.1 + 4, uv.2) else if r == 1 || r == 4 then (uv.1 - 1, uv.2 + 1) else (uv.1 - 1, uv.2 - 1)) (0, 0)
def within (gens : List (Int × Int × Int)) (k m : Int) (x : Int × Int × Int) : Bool :=  -- |λ| ≤ k√5 + m
  let uv := twiceEig gens x
  leSqrt5 (uv.2 - 2*k) (2*m - uv.1) && leSqrt5 (-uv.2 - 2*k) (uv.1 + 2*m)
def states : List (Int × Int × Int) :=
  F5.foldr (fun a acc => F5.foldr (fun b acc => F5.foldr (fun c acc => (a, b, c) :: acc) acc) acc) []
def nonzero (x : Int × Int × Int) : Bool := !(x.1 == 0 && x.2.1 == 0 && x.2.2 == 0)

def cube : List (Int × Int × Int) := [(0,0,1), (0,1,0), (1,0,0)]
theorem cube_misses : within cube 2 0 (2,2,2) = false := by decide

def ten : List (Int × Int × Int) := [(0,0,1), (0,1,0), (0,1,1), (1,0,1), (2,1,0)]
theorem ten_is_ramanujan : states.all (fun x => !nonzero x || within ten 0 6 x) = true := by decide

/- III. The Riemann hypothesis itself, in whole numbers (Davis, Matiyasevich and Robinson, 1976):
   RH holds exactly when ( ∑_{k ≤ δ n} 1/k − n²/2 )² < 36 n³ for every n ≥ 1,
   where δ x = ∏_{n < x} ∏_{j ≤ n} η j, η (p^k) = p, otherwise 1, and ∏_{j ≤ n} η j = lcm(1, …, n). -/
def lcmUpto : Nat → Nat
  | 0 => 1
  | k + 1 => Nat.lcm (k + 1) (lcmUpto k)
def delta : Nat → Nat
  | 0 => 1
  | k + 1 => lcmUpto k * delta k
def harm : Nat → Int × Int
  | 0 => (0, 1)
  | k + 1 => let pq := harm k; (pq.1 * (k + 1 : Nat) + pq.2, pq.2 * (k + 1 : Nat))
def dmr (n : Nat) : Bool :=
  let pq := harm (delta n); let z : Int := n
  decide ((2 * pq.1 - z * z * pq.2) * (2 * pq.1 - z * z * pq.2) < 144 * z * z * z * pq.2 * pq.2)

set_option maxRecDepth 100000 in
theorem first_five : [1, 2, 3, 4, 5].all dmr = true := by decide

/-- Open.  A proof of this is a proof of the Riemann hypothesis. -/
def RiemannHypothesis : Prop := ∀ n : Nat, 1 ≤ n → dmr n = true

#print axioms ten_is_ramanujan
#print axioms first_five
