(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-FLIGHT-NUMBER u101)
(define-constant ERR-INVALID-DELAY-MINUTES u102)
(define-constant ERR-INVALID-REASON u103)
(define-constant ERR-INVALID-AIRLINE u104)
(define-constant ERR-INVALID-AIRPORT u105)
(define-constant ERR-INVALID-EXPECTED-DEPARTURE u106)
(define-constant ERR-INVALID-ACTUAL-DEPARTURE u107)
(define-constant ERR-INVALID-DELAY-CODE u108)
(define-constant ERR-INVALID-TIMESTAMP u109)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u110)
(define-constant ERR-INVALID-STATUS u111)
(define-constant ERR-RECORD-ALREADY-EXISTS u112)
(define-constant ERR-RECORD-NOT-FOUND u113)
(define-constant ERR-UPDATE-NOT-ALLOWED u114)
(define-constant ERR-INVALID-UPDATE-PARAM u115)
(define-constant ERR-MAX-RECORDS-EXCEEDED u116)
(define-constant ERR-INVALID-LOCATION u117)
(define-constant ERR-INVALID-PASSENGER-COUNT u118)
(define-constant ERR-INVALID-WEATHER-CONDITION u119)
(define-constant ERR-INVALID-VERIFICATION-LEVEL u120)

(define-data-var next-record-id uint u0)
(define-data-var max-records uint u1000000)
(define-data-var submission-fee uint u100)
(define-data-var authority-contract (optional principal) none)

(define-map flight-records
  (string-ascii 10)
  {
    delay-minutes: uint,
    timestamp: uint,
    reason: (string-ascii 100),
    submitter: principal,
    airline: (string-ascii 50),
    airport: (string-ascii 10),
    expected-departure: uint,
    actual-departure: uint,
    delay-code: uint,
    status: (string-ascii 20),
    location: (string-ascii 100),
    passenger-count: uint,
    weather-condition: (string-ascii 50),
    verification-level: uint
  }
)

(define-map record-updates
  (string-ascii 10)
  {
    update-delay-minutes: uint,
    update-reason: (string-ascii 100),
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-flight-record (flight-number (string-ascii 10)))
  (map-get? flight-records flight-number)
)

(define-read-only (get-record-updates (flight-number (string-ascii 10)))
  (map-get? record-updates flight-number)
)

(define-read-only (is-record-registered (flight-number (string-ascii 10)))
  (is-some (map-get? flight-records flight-number))
)

(define-private (validate-flight-number (number (string-ascii 10)))
  (if (and (> (len number) u0) (<= (len number) u10))
      (ok true)
      (err ERR-INVALID-FLIGHT-NUMBER))
)

(define-private (validate-delay-minutes (minutes uint))
  (if (>= minutes u0)
      (ok true)
      (err ERR-INVALID-DELAY-MINUTES))
)

(define-private (validate-reason (reason (string-ascii 100)))
  (if (<= (len reason) u100)
      (ok true)
      (err ERR-INVALID-REASON))
)

(define-private (validate-airline (airline (string-ascii 50)))
  (if (<= (len airline) u50)
      (ok true)
      (err ERR-INVALID-AIRLINE))
)

(define-private (validate-airport (airport (string-ascii 10)))
  (if (<= (len airport) u10)
      (ok true)
      (err ERR-INVALID-AIRPORT))
)

(define-private (validate-expected-departure (time uint))
  (if (> time u0)
      (ok true)
      (err ERR-INVALID-EXPECTED-DEPARTURE))
)

(define-private (validate-actual-departure (time uint))
  (if (> time u0)
      (ok true)
      (err ERR-INVALID-ACTUAL-DEPARTURE))
)

(define-private (validate-delay-code (code uint))
  (if (<= code u100)
      (ok true)
      (err ERR-INVALID-DELAY-CODE))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-status (status (string-ascii 20)))
  (if (or (is-eq status "pending") (is-eq status "confirmed") (is-eq status "disputed"))
      (ok true)
      (err ERR-INVALID-STATUS))
)

(define-private (validate-location (loc (string-ascii 100)))
  (if (<= (len loc) u100)
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-passenger-count (count uint))
  (if (> count u0)
      (ok true)
      (err ERR-INVALID-PASSENGER-COUNT))
)

