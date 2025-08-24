;; VerificationOracle.clar
;; A contract for community-driven verification of educational resources in the Decentralized Collaborative Learning Network.
;; Supports submission of resource hashes, voting with reputation-weighted scores, and immutable verification records.
;; Integrates with GroupRegistry for group validation and uses reputation scores for vote weighting.

;; Traits
(use-trait group-registry .GroupRegistry.group-registry-trait)
(use-trait reputation-tracker .ReputationTracker.reputation-tracker-trait)

;; Constants
(define-constant CONTRACT_OWNER tx-sender)
(define-constant ERR_UNAUTHORIZED (err u100))
(define-constant ERR_PAUSED (err u101))
(define-constant ERR_INVALID_GROUP (err u102))
(define-constant ERR_INVALID_RESOURCE (err u103))
(define-constant ERR_ALREADY_VOTED (err u104))
(define-constant ERR_VOTING_CLOSED (err u105))
(define-constant ERR_INVALID_HASH (err u106))
(define-constant ERR_METADATA_TOO_LONG (err u107))
(define-constant ERR_NOT_ACTIVE (err u108))
(define-constant MAX_METADATA_LEN u500)
(define-constant VOTE_THRESHOLD u60) ;; 60% weighted approval needed
(define-constant VOTING_PERIOD u1440) ;; ~1 day in blocks (10 min/block)
(define-constant MAX_VOTERS u50)

;; Data Variables
(define-data-var paused bool false)
(define-data-var admin principal CONTRACT_OWNER)
(define-data-var resource-counter uint u0)

;; Data Maps
(define-map resources
    { resource-id: uint }
    {
        submitter: principal,
        group-id: uint,
        hash: (buff 32),
        metadata: (string-utf8 500),
        description: (string-utf8 200),
        submitted-at: uint,
        verified: bool,
        verification-score: uint,
        voting-ends: uint
    }
)

(define-map votes
    { resource-id: uint, voter: principal }
    {
        weight: uint,
        approve: bool,
        voted-at: uint
    }
)

(define-map vote-totals
    { resource-id: uint }
    {
        total-weight: uint,
        approval-weight: uint,
        voter-count: uint,
        voters: (list 50 principal)
    }
)

;; Public Functions
(define-public (submit-resource (group-id uint) (hash (buff 32)) (metadata (string-utf8 500)) (description (string-utf8 200)) (group-registry <group-registry>))
    (let
        (
            (resource-id (+ (var-get resource-counter) u1))
            (group-details (unwrap! (contract-call? group-registry get-group-details group-id) ERR_INVALID_GROUP))
            (is-member (is-some (index-of (get members group-details) tx-sender)))
        )
        (asserts! (not (var-get paused)) ERR_PAUSED)
        (asserts! (get active group-details) ERR_NOT_ACTIVE)
        (asserts! is-member ERR_UNAUTHORIZED)
        (asserts! (> (len metadata) u0) ERR_METADATA_TOO_LONG)
        (asserts! (<= (len metadata) MAX_METADATA_LEN) ERR_METADATA_TOO_LONG)
        (asserts! (is-eq (len hash) u32) ERR_INVALID_HASH)
        (map-set resources
            { resource-id: resource-id }
            {
                submitter: tx-sender,
                group-id: group-id,
                hash: hash,
                metadata: metadata,
                description: description,
                submitted-at: block-height,
                verified: false,
                verification-score: u0,
                voting-ends: (+ block-height VOTING_PERIOD)
            }
        )
        (map-set vote-totals
            { resource-id: resource-id }
            { total-weight: u0, approval-weight: u0, voter-count: u0, voters: (list ) }
        )
        (var-set resource-counter resource-id)
        (ok resource-id)
    )
)

(define-public (vote-on-resource (resource-id uint) (approve bool) (group-registry <group-registry>) (reputation-tracker <reputation-tracker>))
    (let
        (
            (resource (unwrap! (map-get? resources { resource-id: resource-id }) ERR_INVALID_RESOURCE))
            (group-details (unwrap! (contract-call? group-registry get-group-details (get group-id resource)) ERR_INVALID_GROUP))
            (reputation (unwrap! (contract-call? reputation-tracker get-reputation tx-sender) ERR_UNAUTHORIZED))
            (vote-record (default-to { total-weight: u0, approval-weight: u0, voter-count: u0, voters: (list ) } (map-get? vote-totals { resource-id: resource-id })))
            (is-member (is-some (index-of (get members group-details) tx-sender)))
        )
        (asserts! (not (var-get paused)) ERR_PAUSED)
        (asserts! (get active group-details) ERR_NOT_ACTIVE)
        (asserts! is-member ERR_UNAUTHORIZED)
        (asserts! (< block-height (get voting-ends resource)) ERR_VOTING_CLOSED)
        (asserts! (is-none (map-get? votes { resource-id: resource-id, voter: tx-sender })) ERR_ALREADY_VOTED)
        (map-set votes
            { resource-id: resource-id, voter: tx-sender }
            {
                weight: reputation,
                approve: approve,
                voted-at: block-height
            }
        )
        (map-set vote-totals
            { resource-id: resource-id }
            {
                total-weight: (+ (get total-weight vote-record) reputation),
                approval-weight: (if approve (+ (get approval-weight vote-record) reputation) (get approval-weight vote-record)),
                voter-count: (+ (get voter-count vote-record) u1),
                voters: (unwrap! (as-max-len? (cons tx-sender (get voters vote-record)) MAX_VOTERS) ERR_UNAUTHORIZED)
            }
        )
        (ok true)
    )
)

(define-public (finalize-verification (resource-id uint))
    (let
        (
            (resource (unwrap! (map-get? resources { resource-id: resource-id }) ERR_INVALID_RESOURCE))
            (vote-record (unwrap! (map-get? vote-totals { resource-id: resource-id }) ERR_INVALID_RESOURCE))
        )
        (asserts! (not (var-get paused)) ERR_PAUSED)
        (asserts! (>= block-height (get voting-ends resource)) ERR_VOTING_CLOSED)
        (asserts! (not (get verified resource)) ERR_INVALID_RESOURCE)
        (let
            (
                (score (/ (* (get approval-weight vote-record) u100) (get total-weight vote-record)))
                (verified (>= score VOTE_THRESHOLD))
            )
            (map-set resources
                { resource-id: resource-id }
                (merge resource { verified: verified, verification-score: score })
            )
            (ok verified)
        )
    )
)

(define-public (pause-contract)
    (begin
        (asserts! (is-eq tx-sender (var-get admin)) ERR_UNAUTHORIZED)
        (var-set paused true)
        (ok true)
    )
)

(define-public (unpause-contract)
    (begin
        (asserts! (is-eq tx-sender (var-get admin)) ERR_UNAUTHORIZED)
        (var-set paused false)
        (ok true)
    )
)

(define-public (set-admin (new-admin principal))
    (begin
        (asserts! (is-eq tx-sender (var-get admin)) ERR_UNAUTHORIZED)
        (var-set admin new-admin)
        (ok true)
    )
)

;; Read-Only Functions
(define-read-only (get-resource-details (resource-id uint))
    (map-get? resources { resource-id: resource-id })
)

(define-read-only (get-vote-status (resource-id uint))
    (map-get? vote-totals { resource-id: resource-id })
)

(define-read-only (get-voter-details (resource-id uint) (voter principal))
    (map-get? votes { resource-id: resource-id, voter: voter })
)

(define-read-only (is-paused)
    (ok (var-get paused))
)

(define-read-only (get-resource-counter)
    (ok (var-get resource-counter))
)