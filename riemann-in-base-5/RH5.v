(* Three Riemann hypotheses in base 5.  Nicholas Shane Kouns, DO, with Claude, 23 December 2026.
   Coq standard library only.  Run:  coqc RH5.v                                            *)
Require Import ZArith List Bool.
Import ListNotations.
Open Scope Z_scope.

(* ---------- I. Proven: every curve over the field with five elements ---------- *)
(* y^2 = x^3 + a x + b over Z/5.  Its zeta function is
   (1 - t T + 5 T^2) / ((1 - T)(1 - 5 T)),  t = 6 - #points.
   Both zeros satisfy |T| = 5^(-1/2), the critical line, exactly when t^2 <= 4 * 5. *)
Definition F5 : list Z := [0;1;2;3;4].
Definition points (a b : Z) : Z :=
  1 + Z.of_nat (length (filter
        (fun xy => Z.eqb ((snd xy * snd xy - (fst xy * fst xy * fst xy + a * fst xy + b)) mod 5) 0)
        (list_prod F5 F5))).
Definition smooth (a b : Z) : bool := negb (Z.eqb ((4*a*a*a + 27*b*b) mod 5) 0).
Definition on_critical_line (a b : Z) : bool :=
  let t := 6 - points a b in t * t <=? 4 * 5.

Theorem riemann_hypothesis_base5 :
  forallb (fun a => forallb (fun b => implb (smooth a b) (on_critical_line a b)) F5) F5 = true.
Proof. vm_compute. reflexivity. Qed.

Theorem twenty_curves :
  length (filter (fun ab => smooth (fst ab) (snd ab)) (list_prod F5 F5)) = 20%nat.
Proof. vm_compute. reflexivity. Qed.

(* ---------- II. The 125 states, written as three base-5 digits ---------- *)
(* Join each state to the states a fixed step away.  The graph's eigenvalues are
   sums of 2cos(2 pi r / 5) = 2, (-1 + sqrt 5)/2 or (-1 - sqrt 5)/2.  Twice an eigenvalue
   is u + v sqrt 5 with whole numbers u, v, so every test below is exact.      *)
Definition le_sqrt5 (v w : Z) : bool :=      (* v * sqrt 5 <= w *)
  if v <=? 0 then orb (0 <=? w) (w * w <=? 5 * v * v)
  else andb (0 <=? w) (5 * v * v <=? w * w).
Definition dot (x s : Z * Z * Z) : Z :=
  let '(a, b, c) := x in let '(d, e, f) := s in (a*d + b*e + c*f) mod 5.
Definition twice_eig (gens : list (Z * Z * Z)) (x : Z * Z * Z) : Z * Z :=
  fold_left (fun uv s => let '(u, v) := uv in let r := dot x s in
      if r =? 0 then (u + 4, v) else if orb (r =? 1) (r =? 4) then (u - 1, v + 1) else (u - 1, v - 1))
    gens (0, 0).
(* |eigenvalue| <= k sqrt 5 + m, as an exact test on u + v sqrt 5 *)
Definition within (gens : list (Z * Z * Z)) (k m : Z) (x : Z * Z * Z) : bool :=
  let '(u, v) := twice_eig gens x in
  andb (le_sqrt5 (v - 2*k) (2*m - u)) (le_sqrt5 (- v - 2*k) (u + 2*m)).
Definition states : list (Z * Z * Z) :=
  flat_map (fun a => flat_map (fun b => map (fun c => (a, b, c)) F5) F5) F5.
Definition nonzero (x : Z * Z * Z) : bool := let '(a, b, c) := x in negb (andb (a =? 0) (andb (b =? 0) (c =? 0))).

(* The cube: steps 001, 010, 100.  Six neighbours; the Riemann bound is 2 sqrt 5. *)
Definition cube : list (Z * Z * Z) := [(0,0,1); (0,1,0); (1,0,0)].
Theorem cube_misses : within cube 2 0 (2,2,2) = false.
Proof. vm_compute. reflexivity. Qed.

(* Ten neighbours: steps 001, 010, 011, 101, 210.  The Riemann bound is 2 sqrt 9 = 6. *)
Definition ten : list (Z * Z * Z) := [(0,0,1); (0,1,0); (0,1,1); (1,0,1); (2,1,0)].
Theorem ten_is_ramanujan : forallb (fun x => implb (nonzero x) (within ten 0 6 x)) states = true.
Proof. vm_compute. reflexivity. Qed.

(* ---------- III. The Riemann hypothesis itself, in whole numbers ---------- *)
(* Davis, Matiyasevich and Robinson (1976): RH holds exactly when, for every n >= 1,
     ( sum_{k <= delta n} 1/k  -  n^2/2 )^2  <  36 n^3,
   delta x = prod_{n < x} prod_{j <= n} eta j,  eta (p^k) = p, otherwise 1.
   prod_{j <= n} eta j is lcm(1, ..., n).  Cleared of fractions: *)
Fixpoint lcm_upto (m : nat) : nat := match m with O => 1%nat | S k => Nat.lcm (S k) (lcm_upto k) end.
Fixpoint delta (x : nat) : nat := match x with O => 1%nat | S k => (lcm_upto k * delta k)%nat end.
Fixpoint harm (m : nat) : Z * Z :=
  match m with O => (0, 1) | S k => let '(p, q) := harm k in (p * Z.of_nat (S k) + q, q * Z.of_nat (S k)) end.
Definition dmr (n : nat) : bool :=
  let '(p, q) := harm (delta n) in let z := Z.of_nat n in
  (2*p - z*z*q) * (2*p - z*z*q) <? 144 * z*z*z * q*q.

Theorem first_five : forallb dmr [1;2;3;4;5]%nat = true.
Proof. vm_compute. reflexivity. Qed.

(* Open.  Proving this proves the Riemann hypothesis; one n where it fails disproves it. *)
Definition riemann_hypothesis : Prop := forall n : nat, (1 <= n)%nat -> dmr n = true.

Print Assumptions ten_is_ramanujan.
