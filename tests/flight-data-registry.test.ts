import { describe, it, expect, beforeEach } from "vitest";
import { stringAsciiCV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_FLIGHT_NUMBER = 101;
const ERR_INVALID_DELAY_MINUTES = 102;
const ERR_INVALID_REASON = 103;
const ERR_INVALID_AIRLINE = 104;
const ERR_INVALID_AIRPORT = 105;
const ERR_INVALID_EXPECTED_DEPARTURE = 106;
const ERR_INVALID_ACTUAL_DEPARTURE = 107;
const ERR_INVALID_DELAY_CODE = 108;
const ERR_INVALID_STATUS = 111;
const ERR_INVALID_LOCATION = 117;
const ERR_INVALID_PASSENGER_COUNT = 118;
const ERR_INVALID_WEATHER_CONDITION = 119;
const ERR_INVALID_VERIFICATION_LEVEL = 120;
const ERR_RECORD_ALREADY_EXISTS = 112;
const ERR_RECORD_NOT_FOUND = 113;
const ERR_UPDATE_NOT_ALLOWED = 114;
const ERR_MAX_RECORDS_EXCEEDED = 116;
const ERR_INVALID_UPDATE_PARAM = 115;
const ERR_AUTHORITY_NOT_VERIFIED = 110;

interface FlightRecord {
  delayMinutes: number;
  timestamp: number;
  reason: string;
  submitter: string;
  airline: string;
  airport: string;
  expectedDeparture: number;
  actualDeparture: number;
  delayCode: number;
  status: string;
  location: string;
  passengerCount: number;
  weatherCondition: string;
  verificationLevel: number;
}

interface RecordUpdate {
  updateDelayMinutes: number;
  updateReason: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class FlightDataRegistryMock {
  state: {
    nextRecordId: number;
    maxRecords: number;
    submissionFee: number;
    authorityContract: string | null;
    flightRecords: Map<string, FlightRecord>;
    recordUpdates: Map<string, RecordUpdate>;
  } = {
    nextRecordId: 0,
    maxRecords: 1000000,
    submissionFee: 100,
    authorityContract: null,
    flightRecords: new Map(),
    recordUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextRecordId: 0,
      maxRecords: 1000000,
      submissionFee: 100,
      authorityContract: null,
      flightRecords: new Map(),
      recordUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isAuthorized(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  addFlightRecord(
    flightNumber: string,
    delayMinutes: number,
    reason: string,
    airline: string,
    airport: string,
    expectedDeparture: number,
    actualDeparture: number,
    delayCode: number,
    status: string,
    location: string,
    passengerCount: number,
    weatherCondition: string,
    verificationLevel: number
  ): Result<boolean> {
    if (this.state.nextRecordId >= this.state.maxRecords) return { ok: false, value: ERR_MAX_RECORDS_EXCEEDED };
    if (!flightNumber || flightNumber.length > 10) return { ok: false, value: ERR_INVALID_FLIGHT_NUMBER };
    if (delayMinutes < 0) return { ok: false, value: ERR_INVALID_DELAY_MINUTES };
    if (reason.length > 100) return { ok: false, value: ERR_INVALID_REASON };
    if (airline.length > 50) return { ok: false, value: ERR_INVALID_AIRLINE };
    if (airport.length > 10) return { ok: false, value: ERR_INVALID_AIRPORT };
    if (expectedDeparture <= 0) return { ok: false, value: ERR_INVALID_EXPECTED_DEPARTURE };
    if (actualDeparture <= 0) return { ok: false, value: ERR_INVALID_ACTUAL_DEPARTURE };
    if (delayCode > 100) return { ok: false, value: ERR_INVALID_DELAY_CODE };
    if (!["pending", "confirmed", "disputed"].includes(status)) return { ok: false, value: ERR_INVALID_STATUS };
    if (location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (passengerCount <= 0) return { ok: false, value: ERR_INVALID_PASSENGER_COUNT };
    if (weatherCondition.length > 50) return { ok: false, value: ERR_INVALID_WEATHER_CONDITION };
    if (verificationLevel > 5) return { ok: false, value: ERR_INVALID_VERIFICATION_LEVEL };
    if (!this.isAuthorized(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.state.flightRecords.has(flightNumber)) return { ok: false, value: ERR_RECORD_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.authorityContract });

    const record: FlightRecord = {
      delayMinutes,
      timestamp: this.blockHeight,
      reason,
      submitter: this.caller,
      airline,
      airport,
      expectedDeparture,
      actualDeparture,
      delayCode,
      status,
      location,
      passengerCount,
      weatherCondition,
      verificationLevel,
    };
    this.state.flightRecords.set(flightNumber, record);
    this.state.nextRecordId++;
    return { ok: true, value: true };
  }

  getFlightRecord(flightNumber: string): FlightRecord | null {
    return this.state.flightRecords.get(flightNumber) || null;
  }

  updateFlightRecord(flightNumber: string, updateDelayMinutes: number, updateReason: string): Result<boolean> {
    const record = this.state.flightRecords.get(flightNumber);
    if (!record) return { ok: false, value: ERR_RECORD_NOT_FOUND };
    if (record.submitter !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (updateDelayMinutes < 0) return { ok: false, value: ERR_INVALID_DELAY_MINUTES };
    if (updateReason.length > 100) return { ok: false, value: ERR_INVALID_REASON };
    if (record.status !== "pending") return { ok: false, value: ERR_UPDATE_NOT_ALLOWED };

    const updated: FlightRecord = {
      ...record,
      delayMinutes: updateDelayMinutes,
      reason: updateReason,
      timestamp: this.blockHeight,
    };
    this.state.flightRecords.set(flightNumber, updated);
    this.state.recordUpdates.set(flightNumber, {
      updateDelayMinutes,
      updateReason,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  finalizeFlightRecord(flightNumber: string): Result<boolean> {
    const record = this.state.flightRecords.get(flightNumber);
    if (!record) return { ok: false, value: ERR_RECORD_NOT_FOUND };
    if (record.submitter !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (record.status !== "pending") return { ok: false, value: ERR_UPDATE_NOT_ALLOWED };

    const updated: FlightRecord = {
      ...record,
      status: "confirmed",
    };
    this.state.flightRecords.set(flightNumber, updated);
    return { ok: true, value: true };
  }

  getRecordCount(): Result<number> {
    return { ok: true, value: this.state.nextRecordId };
  }

  checkRecordExistence(flightNumber: string): Result<boolean> {
    return { ok: true, value: this.state.flightRecords.has(flightNumber) };
  }
}

describe("FlightDataRegistry", () => {
  let contract: FlightDataRegistryMock;

  beforeEach(() => {
    contract = new FlightDataRegistryMock();
    contract.reset();
  });

  it("adds a flight record successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.addFlightRecord(
      "FL123",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);

    const record = contract.getFlightRecord("FL123");
    expect(record?.delayMinutes).toBe(120);
    expect(record?.reason).toBe("Weather");
    expect(record?.airline).toBe("Delta");
    expect(record?.airport).toBe("JFK");
    expect(record?.expectedDeparture).toBe(1630000000);
    expect(record?.actualDeparture).toBe(1630007200);
    expect(record?.delayCode).toBe(1);
    expect(record?.status).toBe("pending");
    expect(record?.location).toBe("New York");
    expect(record?.passengerCount).toBe(150);
    expect(record?.weatherCondition).toBe("Rain");
    expect(record?.verificationLevel).toBe(3);
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate flight numbers", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL123",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    const result = contract.addFlightRecord(
      "FL123",
      180,
      "Technical",
      "United",
      "LAX",
      1631000000,
      1631008000,
      2,
      "pending",
      "Los Angeles",
      200,
      "Fog",
      4
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_RECORD_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const result = contract.addFlightRecord(
      "FL456",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects record addition without authority contract", () => {
    const result = contract.addFlightRecord(
      "FL789",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid delay minutes", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.addFlightRecord(
      "FL101",
      -10,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DELAY_MINUTES);
  });

  it("rejects invalid status", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.addFlightRecord(
      "FL202",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "invalid",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_STATUS);
  });

  it("updates a flight record successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL303",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    const result = contract.updateFlightRecord("FL303", 150, "Technical Issue");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const record = contract.getFlightRecord("FL303");
    expect(record?.delayMinutes).toBe(150);
    expect(record?.reason).toBe("Technical Issue");
    const update = contract.state.recordUpdates.get("FL303");
    expect(update?.updateDelayMinutes).toBe(150);
    expect(update?.updateReason).toBe("Technical Issue");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent record", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateFlightRecord("FL404", 150, "Technical Issue");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_RECORD_NOT_FOUND);
  });

  it("rejects update by non-submitter", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL505",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateFlightRecord("FL505", 150, "Technical Issue");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("finalizes a flight record successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL606",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    const result = contract.finalizeFlightRecord("FL606");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const record = contract.getFlightRecord("FL606");
    expect(record?.status).toBe("confirmed");
  });

  it("rejects finalize for confirmed record", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL707",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    contract.finalizeFlightRecord("FL707");
    const result = contract.finalizeFlightRecord("FL707");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_UPDATE_NOT_ALLOWED);
  });

  it("sets submission fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setSubmissionFee(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(200);
    contract.addFlightRecord(
      "FL808",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(contract.stxTransfers).toEqual([{ amount: 200, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without authority contract", () => {
    const result = contract.setSubmissionFee(200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct record count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL909",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    contract.addFlightRecord(
      "FL010",
      180,
      "Technical",
      "United",
      "LAX",
      1631000000,
      1631008000,
      2,
      "pending",
      "Los Angeles",
      200,
      "Fog",
      4
    );
    const result = contract.getRecordCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks record existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.addFlightRecord(
      "FL111",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    const result = contract.checkRecordExistence("FL111");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkRecordExistence("FL999");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses flight parameters with Clarity types", () => {
    const flightNumber = stringAsciiCV("FL222");
    const delayMinutes = uintCV(120);
    expect(flightNumber.value).toBe("FL222");
    expect(delayMinutes.value).toEqual(BigInt(120));
  });

  it("rejects record addition with empty flight number", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.addFlightRecord(
      "",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_FLIGHT_NUMBER);
  });

  it("rejects record addition with max records exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxRecords = 1;
    contract.addFlightRecord(
      "FL333",
      120,
      "Weather",
      "Delta",
      "JFK",
      1630000000,
      1630007200,
      1,
      "pending",
      "New York",
      150,
      "Rain",
      3
    );
    const result = contract.addFlightRecord(
      "FL444",
      180,
      "Technical",
      "United",
      "LAX",
      1631000000,
      1631008000,
      2,
      "pending",
      "Los Angeles",
      200,
      "Fog",
      4
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_RECORDS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});