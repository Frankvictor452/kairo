// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {FHE, ebool, euint8, euint16, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {KairoBase} from "./KairoBase.sol";

/// Tutorial revision 1. Public itinerary, private choices and outcomes.
/// A room is the next permitted interaction, never evidence of success.
contract ConfidentialRelicEngine is KairoBase {
    enum Room { Unregistered, Village, Crossing, Guardian, West, East, Vault, Exit }
    uint8 public constant MAX_RUNS = 3;

    struct Layout {
        euint8 relic;
        euint8 trap;
        euint8 weakness;
    }

    struct Player {
        uint64 nonce;
        uint8 runs;
        Room room;
        ebool eligible;
        ebool cargo;
        euint8 health;
        euint16 experience;
        euint16 recovered;
        euint16 nextLevel;
        euint8 signal;
    }

    mapping(address => Layout) private layouts;
    mapping(address => Player) private players;
    mapping(bytes32 => bool) private consumed;

    error WrongStep();
    error InvalidInput();
    error RunLimit();

    error UnsupportedChain();

    constructor() {
        if (block.chainid != 31337 && block.chainid != 11155111) revert UnsupportedChain();
    }

    function status() external view returns (uint64 nonce, uint8 runs, Room room) {
        Player storage p = players[msg.sender];
        return (p.nonce, p.runs, p.room);
    }

    /// Only these output ciphertexts receive user ACLs.
    function report() external view returns (
        euint8 health, euint16 experience, euint16 recovered, euint16 nextLevel,
        euint8 signal, ebool carrying
    ) {
        Player storage p = players[msg.sender];
        return (p.health, p.experience, p.recovered, p.nextLevel, p.signal, p.cargo);
    }

    function register() external {
        Player storage p = players[msg.sender];
        if (p.room != Room.Unregistered) revert WrongStep();
        p.room = Room.Village;
        // Distinct ciphertext lineage even for identical initial values.
        euint8 salt = FHE.randEuint8();
        euint8 zero = FHE.sub(salt, salt);
        p.health = _personal(FHE.add(zero, 3));
        p.experience = _personal(FHE.asEuint16(zero));
        p.recovered = _personal(FHE.add(p.experience, 0));
        p.nextLevel = _personal(FHE.add(p.recovered, 1));
        p.cargo = _personal(FHE.eq(zero, 1));
    }

    function startRun(uint64 nonce) external {
        Player storage p = _step(nonce, Room.Village, Room.Crossing);
        if (p.runs == MAX_RUNS) revert RunLimit();
        if (++p.runs == 1) {
            Layout storage layout = layouts[msg.sender];
            layout.relic = FHE.randEuint8(8);
            layout.trap = FHE.randEuint8(4);
            layout.weakness = FHE.randEuint8(4);
            FHE.allowThis(layout.relic);
            FHE.allowThis(layout.trap);
            FHE.allowThis(layout.weakness);
        }
        p.eligible = FHE.and(FHE.eq(p.nextLevel, 1), FHE.eq(p.recovered, 0));
        FHE.allowThis(p.eligible);
        p.health = _personal(FHE.select(p.eligible, FHE.asEuint8(3), p.health));
        p.signal = euint8.wrap(bytes32(0));
    }

    /// Only the four marked paths are legal. Invalid encrypted choices
    /// consume the step but disqualify the entire attempt.
    function crossTrap(uint64 nonce, externalEuint8 path, bytes calldata proof) external {
        Player storage p = _step(nonce, Room.Crossing, Room.Guardian);
        euint8 choice = _input(path, proof);
        _encounter(p, choice, FHE.eq(choice, layouts[msg.sender].trap));
    }

    /// Matching the weakness wins. Otherwise Kairo evades at a cost of 1 HP.
    function faceGuardian(uint64 nonce, externalEuint8 rune, bytes calldata proof) external {
        Player storage p = _step(nonce, Room.Guardian, Room.West);
        euint8 choice = _input(rune, proof);
        _encounter(p, choice, FHE.ne(choice, layouts[msg.sender].weakness));
    }

    /// Walking to each adjacent overlook consumes its only scan.
    /// 0 cold, 1 warm, 2 hot, 3 detected. No raw distance is authorized.
    function moveAndScan(uint64 nonce, Room destination) external {
        bool leavingWest = destination == Room.East;
        if (!leavingWest && destination != Room.Vault) revert WrongStep();
        Player storage p = _step(nonce, leavingWest ? Room.West : Room.East, destination);
        euint8 slot = layouts[msg.sender].relic;
        uint8 anchor = leavingWest ? 2 : 5;
        euint8 distance = FHE.sub(FHE.max(slot, anchor), FHE.min(slot, anchor));
        euint8 band = FHE.sub(FHE.asEuint8(3), FHE.min(distance, 3));
        p.signal = _personal(FHE.select(p.eligible, band, FHE.asEuint8(0)));
    }

    /// All eight shrines connect to the vault. One encrypted search per run.
    function collect(uint64 nonce, externalEuint8 shrine, bytes calldata proof) external {
        Player storage p = _step(nonce, Room.Vault, Room.Exit);
        euint8 choice = _input(shrine, proof);
        // Equality with a bounded slot implies a valid adjacent shrine.
        p.cargo = _personal(FHE.and(p.eligible, FHE.eq(choice, layouts[msg.sender].relic)));
    }

    function extract(uint64 nonce) external {
        Player storage p = _step(nonce, Room.Exit, Room.Village);
        ebool win = FHE.and(p.cargo, FHE.eq(p.recovered, 0));
        p.recovered = _personal(FHE.select(win, FHE.asEuint16(1), p.recovered));
        p.experience = _personal(FHE.select(win, FHE.add(FHE.asEuint16(p.health), 97), p.experience));
        p.nextLevel = _personal(FHE.select(win, FHE.asEuint16(2), p.nextLevel));
        p.cargo = _personal(FHE.and(p.cargo, FHE.not(win)));
    }

    function _step(uint64 nonce, Room from, Room to) private returns (Player storage p) {
        p = players[msg.sender];
        if (p.room != from || p.nonce != nonce) revert WrongStep();
        ++p.nonce;
        p.room = to;
    }

    function _input(externalEuint8 value, bytes calldata proof) private returns (euint8) {
        bytes32 handle = externalEuint8.unwrap(value);
        if (proof.length == 0 || consumed[handle]) revert InvalidInput();
        consumed[handle] = true;
        return FHE.fromExternal(value, proof);
    }

    function _encounter(Player storage p, euint8 choice, ebool hit) private {
        p.eligible = FHE.and(p.eligible, FHE.lt(choice, 4));
        FHE.allowThis(p.eligible);
        // Three starting HP and exactly two possible hits prevent underflow.
        ebool damage = FHE.and(p.eligible, hit);
        p.health = _personal(FHE.sub(p.health, FHE.asEuint8(damage)));
    }

    function _personal(euint8 value) private returns (euint8) {
        FHE.allowThis(value);
        FHE.allow(value, msg.sender);
        return value;
    }

    function _personal(euint16 value) private returns (euint16) {
        FHE.allowThis(value);
        FHE.allow(value, msg.sender);
        return value;
    }

    function _personal(ebool value) private returns (ebool) {
        FHE.allowThis(value);
        FHE.allow(value, msg.sender);
        return value;
    }
}
