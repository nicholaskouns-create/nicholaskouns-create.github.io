(* The Corpus Callosum: one enclosure theorem for the decay and the clock, and the retention certificate. *)
Require Import ZArith Lia List.
Import ListNotations.
Open Scope Z_scope.
Lemma floor_sound : forall a b, 0 < b -> (a / b) * b <= a < (a / b + 1) * b.
Proof. intros a b H. pose proof (Z.div_mod a b ltac:(lia)). pose proof (Z.mod_pos_bound a b H). nia. Qed.
Definition step (p q p' q' : Z) (s : Z * Z) : Z * Z :=
  (fst s * p / q, snd s * p' / q' + 1).
Fixpoint tube (p q p' q' S : Z) (n : nat) : Z * Z :=
  match n with O => (S, S) | Datatypes.S k => step p q p' q' (tube p q p' q' S k) end.
Fixpoint trace (p q p' q' : Z) (n : nat) (s : Z * Z) : list (Z * Z) :=
  match n with O => [] | Datatypes.S k => let t := step p q p' q' s in t :: trace p q p' q' k t end.
Definition within (S : Z) (x : (Z * Z) * (Z * Z)) : bool :=
  andb (fst (fst x) * snd (snd x) <=? S * fst (snd x)) (S * fst (snd x) <=? snd (fst x) * snd (snd x)).
Definition m5 : list Z := [-2; -1; 0; 1; 2].
Definition count (M : Z) : Z :=
  fold_left (fun s a => fold_left (fun s b => fold_left (fun s c =>
    if a + b + c =? M then s + 1 else s) m5 s) m5 s) m5 0.
Definition spins : list Z := [0; 1; 2; 3; 4; 5; 6].
Definition dimJ (J : Z) : Z := (2 * J + 1) * (count J - count (J + 1)).
Definition cas (J : Z) : Z := J * (J + 1).
Definition total (f : Z -> Z) : Z := fold_right Z.add 0 (map f spins).
Theorem census : map cas spins = [0; 2; 6; 12; 20; 30; 42] /\ map dimJ spins = [1; 9; 25; 28; 27; 22; 13].
Proof. split; lazy; reflexivity. Qed.
Theorem moments : total dimJ = 125 /\ total (fun J => cas J * dimJ J) = 18 * 125
  /\ total (fun J => (cas J - 18) ^ 2 * dimJ J) = 12 ^ 2 * 125.
Proof. repeat split; lazy; reflexivity. Qed.
Definition K (c : Z) : Z := (c - 6) * (c - 30).
Definition kept (J : Z) : Z := if K (cas J) =? 0 then dimJ J else 0.
Theorem kernel47 : total kept = 47.
Proof. lazy; reflexivity. Qed.
Theorem sector_rate : forall J, In J spins -> K (cas J) <> 0 ->
  17 * Z.abs (99144 - K (cas J) ^ 2) <= 15 * 99144.
Proof. intros J H; simpl in H. repeat (destruct H as [<-|H]; [lazy; intros; try discriminate; try congruence|]). contradiction. Qed.
Definition sq (z : Z) : Z := z * z mod 5875.
Definition visit (t : Z) (s : Z * bool) (_ : nat) : Z * bool :=
  let w := sq (fst s) in (w, snd s && negb (w =? t))%bool.
