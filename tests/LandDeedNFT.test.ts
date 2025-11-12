// tests/LandDeedNFT.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import {
  uintCV,
  stringAsciiCV,
  someCV,
  noneCV,
  principalCV,
  listCV,
  tupleCV,
  bufferCV,
} from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_DEED_ID = 101;
const ERR_DEED_NOT_FOUND = 102;
const ERR_INVALID_LOCATION = 103;
const ERR_INVALID_SIZE = 104;
const ERR_INVALID_DESCRIPTION = 105;
const ERR_INVALID_TRANSFER = 106;
const ERR_METADATA_LOCKED = 107;
const ERR_INVALID_OWNER = 108;
const ERR_DEED_ALREADY_MINTED = 109;
const ERR_INVALID_UPDATE_PARAM = 110;
const ERR_MAX_DEEDS_EXCEEDED = 111;
const ERR_INVALID_STATUS = 112;
const ERR_INVALID_VERIFIER = 114;
const ERR_INVALID_GPS = 117;
const ERR_INVALID_CADASTRAL = 118;
const ERR_INVALID_LEGAL_REF = 119;
const ERR_INVALID_ZONING = 120;

interface DeedMetadata {
  owner: string;
  location: string;
  "size-sq-meters": bigint;
  description: string;
  "gps-coordinates": string;
  "cadastral-reference": string;
  "legal-reference": string;
  "zoning-type": string;
  status: string;
  "created-at": bigint;
  "updated-at": bigint;
  locked: boolean;
}

interface HistoryEntry {
  timestamp: bigint;
  action: string;
  actor: string;
  details: string;
}

interface Result<T> {
  ok: boolean;
  value: T | number;
}

class LandDeedNFTMock {
  state: {
    nextDeedId: bigint;
    maxDeeds: bigint;
    authorityContract: string | null;
    creationFee: bigint;
    deedMetadata: Map<bigint, DeedMetadata>;
    deedHistory: Map<bigint, HistoryEntry[]>;
    locationIndex: Map<string, bigint>;
    ownerDeeds: Map<string, bigint[]>;
    stxTransfers: Array<{ amount: bigint; from: string; to: string | null }>;
  } = {
    nextDeedId: BigInt(1),
    maxDeeds: BigInt(100000),
    authorityContract: null,
    creationFee: BigInt(500),
    deedMetadata: new Map(),
    deedHistory: new Map(),
    locationIndex: new Map(),
    ownerDeeds: new Map(),
    stxTransfers: [],
  };

