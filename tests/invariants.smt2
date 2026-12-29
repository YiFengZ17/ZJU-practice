; Each query asks for a violation. Expected: six unsat, then two sat.
; Exact real arithmetic, max scores in integer tenths. No floating point claim.
(declare-const maximum Int)
(declare-const earned Real)
(declare-const weight Real)
(define-fun credit ((s Real)) Int
  (ite (> (to_int (+ s 0.5)) maximum) maximum (to_int (+ s 0.5))))
(assert (and (>= maximum 0) (>= weight 0) (>= earned 0)
             (<= (+ earned weight) maximum)))
; 1. Adding one correct blank cannot reduce credit. Full credit is attainable.
(push)
(assert (or (< (credit earned) 0)
            (< (credit (+ earned weight)) (credit earned))
            (> (credit (+ earned weight)) maximum)
            (distinct (credit (to_real maximum)) maximum)))
(check-sat)
(pop)

; 2. Inductive step of scorePaper, base case all four accumulators zero.
(declare-const num Int)
(declare-const right Int)
(declare-const got Int)
(declare-const total Int)
(declare-const auto Bool)
(declare-const correct Bool)
(assert (and (<= 0 right num) (<= 0 got total)))
(define-fun n () Int (+ num (ite auto 1 0)))
(define-fun r () Int (+ right (ite (and auto correct) 1 0)))
(define-fun g () Int (+ got (ite auto (credit earned) 0)))
(define-fun t () Int (+ total (ite auto maximum 0)))
(push)
(assert (not (and (<= 0 r n) (<= 0 g t)
  (or auto (and (= n num) (= r right) (= g got) (= t total))))))
(check-sat)
(pop)

; 3. Nonempty dense answers: all implies some, by induction from one slot.
(declare-const all Bool)
(declare-const some Bool)
(declare-const filled Bool)
(push)
(assert (=> all some))
(assert (and (and all filled) (not (or some filled))))
(check-sat)
(pop)

; 4. Two distinct surviving IDs cannot target one position if lookup is a left inverse.
(declare-fun pos (Int) Int)
(declare-fun idAt (Int) Int)
(declare-const a Int)
(declare-const b Int)
(assert (distinct a b))
(push)
(assert (and (= (idAt (pos a)) a) (= (idAt (pos b)) b) (= (pos a) (pos b))))
(check-sat)
(pop)

; 5. Saving a different set cannot change this set.
(declare-const db (Array Int Int))
(declare-const val Int)
(push)
(assert (distinct (select (store db a val) b) (select db b)))
(check-sat)
(pop)

; 6. With a completed intervening save, stale revision is rejected.
(define-fun guarded ((expected Int) (current Int) (next Int)) Int
  (ite (= expected current) next current))
(push)
(assert (distinct (guarded a b val) b))
(check-sat)
(pop)

; 7. Two checks before either write can still allow lost updates.
(push)
(assert (and (= (guarded val val a) a) (= (guarded val val b) b)
             (distinct (select (store (store db 0 a) 0 b) 0) a)))
(check-sat)
(pop)
; 8. Legacy positional storage cannot distinguish a swap.
(push)
(assert (and (= (select db 0) a) (distinct (select db 0) b)))
(check-sat)
(pop)