(define-private (validate-weather-condition (cond (string-ascii 50)))
  (if (<= (len cond) u50)
      (ok true)
      (err ERR-INVALID-WEATHER-CONDITION))
)

(define-private (validate-verification-level (level uint))
  (if (<= level u5)
      (ok true)
      (err ERR-INVALID-VERIFICATION-LEVEL))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-records (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-RECORDS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-records new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (add-flight-record
  (flight-number (string-ascii 10))
  (delay-minutes uint)
  (reason (string-ascii 100))
  (airline (string-ascii 50))
  (airport (string-ascii 10))
  (expected-departure uint)
  (actual-departure uint)
  (delay-code uint)
  (status (string-ascii 20))
  (location (string-ascii 100))
  (passenger-count uint)
  (weather-condition (string-ascii 50))
  (verification-level uint)
)
  (let (
        (current-id (var-get next-record-id))
        (current-max (var-get max-records))
        (authority (var-get authority-contract))
      )
    (asserts! (< current-id current-max) (err ERR-MAX-RECORDS-EXCEEDED))
    (try! (validate-flight-number flight-number))
    (try! (validate-delay-minutes delay-minutes))
    (try! (validate-reason reason))
    (try! (validate-airline airline))
    (try! (validate-airport airport))
    (try! (validate-expected-departure expected-departure))
    (try! (validate-actual-departure actual-departure))
    (try! (validate-delay-code delay-code))
    (try! (validate-status status))
    (try! (validate-location location))
    (try! (validate-passenger-count passenger-count))
    (try! (validate-weather-condition weather-condition))
    (try! (validate-verification-level verification-level))
    (asserts! (is-none (map-get? flight-records flight-number)) (err ERR-RECORD-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get submission-fee) tx-sender authority-recipient))
    )
    (map-set flight-records flight-number
      {
        delay-minutes: delay-minutes,
        timestamp: block-height,
        reason: reason,
        submitter: tx-sender,
        airline: airline,
        airport: airport,
        expected-departure: expected-departure,
        actual-departure: actual-departure,
        delay-code: delay-code,
        status: status,
        location: location,
        passenger-count: passenger-count,
        weather-condition: weather-condition,
        verification-level: verification-level
      }
    )
    (var-set next-record-id (+ current-id u1))
    (print { event: "record-added", flight-number: flight-number })
    (ok true)
  )
)

(define-public (update-flight-record
  (flight-number (string-ascii 10))
  (update-delay-minutes uint)
  (update-reason (string-ascii 100))
)
  (let ((record (map-get? flight-records flight-number)))
    (match record
      r
        (begin
          (asserts! (is-eq (get submitter r) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-delay-minutes update-delay-minutes))
          (try! (validate-reason update-reason))
          (asserts! (is-eq (get status r) "pending") (err ERR-UPDATE-NOT-ALLOWED))
          (map-set flight-records flight-number
            {
              delay-minutes: update-delay-minutes,
              timestamp: block-height,
              reason: update-reason,
              submitter: (get submitter r),
              airline: (get airline r),
              airport: (get airport r),
              expected-departure: (get expected-departure r),
              actual-departure: (get actual-departure r),
              delay-code: (get delay-code r),
              status: (get status r),
              location: (get location r),
              passenger-count: (get passenger-count r),
              weather-condition: (get weather-condition r),
              verification-level: (get verification-level r)
            }
          )
          (map-set record-updates flight-number
            {
              update-delay-minutes: update-delay-minutes,
              update-reason: update-reason,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "record-updated", flight-number: flight-number })
          (ok true)
        )
      (err ERR-RECORD-NOT-FOUND)
    )
  )
)

(define-public (finalize-flight-record (flight-number (string-ascii 10)))
  (let ((record (map-get? flight-records flight-number)))
    (match record
      r
        (begin
          (asserts! (is-eq (get submitter r) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (is-eq (get status r) "pending") (err ERR-UPDATE-NOT-ALLOWED))
          (map-set flight-records flight-number
            (merge r { status: "confirmed" })
          )
          (print { event: "record-finalized", flight-number: flight-number })
          (ok true)
        )
      (err ERR-RECORD-NOT-FOUND)
    )
  )
)

(define-public (get-record-count)
  (ok (var-get next-record-id))
)

(define-public (check-record-existence (flight-number (string-ascii 10)))
  (ok (is-record-registered flight-number))
)