  blockHeight: bigint = BigInt(100);
  caller: string = "ST1TEST";

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextDeedId: BigInt(1),
      maxDeeds: BigInt(100000),
      authorityContract: null,
      creationFee: BigInt(500),
      deedMetadata: new Map(),
      deedHistory: new Map(),
      locationIndex: new Map(),
      ownerDeeds: new Map(),
      stxTransfers: [],
    };
    this.blockHeight = BigInt(100);
    this.caller = "ST1TEST";
  }

  setAuthorityContract(contract: string): Result<boolean> {
    if (contract === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: ERR_INVALID_VERIFIER };
    }
    this.state.authorityContract = contract;
    return { ok: true, value: true };
  }

  setCreationFee(fee: bigint): Result<boolean> {
    if (!this.state.authorityContract) {
      return { ok: false, value: ERR_INVALID_VERIFIER };
    }
    this.state.creationFee = fee;
    return { ok: true, value: true };
  }

  setMaxDeeds(max: bigint): Result<boolean> {
    if (max <= BigInt(0)) {
      return { ok: false, value: ERR_INVALID_UPDATE_PARAM };
    }
    if (!this.state.authorityContract) {
      return { ok: false, value: ERR_INVALID_VERIFIER };
    }
    this.state.maxDeeds = max;
    return { ok: true, value: true };
  }

  mintDeed(
    location: string,
    sizeSqMeters: bigint,
    description: string,
    gpsCoordinates: string,
    cadastralReference: string,
    legalReference: string,
    zoningType: string
  ): Result<bigint> {
    if (this.state.nextDeedId >= this.state.maxDeeds) {
      return { ok: false, value: ERR_MAX_DEEDS_EXCEEDED };
    }
    if (!location || location.length === 0 || location.length > 256) {
      return { ok: false, value: ERR_INVALID_LOCATION };
    }
    if (sizeSqMeters <= BigInt(0)) {
      return { ok: false, value: ERR_INVALID_SIZE };
    }
    if (description.length > 512) {
      return { ok: false, value: ERR_INVALID_DESCRIPTION };
    }
    if (gpsCoordinates.length === 0 || gpsCoordinates.length > 64) {
      return { ok: false, value: ERR_INVALID_GPS };
    }
    if (cadastralReference.length > 128) {
      return { ok: false, value: ERR_INVALID_CADASTRAL };
    }
    if (legalReference.length > 256) {
      return { ok: false, value: ERR_INVALID_LEGAL_REF };
    }
    const validZoning = ["residential", "commercial", "agricultural", "industrial", "mixed", "public"];
    if (!validZoning.includes(zoningType)) {
      return { ok: false, value: ERR_INVALID_ZONING };
    }
    const locationKey = `${location}-${sizeSqMeters}`;
    if (this.state.locationIndex.has(locationKey)) {
      return { ok: false, value: ERR_DEED_ALREADY_MINTED };
    }
    if (!this.state.authorityContract) {
      return { ok: false, value: ERR_INVALID_VERIFIER };
    }

    this.state.stxTransfers.push({
      amount: this.state.creationFee,
      from: this.caller,
      to: this.state.authorityContract,
    });

    const deedId = this.state.nextDeedId;
    const metadata: DeedMetadata = {
      owner: this.caller,
      location,
      "size-sq-meters": sizeSqMeters,
      description,
      "gps-coordinates": gpsCoordinates,
      "cadastral-reference": cadastralReference,
      "legal-reference": legalReference,
      "zoning-type": zoningType,
      status: "active",
      "created-at": this.blockHeight,
      "updated-at": this.blockHeight,
      locked: false,
    };

    this.state.deedMetadata.set(deedId, metadata);
    this.state.deedHistory.set(deedId, [
      {
        timestamp: this.blockHeight,
        action: "minted",
        actor: this.caller,
        details: "Initial deed creation",
      },
    ]);
    this.state.locationIndex.set(locationKey, deedId);
    const ownerList = this.state.ownerDeeds.get(this.caller) || [];
    this.state.ownerDeeds.set(this.caller, [...ownerList, deedId]);
    this.state.nextDeedId += BigInt(1);

    return { ok: true, value: deedId };
  }

  getDeed(deedId: bigint): DeedMetadata | null {
    return this.state.deedMetadata.get(deedId) || null;
  }

  getDeedHistory(deedId: bigint): HistoryEntry[] | null {
    return this.state.deedHistory.get(deedId) || null;
  }

  getDeedByLocation(location: string, size: bigint): bigint | null {
    return this.state.locationIndex.get(`${location}-${size}`) || null;
  }

  getOwnerDeeds(owner: string): bigint[] | null {
    return this.state.ownerDeeds.get(owner) || null;
  }

  transferDeed(deedId: bigint, recipient: string): Result<boolean> {
    const deed = this.state.deedMetadata.get(deedId);
    if (!deed) {
      return { ok: false, value: ERR_DEED_NOT_FOUND };
    }
    if (deed.owner !== this.caller) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (deed.locked) {
      return { ok: false, value: ERR_METADATA_LOCKED };
    }

    const updatedDeed = {
      ...deed,
      owner: recipient,
      status: "transferred",
      "updated-at": this.blockHeight,
    };
    this.state.deedMetadata.set(deedId, updatedDeed);

    const history = this.state.deedHistory.get(deedId) || [];
    this.state.deedHistory.set(deedId, [
      ...history.slice(-49),
      {
        timestamp: this.blockHeight,
        action: "transferred",
        actor: this.caller,
        details: `to ${recipient}`,
      },
    ]);

    const senderDeeds = this.state.ownerDeeds.get(this.caller) || [];
    this.state.ownerDeeds.set(
      this.caller,
      senderDeeds.filter((id) => id !== deedId)
    );

    const recipientDeeds = this.state.ownerDeeds.get(recipient) || [];
    this.state.ownerDeeds.set(recipient, [...recipientDeeds, deedId]);

    return { ok: true, value: true };
  }

  updateDeedMetadata(
    deedId: bigint,
    newLocation: string | null,
    newSize: bigint | null,
    newDescription: string | null,
    newGps: string | null,
    newCadastral: string | null,
    newLegal: string | null,
    newZoning: string | null,
    newStatus: string | null
  ): Result<boolean> {
    const deed = this.state.deedMetadata.get(deedId);
    if (!deed) {
      return { ok: false, value: ERR_DEED_NOT_FOUND };
    }
    if (deed.owner !== this.caller) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (deed.locked) {
      return { ok: false, value: ERR_METADATA_LOCKED };
    }

    if (newLocation !== null && (newLocation.length === 0 || newLocation.length > 256)) {
      return { ok: false, value: ERR_INVALID_LOCATION };
    }
    if (newSize !== null && newSize <= BigInt(0)) {
      return { ok: false, value: ERR_INVALID_SIZE };
    }
    if (newDescription !== null && newDescription.length > 512) {
      return { ok: false, value: ERR_INVALID_DESCRIPTION };
    }
    if (newGps !== null && (newGps.length === 0 || newGps.length > 64)) {
      return { ok: false, value: ERR_INVALID_GPS };
    }
    if (newCadastral !== null && newCadastral.length > 128) {
      return { ok: false, value: ERR_INVALID_CADASTRAL };
    }
    if (newLegal !== null && newLegal.length > 256) {
      return { ok: false, value: ERR_INVALID_LEGAL_REF };
    }
    const validZoning = ["residential", "commercial", "agricultural", "industrial", "mixed", "public"];
    if (newZoning !== null && !validZoning.includes(newZoning)) {
      return { ok: false, value: ERR_INVALID_ZONING };
    }
    const validStatus = ["active", "inactive", "disputed", "transferred", "sold"];
    if (newStatus !== null && !validStatus.includes(newStatus)) {
      return { ok: false, value: ERR_INVALID_STATUS };
    }

    const updatedDeed: DeedMetadata = {
      ...deed,
      location: newLocation ?? deed.location,
      "size-sq-meters": newSize ?? deed["size-sq-meters"],
      description: newDescription ?? deed.description,
      "gps-coordinates": newGps ?? deed["gps-coordinates"],
      "cadastral-reference": newCadastral ?? deed["cadastral-reference"],
      "legal-reference": newLegal ?? deed["legal-reference"],
      "zoning-type": newZoning ?? deed["zoning-type"],
      status: newStatus ?? deed.status,
      "updated-at": this.blockHeight,
    };

    this.state.deedMetadata.set(deedId, updatedDeed);

    const history = this.state.deedHistory.get(deedId) || [];
    this.state.deedHistory.set(deedId, [
      ...history.slice(-49),
      {
        timestamp: this.blockHeight,
        action: "metadata-updated",
        actor: this.caller,
        details: "Partial update",
      },
    ]);

    return { ok: true, value: true };
  }

  lockMetadata(deedId: bigint): Result<boolean> {
    const deed = this.state.deedMetadata.get(deedId);
    if (!deed) {
      return { ok: false, value: ERR_DEED_NOT_FOUND };
    }
    if (deed.owner !== this.caller) {
      return { ok: false, value: ERR_NOT_AUTHORIZED };
    }
    if (deed.locked) {
      return { ok: false, value: ERR_METADATA_LOCKED };
    }

    this.state.deedMetadata.set(deedId, {
      ...deed,
      locked: true,
      "updated-at": this.blockHeight,
    });

    const history = this.state.deedHistory.get(deedId) || [];
    this.state.deedHistory.set(deedId, [
      ...history.slice(-49),
      {
        timestamp: this.blockHeight,
        action: "metadata-locked",
        actor: this.caller,
        details: "Immutable state",
      },
    ]);

    return { ok: true, value: true };
  }

  getDeedCount(): Result<bigint> {
    return { ok: true, value: this.state.nextDeedId - BigInt(1) };
  }
}

