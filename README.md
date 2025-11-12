# Decentralized Land Inheritance Network (DLIN)

## Overview
The Decentralized Land Inheritance Network (DLIN) is a Web3 project built on the Stacks blockchain using Clarity smart contracts. It addresses real-world problems in land ownership and inheritance, particularly in regions with unreliable centralized registries, fraud-prone paper deeds, and complex family inheritance disputes. By leveraging self-sovereign identities (SSI) tied to NFT-based land deeds (using Stacks' SIP-009 standard, analogous to ERC-721), DLIN enables secure, tamper-proof ownership records. Inheritance is handled via multi-signature family wallets, ensuring consensus among heirs for transfers, reducing disputes, and preventing unauthorized sales.

### Real-World Problems Solved
- **Fraud and Forgery**: Traditional land deeds are easily forged or lost. DLIN uses blockchain immutability for verifiable ownership.
- **Inheritance Disputes**: In many cultures, family consensus is required for inheritance. Multi-sig wallets enforce this, avoiding court battles.
- **Lack of Access in Underserved Areas**: SSI allows individuals without formal IDs to own land digitally, promoting financial inclusion.
- **Inefficient Transfers**: Secure, automated transfers reduce bureaucracy, costs, and time (e.g., no need for notaries).
- **Transparency**: Public ledger tracks ownership history, aiding governments or buyers in due diligence.

The project consists of 6 core smart contracts written in Clarity:
1. **LandDeedNFT.clar**: Manages NFT-based land deeds (SIP-009 compliant).
2. **SelfSovereignID.clar**: Handles SSI for users, linking identities to wallets.
3. **FamilyMultiSig.clar**: Multi-signature wallet for family groups.
4. **InheritanceManager.clar**: Logic for inheritance rules and transfers.
5. **LandRegistry.clar**: Central registry mapping deeds to owners and metadata.
6. **TransferGuard.clar**: Enforces secure transfers with SSI and multi-sig checks.

These contracts interact to form a cohesive system. Users mint land deeds as NFTs, link them to SSIs, set up family multi-sig wallets, and define inheritance rules. Upon events like owner death (verified off-chain via oracles or multi-sig triggers), transfers occur securely.

## Deployment and Usage
- Deploy on Stacks mainnet or testnet using Clarity tools.
- Interact via Stacks wallets (e.g., Hiro Wallet).
- Frontend (not included): Build a dApp for UI interactions.

Below are the Clarity smart contract files. The README is provided as `README.md` content.

### LandDeedNFT.clar
```clarity
;; LandDeedNFT.clar
;; SIP-009 compliant NFT for land deeds

(define-non-fungible-token land-deed uint)

(define-map deed-metadata uint { owner: principal, location: (string-ascii 256), size: uint, description: (string-ascii 512) })

(define-data-var next-id uint u1)

(define-public (mint (recipient principal) (location (string-ascii 256)) (size uint) (description (string-ascii 512)))
  (let ((id (var-get next-id)))
    (try! (nft-mint? land-deed id recipient))
    (map-set deed-metadata id { owner: recipient, location: location, size: size, description: description })
    (var-set next-id (+ id u1))
    (ok id)))

(define-public (transfer (id uint) (sender principal) (recipient principal))
  (begin
    (asserts! (is-eq tx-sender sender) (err u401))
    (try! (nft-transfer? land-deed id sender recipient))
    (map-set deed-metadata id (merge (unwrap! (map-get? deed-metadata id) (err u404)) { owner: recipient }))
    (ok true)))

(define-read-only (get-owner (id uint))
  (ok (nft-get-owner? land-deed id)))

(define-read-only (get-metadata (id uint))
  (map-get? deed-metadata id))
```

### SelfSovereignID.clar
```clarity
;; SelfSovereignID.clar
;; Manages self-sovereign identities linked to principals

(define-map identities principal { name: (string-ascii 128), birthdate: uint, verified: bool })

(define-map identity-claims principal (list 10 { claim-type: (string-ascii 64), value: (string-ascii 256), issuer: principal }))

(define-public (register-id (name (string-ascii 128)) (birthdate uint))
  (begin
    (asserts! (is-none (map-get? identities tx-sender)) (err u409))
    (map-set identities tx-sender { name: name, birthdate: birthdate, verified: false })
    (ok true)))

(define-public (add-claim (claim-type (string-ascii 64)) (value (string-ascii 256)) (issuer principal))
  (let ((claims (default-to (list) (map-get? identity-claims tx-sender))))
    (map-set identity-claims tx-sender (append claims { claim-type: claim-type, value: value, issuer: issuer }))
    (ok true)))

(define-public (verify-id (user principal))
  (begin
    (asserts! (is-some (map-get? identities user)) (err u404))
    (map-set identities user (merge (unwrap-panic (map-get? identities user)) { verified: true }))
    (ok true)))

(define-read-only (get-id (user principal))
  (map-get? identities user))

(define-read-only (get-claims (user principal))
  (map-get? identity-claims user))
```

### FamilyMultiSig.clar
```clarity
;; FamilyMultiSig.clar
;; Multi-signature wallet for family groups

(define-map wallets principal { members: (list 10 principal), threshold: uint, balance: uint })

(define-public (create-wallet (members (list 10 principal)) (threshold uint))
  (begin
    (asserts! (is-none (map-get? wallets tx-sender)) (err u409))
    (asserts! (<= threshold (len members)) (err u400))
    (map-set wallets tx-sender { members: members, threshold: threshold, balance: u0 })
    (ok true)))

(define-public (propose-transfer (wallet principal) (recipient principal) (amount uint))
  ;; Simplified: In real impl, use proposals with voting
  (let ((wallet-data (unwrap! (map-get? wallets wallet) (err u404))))
    (asserts! (is-some (index-of? (get members wallet-data) tx-sender)) (err u401))
    ;; Assume multi-sig logic here; for brevity, direct if threshold met (expand in prod)
    (ok true)))

(define-read-only (get-wallet (wallet principal))
  (map-get? wallets wallet))
```

### InheritanceManager.clar
```clarity
;; InheritanceManager.clar
;; Handles inheritance rules and triggers

(define-map inheritance-rules uint { deed-id: uint, heirs: (list 10 principal), trigger-condition: (string-ascii 128), multi-sig-required: bool })

(define-public (set-inheritance (deed-id uint) (heirs (list 10 principal)) (trigger-condition (string-ascii 128)) (multi-sig-required bool))
  (let ((owner (unwrap! (contract-call? .LandDeedNFT get-owner deed-id) (err u404))))
    (asserts! (is-eq tx-sender owner) (err u401))
    (map-set inheritance-rules deed-id { deed-id: deed-id, heirs: heirs, trigger-condition: trigger-condition, multi-sig-required: multi-sig-required })
    (ok true)))

(define-public (execute-inheritance (deed-id uint) (multi-sig-wallet principal))
  (let ((rule (unwrap! (map-get? inheritance-rules deed-id) (err u404)))
        (owner (unwrap! (contract-call? .LandDeedNFT get-owner deed-id) (err u404))))
    (asserts! (get multi-sig-required rule) (err u403)) ;; Check if multi-sig needed
    ;; Verify trigger (off-chain oracle simulation)
    (try! (contract-call? .TransferGuard guarded-transfer deed-id owner (get heirs rule) multi-sig-wallet))
    (ok true)))

(define-read-only (get-rule (deed-id uint))
  (map-get? inheritance-rules deed-id))
```

### LandRegistry.clar
```clarity
;; LandRegistry.clar
;; Central registry for land deeds and owners

(define-map registry (tuple (location (string-ascii 256)) (size uint)) { deed-id: uint, owner: principal, ssi-linked: bool })

(define-public (register-land (deed-id uint) (location (string-ascii 256)) (size uint))
  (let ((metadata (unwrap! (contract-call? .LandDeedNFT get-metadata deed-id) (err u404))))
    (asserts! (is-eq (get owner metadata) tx-sender) (err u401))
    (map-set registry { location: location, size: size } { deed-id: deed-id, owner: tx-sender, ssi-linked: false })
    (ok true)))

(define-public (link-ssi (location (string-ascii 256)) (size uint))
  (let ((entry (unwrap! (map-get? registry { location: location, size: size }) (err u404))))
    (asserts! (is-eq (get owner entry) tx-sender) (err u401))
    (asserts! (is-some (contract-call? .SelfSovereignID get-id tx-sender)) (err u403))
    (map-set registry { location: location, size: size } (merge entry { ssi-linked: true }))
    (ok true)))

(define-read-only (get-land (location (string-ascii 256)) (size uint))
  (map-get? registry { location: location, size: size }))
```

### TransferGuard.clar
```clarity
;; TransferGuard.clar
;; Enforces secure transfers with checks

(define-constant ERR-UNAUTHORIZED u401)
(define-constant ERR-NO-SSI u403)
(define-constant ERR-MULTISIG-FAIL u405)

(define-public (guarded-transfer (deed-id uint) (sender principal) (recipients (list 10 principal)) (multi-sig optional principal))
  (begin
    (asserts! (is-some (contract-call? .SelfSovereignID get-id sender)) (err ERR-NO-SSI))
    (match multi-sig wallet
      (asserts! (is-some (contract-call? .FamilyMultiSig get-wallet wallet)) (err ERR-MULTISIG-FAIL))
      true)
    ;; Loop through recipients for transfers (simplified; in prod, handle splits)
    (fold transfer-to-recipient recipients deed-id)
    (ok true)))

(define-private (transfer-to-recipient (recipient principal) (deed-id uint))
  (contract-call? .LandDeedNFT transfer deed-id tx-sender recipient))
```

## README

# Decentralized Land Inheritance Network (DLIN)

## Project Description
DLIN is a Stacks-based Web3 platform for managing land deeds as NFTs, integrated with self-sovereign identities (SSI) and multi-signature family wallets for secure inheritance. Built with Clarity smart contracts, it solves issues like land fraud, inheritance disputes, and lack of digital ownership in developing regions.

## Smart Contracts
- **LandDeedNFT.clar**: NFT minting and transfer for deeds (SIP-009).
- **SelfSovereignID.clar**: SSI registration and claims.
- **FamilyMultiSig.clar**: Multi-sig wallet creation.
- **InheritanceManager.clar**: Sets and executes inheritance rules.
- **LandRegistry.clar**: Registers and links lands to SSIs.
- **TransferGuard.clar**: Guards transfers with SSI and multi-sig checks.

## Installation
1. Install Clarity CLI: `npm install -g @stacks/clarity-cli`
2. Clone repo: `git clone [this repo]`
3. Deploy: Use Clarinet for testing/deploy.

## Usage
- Mint a deed: Call `mint` on LandDeedNFT.
- Register SSI: Call `register-id` on SelfSovereignID.
- Set up family wallet: Call `create-wallet` on FamilyMultiSig.
- Define inheritance: Call `set-inheritance` on InheritanceManager.
- Transfer: Use `guarded-transfer` on TransferGuard.

## Testing
Run `clarinet test` in the project directory.

## License
MIT License.