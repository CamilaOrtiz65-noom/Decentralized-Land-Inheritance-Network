;; contracts/LandDeedNFT.clar
(define-non-fungible-token land-deed uint)

(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-DEED-ID u101)
(define-constant ERR-DEED-NOT-FOUND u102)
(define-constant ERR-INVALID-LOCATION u103)
(define-constant ERR-INVALID-SIZE u104)
(define-constant ERR-INVALID-DESCRIPTION u105)
(define-constant ERR-INVALID-TRANSFER u106)
(define-constant ERR-METADATA-LOCKED u107)
(define-constant ERR-INVALID-OWNER u108)
(define-constant ERR-DEED-ALREADY-MINTED u109)
(define-constant ERR-INVALID-UPDATE-PARAM u110)
(define-constant ERR-MAX-DEEDS-EXCEEDED u111)
(define-constant ERR-INVALID-STATUS u112)
(define-constant ERR-INVALID-TIMESTAMP u113)
(define-constant ERR-INVALID-VERIFIER u114)
(define-constant ERR-INVALID-UPDATE-TYPE u115)
(define-constant ERR-INVALID-UPDATE-VALUE u116)
(define-constant ERR-INVALID-GPS u117)
(define-constant ERR-INVALID-CADASTRAL u118)
(define-constant ERR-INVALID-LEGAL-REF u119)
(define-constant ERR-INVALID-ZONING u120)

(define-data-var next-deed-id uint u1)
(define-data-var max-deeds uint u100000)
(define-data-var authority-contract (optional principal) none)
(define-data-var creation-fee uint u500)

(define-map deed-metadata
  uint
  {
    owner: principal,
    location: (string-ascii 256),
    size-sq-meters: uint,
    description: (string-ascii 512),
    gps-coordinates: (string-ascii 64),
    cadastral-reference: (string-ascii 128),
    legal-reference: (string-ascii 256),
    zoning-type: (string-ascii 32),
    status: (string-ascii 32),
    created-at: uint,
    updated-at: uint,
    locked: bool
  }
)

(define-map deed-history
  uint
  (list 50 {
    timestamp: uint,
    action: (string-ascii 64),
    actor: principal,
    details: (string-ascii 256)
  })
)

(define-map location-index
  { location: (string-ascii 256), size: uint }
  uint
)

(define-map owner-deeds
  principal
  (list 1000 uint)
)

(define-read-only (get-deed (id uint))
  (map-get? deed-metadata id)
)

(define-read-only (get-deed-history (id uint))
  (map-get? deed-history id)
)

(define-read-only (get-deed-by-location (location (string-ascii 256)) (size uint))
  (map-get? location-index { location: location, size: size })
)

(define-read-only (get-owner-deeds (owner principal))
  (map-get? owner-deeds owner)
)

(define-read-only (is-deed-registered (location (string-ascii 256)) (size uint))
  (is-some (map-get? location-index { location: location, size: size }))
)

(define-private (validate-location (loc (string-ascii 256)))
  (ok (and (> (len loc) u0) (<= (len loc) u256)))
)

(define-private (validate-size (size uint))
  (ok (> size u0))
)

(define-private (validate-description (desc (string-ascii 512)))
  (ok (<= (len desc) u512))
)

(define-private (validate-gps (gps (string-ascii 64)))
  (ok (and (> (len gps) u0) (<= (len gps) u64)))
)

(define-private (validate-cadastral (ref (string-ascii 128)))
  (ok (<= (len ref) u128))
)

(define-private (validate-legal-ref (ref (string-ascii 256)))
  (ok (<= (len ref) u256))
)

(define-private (validate-zoning (zone (string-ascii 32)))
  (ok (or
        (is-eq zone "residential")
        (is-eq zone "commercial")
        (is-eq zone "agricultural")
        (is-eq zone "industrial")
        (is-eq zone "mixed")
        (is-eq zone "public")))
)

(define-private (validate-status (status (string-ascii 32)))
  (ok (or
        (is-eq status "active")
        (is-eq status "inactive")
        (is-eq status "disputed")
        (is-eq status "transferred")
        (is-eq status "sold")))
)

(define-private (validate-principal (p principal))
  (ok (not (is-eq p 'SP000000000000000000002Q6VF78)))
)

(define-public (set-authority-contract (contract principal))
  (let ((validated (try! (validate-principal contract))))
    (asserts! (is-none (var-get authority-contract)) (err ERR-INVALID-VERIFIER))
    (var-set authority-contract (some contract))
    (ok true))
)

(define-public (set-creation-fee (fee uint))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-VERIFIER))
    (var-set creation-fee fee)
    (ok true))
)

(define-public (set-max-deeds (max uint))
  (begin
    (asserts! (> max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-INVALID-VERIFIER))
    (var-set max-deeds max)
    (ok true))
)