Definition visits (n : nat) (t : Z) (s : Z * bool) : Z * bool := fold_left (visit t) (seq 0 n) s.
Definition start : Z := 16.
Definition lap (s : Z * bool) : Z * bool := visits 20 start s.
Lemma lap0 : lap (16, true) = (5266, true).
Proof. lazy; reflexivity. Qed.
Lemma lap1 : lap (5266, true) = (5516, true).
Proof. lazy; reflexivity. Qed.
Lemma lap2 : lap (5516, true) = (766, true).
Proof. lazy; reflexivity. Qed.
Lemma lap3 : lap (766, true) = (2016, true).
Proof. lazy; reflexivity. Qed.
Lemma lap4 : lap (2016, true) = (4016, true).
Proof. lazy; reflexivity. Qed.
Lemma lap5 : lap (4016, true) = (4516, true).
Proof. lazy; reflexivity. Qed.
Lemma lap6 : lap (4516, true) = (3391, true).
Proof. lazy; reflexivity. Qed.
Lemma lap7 : lap (3391, true) = (3016, true).
Proof. lazy; reflexivity. Qed.
Lemma lap8 : lap (3016, true) = (2516, true).
Proof. lazy; reflexivity. Qed.
Lemma lap9 : lap (2516, true) = (5141, true).
Proof. lazy; reflexivity. Qed.
Lemma last_lap : visits 19 start (5141, true) = (2871, true).
Proof. lazy; reflexivity. Qed.
Definition before : Z * bool := visits 19 start (lap (lap (lap (lap (lap (lap (lap (lap (lap (lap (16, true))))))))))).
Theorem period220 : sq (sq 2) = start /\ snd before = true /\ sq (fst before) = start.
Proof.
  assert (H : before = (2871, true)).
  { unfold before.
    rewrite lap0, lap1, lap2, lap3, lap4, lap5, lap6, lap7, lap8, lap9. exact last_lap. }
  rewrite H. repeat split; lazy; reflexivity.
Qed.
Require Import Reals Lra Machin.
Open Scope R_scope.
Lemma floor_real : forall a b, (0 < b)%Z -> IZR (a / b) <= IZR a / IZR b < IZR (a / b) + 1.
Proof.
  intros a b H. destruct (floor_sound a b H) as [A B]. apply IZR_le in A. apply IZR_lt in B.
  rewrite mult_IZR in A, B. rewrite plus_IZR in B.
  assert (Q : 0 < IZR b) by (apply IZR_lt; exact H).
  split; [apply Rmult_le_reg_r with (IZR b)|apply Rmult_lt_reg_r with (IZR b)]; try exact Q;
  replace (IZR a / IZR b * IZR b) with (IZR a) by (field; lra); assumption.
Qed.
Definition holds (r : R) (S : Z) (n : nat) (s : Z * Z) : Prop :=
  0 <= IZR (fst s) /\ IZR (fst s) <= IZR S * r ^ n <= IZR (snd s).