describe("LandDeedNFT", () => {
  let contract: LandDeedNFTMock;

  beforeEach(() => {
    contract = new LandDeedNFTMock();
    contract.reset();
  });

  it("mints a deed successfully", () => {
    contract.setAuthorityContract("ST2AUTH");
    const result = contract.mintDeed(
      "123 Main St, City",
      BigInt(500),
      "Beautiful plot near river",
      "40.7128,-74.0060",
      "CAD-12345",
      "Legal Doc #987",
      "residential"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(BigInt(1));
    const deed = contract.getDeed(BigInt(1));
    expect(deed?.location).toBe("123 Main St, City");
    expect(deed?.["size-sq-meters"]).toBe(BigInt(500));
    expect(deed?.status).toBe("active");
    expect(contract.state.stxTransfers).toEqual([
      { amount: BigInt(500), from: "ST1TEST", to: "ST2AUTH" },
    ]);
  });

  it("rejects minting duplicate location and size", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "123 Main St, City",
      BigInt(500),
      "Plot 1",
      "40.7128,-74.0060",
      "CAD-123",
      "Doc1",
      "residential"
    );
    const result = contract.mintDeed(
      "123 Main St, City",
      BigInt(500),
      "Plot 2",
      "40.7128,-74.0060",
      "CAD-124",
      "Doc2",
      "commercial"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_DEED_ALREADY_MINTED);
  });

  it("rejects minting without authority contract", () => {
    const result = contract.mintDeed(
      "456 Oak Ave",
      BigInt(300),
      "Small lot",
      "34.0522,-118.2437",
      "CAD-456",
      "Doc3",
      "residential"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_VERIFIER);
  });

  it("transfers deed ownership", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "789 Pine Rd",
      BigInt(800),
      "Large estate",
      "51.5074,-0.1278",
      "CAD-789",
      "Doc4",
      "residential"
    );
    contract.caller = "ST2RECIPIENT";
    const result = contract.transferDeed(BigInt(1), "ST2RECIPIENT");
    expect(result.ok).toBe(false);
    contract.caller = "ST1TEST";
    const transferResult = contract.transferDeed(BigInt(1), "ST2RECIPIENT");
    expect(transferResult.ok).toBe(true);
    const deed = contract.getDeed(BigInt(1));
    expect(deed?.owner).toBe("ST2RECIPIENT");
    expect(deed?.status).toBe("transferred");
  });

  it("updates deed metadata partially", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "101 Elm St",
      BigInt(600),
      "Original desc",
      "45.4215,-75.6972",
      "CAD-101",
      "Doc5",
      "residential"
    );
    const result = contract.updateDeedMetadata(
      BigInt(1),
      null,
      null,
      "Updated description",
      null,
      null,
      null,
      null,
      "disputed"
    );
    expect(result.ok).toBe(true);
    const deed = contract.getDeed(BigInt(1));
    expect(deed?.description).toBe("Updated description");
    expect(deed?.status).toBe("disputed");
  });

  it("locks metadata and prevents updates", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "202 Cedar Ln",
      BigInt(400),
      "Lock test",
      "39.7392,-104.9903",
      "CAD-202",
      "Doc6",
      "commercial"
    );
    const lockResult = contract.lockMetadata(BigInt(1));
    expect(lockResult.ok).toBe(true);
    const updateResult = contract.updateDeedMetadata(
      BigInt(1),
      null,
      null,
      "Try update",
      null,
      null,
      null,
      null,
      null
    );
    expect(updateResult.ok).toBe(false);
    expect(updateResult.value).toBe(ERR_METADATA_LOCKED);
  });

  it("validates all input fields", () => {
    contract.setAuthorityContract("ST2AUTH");
    const invalidLocation = contract.mintDeed(
      "",
      BigInt(100),
      "desc",
      "40.7128,-74.0060",
      "CAD",
      "Doc",
      "residential"
    );
    expect(invalidLocation.ok).toBe(false);
    expect(invalidLocation.value).toBe(ERR_INVALID_LOCATION);

    const invalidSize = contract.mintDeed(
      "Valid St",
      BigInt(0),
      "desc",
      "40.7128,-74.0060",
      "CAD",
      "Doc",
      "residential"
    );
    expect(invalidSize.ok).toBe(false);
    expect(invalidSize.value).toBe(ERR_INVALID_SIZE);

    const invalidZoning = contract.mintDeed(
      "Valid St",
      BigInt(100),
      "desc",
      "40.7128,-74.0060",
      "CAD",
      "Doc",
      "invalid-zone"
    );
    expect(invalidZoning.ok).toBe(false);
    expect(invalidZoning.value).toBe(ERR_INVALID_ZONING);
  });

  it("tracks deed history correctly", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "303 Birch Dr",
      BigInt(700),
      "History test",
      "37.7749,-122.4194",
      "CAD-303",
      "Doc7",
      "mixed"
    );
    contract.transferDeed(BigInt(1), "ST2NEW");
    const history = contract.getDeedHistory(BigInt(1));
    expect(history).toHaveLength(2);
    expect(history?.[0].action).toBe("minted");
    expect(history?.[1].action).toBe("transferred");
  });

  it("indexes by location and size", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "404 Maple Ave",
      BigInt(900),
      "Index test",
      "41.8781,-87.6298",
      "CAD-404",
      "Doc8",
      "commercial"
    );
    const deedId = contract.getDeedByLocation("404 Maple Ave", BigInt(900));
    expect(deedId).toBe(BigInt(1));
  });

  it("tracks owner deed lists", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "505 Walnut St",
      BigInt(200),
      "Owner list",
      "33.7490,-84.3880",
      "CAD-505",
      "Doc9",
      "residential"
    );
    contract.mintDeed(
      "606 Chestnut Rd",
      BigInt(300),
      "Second deed",
      "29.7604,-95.3698",
      "CAD-606",
      "Doc10",
      "commercial"
    );
    const deeds = contract.getOwnerDeeds("ST1TEST");
    expect(deeds).toEqual([BigInt(1), BigInt(2)]);
  });

  it("returns correct deed count", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.mintDeed(
      "707 Oak Ln",
      BigInt(400),
      "Count 1",
      "32.7767,-96.7970",
      "CAD-707",
      "Doc11",
      "residential"
    );
    contract.mintDeed(
      "808 Pine St",
      BigInt(500),
      "Count 2",
      "30.2672,-97.7431",
      "CAD-808",
      "Doc12",
      "commercial"
    );
    const count = contract.getDeedCount();
    expect(count.ok).toBe(true);
    expect(count.value).toBe(BigInt(2));
  });

  it("handles maximum deeds limit", () => {
    contract.setAuthorityContract("ST2AUTH");
    contract.setMaxDeeds(BigInt(1));
    contract.mintDeed(
      "909 Elm Dr",
      BigInt(600),
      "Max test",
      "39.9526,-75.1652",
      "CAD-909",
      "Doc13",
      "residential"
    );
    const result = contract.mintDeed(
      "1010 Cedar Rd",
      BigInt(700),
      "Should fail",
      "42.3601,-71.0589",
      "CAD-1010",
      "Doc14",
      "commercial"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_DEEDS_EXCEEDED);
  });

  it("correctly parses Clarity types", () => {
    const location = stringAsciiCV("123 Test St");
    const size = uintCV(1000);
    const desc = stringAsciiCV("Test description");
    expect(location.value).toBe("123 Test St");
    expect(size.value).toBe(BigInt(1000));
    expect(desc.value).toBe("Test description");
  });
});