(define-public (mint-deed
  (location (string-ascii 256))
  (size-sq-meters uint)
  (description (string-ascii 512))
  (gps-coordinates (string-ascii 64))
  (cadastral-reference (string-ascii 128))
  (legal-reference (string-ascii 256))
  (zoning-type (string-ascii 32))
)
  (let (
        (deed-id (var-get next-deed-id))
        (current-max (var-get max-deeds))
        (authority (unwrap! (var-get authority-contract) (err ERR-INVALID-VERIFIER)))
      )
    (asserts! (< deed-id current-max) (err ERR-MAX-DEEDS-EXCEEDED))
    (try! (validate-location location))
    (try! (validate-size size-sq-meters))
    (try! (validate-description description))
    (try! (validate-gps gps-coordinates))
    (try! (validate-cadastral cadastral-reference))
    (try! (validate-legal-ref legal-reference))
    (try! (validate-zoning zoning-type))
    (asserts! (not (is-deed-registered location size-sq-meters)) (err ERR-DEED-ALREADY-MINTED))
    (try! (stx-transfer? (var-get creation-fee) tx-sender authority))
    (try! (nft-mint? land-deed deed-id tx-sender))
    (map-set deed-metadata deed-id
      {
        owner: tx-sender,
        location: location,
        size-sq-meters: size-sq-meters,
        description: description,
        gps-coordinates: gps-coordinates,
        cadastral-reference: cadastral-reference,
        legal-reference: legal-reference,
        zoning-type: zoning-type,
        status: "active",
        created-at: block-height,
        updated-at: block-height,
        locked: false
      }
    )
    (map-set deed-history deed-id (list {
      timestamp: block-height,
      action: "minted",
      actor: Ttx-sender,
      details: "Initial deed creation"
    }))
    (map-set location-index { location: location, size: size-sq-meters } deed-id)
    (let ((current-list (default-to (list) (map-get? owner-deeds tx-sender))))
      (map-set owner-deeds tx-sender (append current-list deed-id)))
    (var-set next-deed-id (+ deed-id u1))
    (print { event: "deed-minted", id: deed-id, owner: tx-sender })
    (ok deed-id)
  )
)

(define-public (transfer-deed (deed-id uint) (recipient principal))
  (let ((deed (unwrap! (get-deed deed-id) (err ERR-DEED-NOT-FOUND)))
        (current-owner (get owner deed)))
    (asserts! (is-eq tx-sender current-owner) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (get locked deed)) (err ERR-METADATA-LOCKED))
    (try! (nft-transfer? land-deed deed-id tx-sender recipient))
    (map-set deed-metadata deed-id
      (merge deed
        {
          owner: recipient,
          status: "transferred",
          updated-at: block-height
        }
      )
    )
    (let ((history (default-to (list) (map-get? deed-history deed-id))))
      (map-set deed-history deed-id
        (take 50 (append history {
          timestamp: block-height,
          action: "transferred",
          actor: tx-sender,
          details: (concat "to " (principal-to-string recipient))
        }))
      )
    )
    (let ((sender-list (unwrap-panic (map-get? owner-deeds tx-sender))))
      (map-set owner-deeds tx-sender (filter (lambda (id) (not (is-eq id deed-id))) sender-list)))
    (let ((recipient-list (default-to (list) (map-get? owner-deeds recipient))))
      (map-set owner-deeds recipient (append recipient-list deed-id)))
    (print { event: "deed-transferred", id: deed-id, from: tx-sender, to: recipient })
    (ok true))
)

(define-public (update-deed-metadata
  (deed-id uint)
  (new-location (optional (string-ascii 256)))
  (new-size (optional uint))
  (new-description (optional (string-ascii 512)))
  (new-gps (optional (string-ascii 64)))
  (new-cadastral (optional (string-ascii 128)))
  (new-legal (optional (string-ascii 256)))
  (new-zoning (optional (string-ascii 32)))
  (new-status (optional (string-ascii 32)))
)
  (let ((deed (unwrap! (get-deed deed-id) (err ERR-DEED-NOT-FOUND)))
        (current-owner (get owner deed)))
    (asserts! (is-eq tx-sender current-owner) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (get locked deed)) (err ERR-METADATA-LOCKED))
    (match new-location loc (try! (validate-location loc)) (ok true))
    (match new-size size (try! (validate-size size)) (ok true))
    (match new-description desc (try! (validate-description desc)) (ok true))
    (match new-gps gps (try! (validate-gps gps)) (ok true))
    (match new-cadastral ref (try! (validate-cadastral ref)) (ok true))
    (match new-legal ref (try! (validate-legal-ref ref)) (ok true))
    (match new-zoning zone (try! (validate-zoning zone)) (ok true))
    (match new-status status (try! (validate-status status)) (ok true))
    (let ((updated-deed
            (merge deed
              {
                location: (default-to (get location deed) new-location),
                size-sq-meters: (default-to (get size-sq-meters deed) new-size),
                description: (default-to (get description deed) new-description),
                gps-coordinates: (default-to (get gps-coordinates deed) new-gps),
                cadastral-reference: (default-to (get cadastral-reference deed) new-cadastral),
                legal-reference: (default-to (get legal-reference deed) new-legal),
                zoning-type: (default-to (get zoning-type deed) new-zoning),
                status: (default-to (get status deed) new-status),
                updated-at: block-height
              }
            )))
      (map-set deed-metadata deed-id updated-deed)
      (let ((history (default-to (list) (map-get? deed-history deed-id))))
        (map-set deed-history deed-id
          (take 50 (append history {
            timestamp: block-height,
            action: "metadata-updated",
            actor: tx-sender,
            details: "Partial update"
          }))
        )
      )
      (print { event: "deed-updated", id: deed-id })
      (ok true)
    )
  )
)

(define-public (lock-metadata (deed-id uint))
  (let ((deed (unwrap! (get-deed deed-id) (err ERR-DEED-NOT-FOUND))))
    (asserts! (is-eq tx-sender (get owner deed)) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (get locked deed)) (err ERR-METADATA-LOCKED))
    (map-set deed-metadata deed-id (merge deed { locked: true, updated-at: block-height }))
    (let ((history (default-to (list) (map-get? deed-history deed-id))))
      (map-set deed-history deed-id
        (take 50 (append history {
          timestamp: block-height,
          action: "metadata-locked",
          actor: tx-sender,
          details: "Immutable state"
        }))
      )
    )
    (ok true))
)

(define-public (get-deed-count)
  (ok (- (var-get next-deed-id) u1))
)