Definition rate (p q p' q' : Z) (r : R) : Prop :=
  (0 <= p)%Z /\ (0 < q)%Z /\ (0 < q')%Z /\ IZR p / IZR q <= r <= IZR p' / IZR q'.
Theorem step_sound : forall p q p' q' r S n s, rate p q p' q' r -> holds r S n s ->
  holds r S (Datatypes.S n) (step p q p' q' s).
Proof.
  intros p q p' q' r S n [lo hi] (P & Q & Q' & L & U) (Z0 & A & B). unfold holds, step. cbn [fst snd] in *.
  assert (Pr : 0 <= IZR p) by (apply IZR_le; exact P).
  assert (Qr : 0 < IZR q) by (apply IZR_lt; exact Q).
  assert (W : 0 <= IZR p / IZR q) by (apply Rmult_le_pos; [exact Pr|left; apply Rinv_0_lt_compat; exact Qr]).
  destruct (floor_real (lo * p) q Q) as [F _]. destruct (floor_real (hi * p') q' Q') as [_ G].
  rewrite mult_IZR in F, G. rewrite plus_IZR.
  replace (IZR lo * IZR p / IZR q) with (IZR lo * (IZR p / IZR q)) in F by (unfold Rdiv; ring).
  replace (IZR hi * IZR p' / IZR q') with (IZR hi * (IZR p' / IZR q')) in G by (unfold Rdiv; ring).
  replace (IZR S * r ^ Datatypes.S n) with ((IZR S * r ^ n) * r) by (simpl; ring).
  split; [|split].
  - apply IZR_le. apply Z.div_pos; [|exact Q]. apply Z.mul_nonneg_nonneg; [apply le_IZR; exact Z0|exact P].
  - eapply Rle_trans; [exact F|]. apply Rmult_le_compat; assumption.
  - left. eapply Rle_lt_trans; [|exact G]. apply Rmult_le_compat; try assumption; lra.
Qed.
Theorem tube_sound : forall p q p' q' r S n, (0 <= S)%Z -> rate p q p' q' r ->
  holds r S n (tube p q p' q' S n).
Proof.
  intros p q p' q' r S n H R. induction n as [|n IH].
  - unfold holds. cbn. rewrite Rmult_1_r. pose proof (IZR_le _ _ H). lra.
  - cbn [tube]. apply step_sound; assumption.
Qed.
Theorem clock_law : forall g p0 t,
  derivable_pt_lim (fun s => p0 * exp (- g * s)) t (- g * (p0 * exp (- g * t))).
Proof.
  intros g p0 t.
  replace (- g * (p0 * exp (- g * t))) with (p0 * (exp (- g * t) * (- g * 1))) by ring.
  apply (derivable_pt_lim_scal (fun s => exp (- g * s)) p0).
  apply (derivable_pt_lim_comp (fun s => - g * s) exp).
  - apply (derivable_pt_lim_scal id (- g)). apply derivable_pt_lim_id.
  - apply derivable_pt_lim_exp.
Qed.
Lemma tangent : forall x, 1 + x <= exp x.
Proof. intro x. destruct (Req_dec x 0) as [H|H]; [rewrite H, exp_0; lra|]. pose proof (exp_ineq1 x H). lra. Qed.
Lemma exp_pow : forall x k, exp (INR k * x) = exp x ^ k.
Proof. intros x k. induction k as [|k IH]; [simpl; rewrite Rmult_0_l; apply exp_0|].
  rewrite S_INR, Rmult_plus_distr_r, exp_plus, IH, Rmult_1_l. simpl. ring. Qed.
Theorem trace_sound : forall p q p' q' r S, rate p q p' q' r -> forall n m s, holds r S m s ->
  forall i d, (i < n)%nat -> holds r S (m + Datatypes.S i) (nth i (trace p q p' q' n s) d).
Proof.
  intros p q p' q' r S R n. induction n as [|n IH]; intros m s H i d L; [lia|].
  cbn [trace]. cbv zeta. destruct i as [|i]; cbn [nth].
  - replace (m + 1)%nat with (Datatypes.S m) by lia. apply step_sound; assumption.
  - replace (m + Datatypes.S (Datatypes.S i))%nat with (Datatypes.S m + Datatypes.S i)%nat by lia.
    apply IH; [apply step_sound; assumption|lia].
Qed.
Theorem decay_rate : rate 15 17 15 17 (15 / 17).
Proof. unfold rate. repeat split; try lia; lra. Qed.
Theorem clock_rate : forall N, (1 < N)%Z -> rate (N - 1) N N (N + 1) (exp (- / IZR N)).
Proof.
  intros N H. assert (N1 : 1 < IZR N) by (apply IZR_lt; exact H).
  assert (I : 0 < / IZR N) by (apply Rinv_0_lt_compat; lra).
  unfold rate. rewrite minus_IZR, plus_IZR. repeat split; try lia.
  - replace ((IZR N - 1) / IZR N) with (1 + - / IZR N) by (field; lra). apply tangent.
  - rewrite exp_Ropp. replace (IZR N / (IZR N + 1)) with (/ (1 + / IZR N)) by (field; lra).
    apply Rinv_le_contravar; [lra|apply tangent].
Qed.
Theorem clock_time : forall N k, (0 < N)%Z -> exp (- / IZR N) ^ k = exp (- (INR k / IZR N)).
Proof. intros N k H. rewrite <- exp_pow. f_equal. unfold Rdiv. ring. Qed.
Definition leak (c g d : R) : R := 4 * c ^ 2 / (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2).
Theorem steady_unique : forall c g d q x y, 0 < g ->
  2 * c * y - g * q = 0 -> - d * y - g / 2 * x = 0 -> - c * (2 * q - 1) + d * x - g / 2 * y = 0 ->
  q = leak c g d.
Proof.
  intros c g d q x y G E1 E2 E3. unfold leak.
  assert (D : 0 < g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2) by nra.
  apply Rmult_eq_reg_r with (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2); [|lra].
  replace (4 * c ^ 2 / (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2) * (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2)) with (4 * c ^ 2) by (field; lra).
  apply Rmult_eq_reg_l with g; [|lra].
  assert (X : g * x = - 2 * d * y) by lra.
  assert (Q : g * q = 2 * c * y) by lra.
  assert (Y : g * (- c * (2 * q - 1) + d * x - g / 2 * y) = 0) by (rewrite E3; ring).
  assert (Y2 : - 4 * c ^ 2 * y + c * g - 2 * d ^ 2 * y - g ^ 2 / 2 * y = 0).
  { transitivity (- 2 * c * (g * q) + c * g + d * (g * x) - g ^ 2 / 2 * y); [rewrite X, Q; ring|]. rewrite <- Y. field. }
  replace (g * (q * (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2))) with ((g * q) * (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2)) by ring.
  rewrite Q.
  replace (2 * c * y * (g ^ 2 + 8 * c ^ 2 + 4 * d ^ 2)) with (4 * c * (g ^ 2 / 2 * y + 4 * c ^ 2 * y + 2 * d ^ 2 * y)) by field.
  replace (g ^ 2 / 2 * y + 4 * c ^ 2 * y + 2 * d ^ 2 * y) with (c * g) by lra. ring.
Qed.
Definition near (a : Z) (x : R) : Prop := IZR a / 1000000000 <= x <= IZR (a + 1) / 1000000000.
Lemma tg0 : near 809523809 (PI_2_3_7_tg 0).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Lemma tg1 : near 25663175 (PI_2_3_7_tg 1).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Lemma tg2 : near 1657990 (PI_2_3_7_tg 2).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Lemma tg3 : near 130815 (PI_2_3_7_tg 3).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Lemma tg4 : near 11292 (PI_2_3_7_tg 4).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Lemma tg5 : near 1026 (PI_2_3_7_tg 5).
Proof. unfold near, PI_2_3_7_tg, Ratan_seq. cbn [Nat.mul Nat.add pow INR Z.add Pos.add Pos.succ]. split; lra. Qed.
Theorem pi_bounds : 314159 / 100000 < PI < 31416 / 10000.
Proof.
  destruct (PI_2_3_7_ineq 2) as [A B]. unfold tg_alt in A, B.
  cbn [sum_f_R0 Nat.mul Nat.add pow] in A, B.
  pose proof tg0 as T0. pose proof tg1 as T1. pose proof tg2 as T2.
  pose proof tg3 as T3. pose proof tg4 as T4. pose proof tg5 as T5.
  unfold near in T0, T1, T2, T3, T4, T5. cbn [Z.add Pos.add Pos.succ] in T0, T1, T2, T3, T4, T5.
  split; lra.
Qed.
Definition y0 : R := (314159 / 100000) ^ 2 / 64.
Definition y1 : R := (31416 / 10000) ^ 2 / 64.
Lemma detuning : y0 < 4 * (PI / 16) ^ 2 < y1.
Proof. pose proof pi_bounds. unfold y0, y1. split; nra. Qed.
Theorem leak_enclose : forall c g lo hi, 0 < g -> 0 <= lo -> 0 <= hi ->
  lo * (g ^ 2 + 8 * c ^ 2 + y1) < 4 * c ^ 2 -> 4 * c ^ 2 < hi * (g ^ 2 + 8 * c ^ 2 + y0) ->
  lo < leak c g (PI / 16) < hi.
Proof.
  intros c g lo hi G L0 H0 L H. unfold leak. destruct detuning as [A B].
  set (y := 4 * (PI / 16) ^ 2) in *.
  assert (Y : 0 < y0) by (unfold y0; lra).
  assert (D : 0 < g ^ 2 + 8 * c ^ 2 + y) by nra.
  split; apply Rmult_lt_reg_r with (g ^ 2 + 8 * c ^ 2 + y); try exact D;
  replace (4 * c ^ 2 / (g ^ 2 + 8 * c ^ 2 + y) * (g ^ 2 + 8 * c ^ 2 + y)) with (4 * c ^ 2) by (field; lra); nra.
Qed.
Theorem retention : 990199782 / 1000000000 < 1 - leak 1 20 (PI / 16) < 990199783 / 1000000000.
Proof.
  pose proof (leak_enclose 1 20 (9800217/1000000000) (9800218/1000000000)) as H.
  unfold y0, y1 in H. lra.
Qed.
