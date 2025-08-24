import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface Resource {
  submitter: string;
  groupId: number;
  hash: Buffer;
  metadata: string;
  description: string;
  submittedAt: number;
  verified: boolean;
  verificationScore: number;
  votingEnds: number;
}

interface Vote {
  weight: number;
  approve: boolean;
  votedAt: number;
}

interface VoteTotals {
  totalWeight: number;
  approvalWeight: number;
  voterCount: number;
  voters: string[];
}

interface GroupDetails {
  members: string[];
  active: boolean;
}

interface ContractState {
  paused: boolean;
  admin: string;
  resourceCounter: number;
  resources: Map<number, Resource>;
  votes: Map<string, Vote>;
  voteTotals: Map<number, VoteTotals>;
}

// Mock contract implementation
class VerificationOracleMock {
  private state: ContractState = {
    paused: false,
    admin: "deployer",
    resourceCounter: 0,
    resources: new Map(),
    votes: new Map(),
    voteTotals: new Map(),
  };

  private MAX_METADATA_LEN = 500;
  private VOTE_THRESHOLD = 60;
  private VOTING_PERIOD = 1440;
  private MAX_VOTERS = 50;
  private ERR_UNAUTHORIZED = 100;
  private ERR_PAUSED = 101;
  private ERR_INVALID_GROUP = 102;
  private ERR_INVALID_RESOURCE = 103;
  private ERR_ALREADY_VOTED = 104;
  private ERR_VOTING_CLOSED = 105;
  private ERR_INVALID_HASH = 106;
  private ERR_METADATA_TOO_LONG = 107;
  private ERR_NOT_ACTIVE = 108;

  // Mock group registry
  private mockGroupRegistry: Map<number, GroupDetails> = new Map([
    [1, { members: ["wallet_1", "wallet_2", "wallet_3"], active: true }],
    [2, { members: ["wallet_4"], active: false }],
  ]);

  // Mock reputation tracker
  private mockReputationTracker: Map<string, number> = new Map([
    ["wallet_1", 100],
    ["wallet_2", 50],
    ["wallet_3", 75],
  ]);

  isPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.paused };
  }

  getResourceCounter(): ClarityResponse<number> {
    return { ok: true, value: this.state.resourceCounter };
  }

  getResourceDetails(resourceId: number): ClarityResponse<Resource | null> {
    return { ok: true, value: this.state.resources.get(resourceId) ?? null };
  }

  getVoteStatus(resourceId: number): ClarityResponse<VoteTotals | null> {
    return { ok: true, value: this.state.voteTotals.get(resourceId) ?? null };
  }

  getVoterDetails(resourceId: number, voter: string): ClarityResponse<Vote | null> {
    return { ok: true, value: this.state.votes.get(`${resourceId}-${voter}`) ?? null };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = false;
    return { ok: true, value: true };
  }

  setAdmin(caller: string, newAdmin: string): ClarityResponse<boolean> {
    if (caller !== this.state.admin) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  submitResource(
    caller: string,
    groupId: number,
    hash: Buffer,
    metadata: string,
    description: string,
  ): ClarityResponse<number> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const group = this.mockGroupRegistry.get(groupId);
    if (!group) {
      return { ok: false, value: this.ERR_INVALID_GROUP };
    }
    if (!group.active) {
      return { ok: false, value: this.ERR_NOT_ACTIVE };
    }
    if (!group.members.includes(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (hash.length !== 32) {
      return { ok: false, value: this.ERR_INVALID_HASH };
    }
    if (metadata.length > this.MAX_METADATA_LEN) {
      return { ok: false, value: this.ERR_METADATA_TOO_LONG };
    }
    const resourceId = this.state.resourceCounter + 1;
    this.state.resources.set(resourceId, {
      submitter: caller,
      groupId,
      hash,
      metadata,
      description,
      submittedAt: 1000,
      verified: false,
      verificationScore: 0,
      votingEnds: 1000 + this.VOTING_PERIOD,
    });
    this.state.voteTotals.set(resourceId, {
      totalWeight: 0,
      approvalWeight: 0,
      voterCount: 0,
      voters: [],
    });
    this.state.resourceCounter = resourceId;
    return { ok: true, value: resourceId };
  }

  voteOnResource(caller: string, resourceId: number, approve: boolean): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const resource = this.state.resources.get(resourceId);
    if (!resource) {
      return { ok: false, value: this.ERR_INVALID_RESOURCE };
    }
    const group = this.mockGroupRegistry.get(resource.groupId);
    if (!group || !group.active) {
      return { ok: false, value: this.ERR_INVALID_GROUP };
    }
    if (!group.members.includes(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (1000 >= resource.votingEnds) {
      return { ok: false, value: this.ERR_VOTING_CLOSED };
    }
    if (this.state.votes.has(`${resourceId}-${caller}`)) {
      return { ok: false, value: this.ERR_ALREADY_VOTED };
    }
    const reputation = this.mockReputationTracker.get(caller) ?? 0;
    if (reputation === 0) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.votes.set(`${resourceId}-${caller}`, {
      weight: reputation,
      approve,
      votedAt: 1000,
    });
    const voteTotals = this.state.voteTotals.get(resourceId)!;
    this.state.voteTotals.set(resourceId, {
      totalWeight: voteTotals.totalWeight + reputation,
      approvalWeight: approve ? voteTotals.approvalWeight + reputation : voteTotals.approvalWeight,
      voterCount: voteTotals.voterCount + 1,
      voters: [...voteTotals.voters, caller].slice(0, this.MAX_VOTERS),
    });
    return { ok: true, value: true };
  }

  finalizeVerification(caller: string, resourceId: number): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const resource = this.state.resources.get(resourceId);
    if (!resource || resource.verified) {
      return { ok: false, value: this.ERR_INVALID_RESOURCE };
    }
    if (1000 < resource.votingEnds) {
      return { ok: false, value: this.ERR_VOTING_CLOSED };
    }
    const voteTotals = this.state.voteTotals.get(resourceId)!;
    const score = (voteTotals.approvalWeight * 100) / voteTotals.totalWeight;
    const verified = score >= this.VOTE_THRESHOLD;
    this.state.resources.set(resourceId, {
      ...resource,
      verified,
      verificationScore: score,
    });
    return { ok: true, value: verified };
  }
}

// Test setup
const accounts = {
  deployer: "deployer",
  member1: "wallet_1",
  member2: "wallet_2",
  member3: "wallet_3",
  nonMember: "wallet_4",
};

describe("VerificationOracle Contract", () => {
  let contract: VerificationOracleMock;

  beforeEach(() => {
    contract = new VerificationOracleMock();
    vi.useFakeTimers();
    vi.setSystemTime(1000);
  });

  it("should initialize with correct state", () => {
    expect(contract.isPaused()).toEqual({ ok: true, value: false });
    expect(contract.getResourceCounter()).toEqual({ ok: true, value: 0 });
  });

  it("should allow member to submit resource", () => {
    const hash = Buffer.alloc(32, 0);
    const result = contract.submitResource(
      accounts.member1,
      1,
      hash,
      "https://example.com/resource",
      "Sample resource",
    );
    expect(result).toEqual({ ok: true, value: 1 });
    expect(contract.getResourceDetails(1)).toEqual({
      ok: true,
      value: expect.objectContaining({
        submitter: accounts.member1,
        groupId: 1,
        hash,
        metadata: "https://example.com/resource",
        verified: false,
      }),
    });
    expect(contract.getVoteStatus(1)).toEqual({
      ok: true,
      value: expect.objectContaining({
        totalWeight: 0,
        approvalWeight: 0,
        voterCount: 0,
        voters: [],
      }),
    });
  });

  it("should prevent non-member from submitting resource", () => {
    const hash = Buffer.alloc(32, 0);
    const result = contract.submitResource(
      accounts.nonMember,
      1,
      hash,
      "https://example.com/resource",
      "Sample resource",
    );
    expect(result).toEqual({ ok: false, value: 100 });
  });

  it("should prevent submission with invalid hash", () => {
    const hash = Buffer.alloc(31, 0);
    const result = contract.submitResource(
      accounts.member1,
      1,
      hash,
      "https://example.com/resource",
      "Sample resource",
    );
    expect(result).toEqual({ ok: false, value: 106 });
  });

  it("should prevent submission with overly long metadata", () => {
    const hash = Buffer.alloc(32, 0);
    const result = contract.submitResource(
      accounts.member1,
      1,
      hash,
      "a".repeat(501),
      "Sample resource",
    );
    expect(result).toEqual({ ok: false, value: 107 });
  });

  it("should allow members to vote on resource", () => {
    const hash = Buffer.alloc(32, 0);
    contract.submitResource(accounts.member1, 1, hash, "https://example.com/resource", "Sample resource");

    const voteResult = contract.voteOnResource(accounts.member2, 1, true);
    expect(voteResult).toEqual({ ok: true, value: true });
    expect(contract.getVoterDetails(1, accounts.member2)).toEqual({
      ok: true,
      value: expect.objectContaining({ weight: 50, approve: true }),
    });
    expect(contract.getVoteStatus(1)).toEqual({
      ok: true,
      value: expect.objectContaining({
        totalWeight: 50,
        approvalWeight: 50,
        voterCount: 1,
        voters: [accounts.member2],
      }),
    });
  });

  it("should prevent non-member from voting", () => {
    const hash = Buffer.alloc(32, 0);
    contract.submitResource(accounts.member1, 1, hash, "https://example.com/resource", "Sample resource");

    const voteResult = contract.voteOnResource(accounts.nonMember, 1, true);
    expect(voteResult).toEqual({ ok: false, value: 100 });
  });

  it("should prevent double voting", () => {
    const hash = Buffer.alloc(32, 0);
    contract.submitResource(accounts.member1, 1, hash, "https://example.com/resource", "Sample resource");
    contract.voteOnResource(accounts.member2, 1, true);

    const voteResult = contract.voteOnResource(accounts.member2, 1, true);
    expect(voteResult).toEqual({ ok: false, value: 104 });
  });

  it("should prevent finalization before voting period ends", () => {
    const hash = Buffer.alloc(32, 0);
    contract.submitResource(accounts.member1, 1, hash, "https://example.com/resource", "Sample resource");

    const result = contract.finalizeVerification(accounts.member1, 1);
    expect(result).toEqual({ ok: false, value: 105 });
  });

  it("should pause and unpause contract", () => {
    const pauseResult = contract.pauseContract(accounts.deployer);
    expect(pauseResult).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: true });

    const submitResult = contract.submitResource(
      accounts.member1,
      1,
      Buffer.alloc(32, 0),
      "https://example.com/resource",
      "Sample resource",
    );
    expect(submitResult).toEqual({ ok: false, value: 101 });

    const unpauseResult = contract.unpauseContract(accounts.deployer);
    expect(unpauseResult).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: false });
  });
});