Section CityCircuit.
Variable X : Type.
Variable add : X -> X -> X.
Variable zero : X.
Variables P Q F : X -> X.
Hypothesis hp : forall x, P (P x) = P x.
Hypothesis hq : forall x, P (Q x) = zero.
Hypothesis ha : forall x y, P (add x y) = add (P x) (P y).
Hypothesis hz : forall x, add x zero = x.
Definition update (x : X) := add (P x) (Q (F x)).
Theorem projector_step : forall x, P (update x) = P x.
Proof. intro x. unfold update. rewrite ha, hp, hq, hz. reflexivity. Qed.
Variable T : nat -> X -> X.
Hypothesis h : forall n x, P (T n x) = P x.
Fixpoint evolve (n : nat) (x : X) : X :=
  match n with O => x | S k => T k (evolve k x) end.
Theorem projector_iterate : forall n x, P (evolve n x) = P x.
Proof. induction n as [|n IH]; intro x. reflexivity. simpl. rewrite h, IH. reflexivity. Qed.
End CityCircuit.
(* Compare one step at a time, so the check also fits in a browser's small stack. *)
Lemma nat_eqb_sound : forall n m, Nat.eqb n m = true -> n = m.
Proof. induction n as [|n IH]; intros [|m] e; simpl in e; try discriminate e. reflexivity. rewrite (IH m e). reflexivity. Qed.
Theorem census : 47 + 78 = 125. Proof. apply nat_eqb_sound. reflexivity. Qed.
Print Assumptions projector_step.
Print Assumptions projector_iterate.
