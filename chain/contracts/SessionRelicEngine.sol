// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {FHE, ebool, euint8, euint16, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {KairoBase} from "./KairoBase.sol";

import {Impl, IFHEVMExecutor, FheType} from "@fhevm/solidity/lib/Impl.sol";

/// Isolated session revision. Public itinerary, private choices and outcomes.
/// A room is the next permitted interaction, never evidence of success.
contract SessionRelicEngine is KairoBase {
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

    struct Session {
        address key;
        uint64 expires;
        uint64 epoch;
    }

    mapping(address => Session) public sessions;
    address public sponsor;
    error InvalidSession();

    bytes32 private constant DOMAIN = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    bytes32 private constant STEP = keccak256(
        "Step(address player,uint8 level,uint8 run,uint64 epoch,uint64 nonce,uint8 room,bytes32 handle,bytes32 proofHash)"
    );

    constructor(address relay) {
        if (relay == address(0)) revert InvalidSession();
        sponsor = relay;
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

    function enter(uint64 nonce, address key) external {
        if (players[msg.sender].room == Room.Unregistered) _register(msg.sender);
        _startRun(msg.sender, nonce);
        _rotate(key);
    }

    function resume(uint64 nonce, address key) external {
        Player storage p = players[msg.sender];
        if (p.nonce != nonce || p.room < Room.Crossing || p.room >= Room.Exit) revert WrongStep();
        _rotate(key);
    }

    function _rotate(address key) private {
        if (key == address(0) || key == sponsor || key == msg.sender) revert InvalidSession();
        Session storage s = sessions[msg.sender];
        s.key = key;
        s.expires = uint64(block.timestamp + 30 minutes);
        ++s.epoch;
    }

    function revoke() public {
        delete sessions[msg.sender].key;
        delete sessions[msg.sender].expires;
    }

    function _digest(address owner, uint64 nonce, bytes32 handle, bytes calldata proof)
        private view returns (bytes32)
    {
        Player storage p = players[owner];
        bytes32 domain = keccak256(abi.encode(
            DOMAIN, keccak256("KAIRO"), keccak256("2"), block.chainid, address(this)
        ));
        bytes32 step = keccak256(abi.encode(
            STEP, owner, uint8(1), p.runs, sessions[owner].epoch, nonce, p.room, handle, keccak256(proof)
        ));
        return keccak256(abi.encodePacked(hex"1901", domain, step));
    }

    function play(address owner, uint64 nonce, externalEuint8 value, bytes calldata proof,
                  uint8 v, bytes32 r, bytes32 s) external {
        Session storage grant = sessions[owner];
        if (msg.sender != sponsor || grant.key == address(0) || block.timestamp >= grant.expires ||
            tx.gasprice > 0.1 gwei) revert InvalidSession();
        bytes32 digest = _digest(owner, nonce, externalEuint8.unwrap(value), proof);
        if (ecrecover(digest, v, r, s) != grant.key) revert InvalidSession();
        _play(owner, nonce, value, proof);
    }

    /// Self-paid recovery for an unavailable sponsor. Cancels the grant first.
    function manual(uint64 nonce, externalEuint8 value, bytes calldata proof) external {
        revoke();
        _play(msg.sender, nonce, value, proof);
    }

    function _play(address owner, uint64 nonce, externalEuint8 value, bytes calldata proof) private {
        Room room = players[owner].room;
        if (room == Room.Crossing) _crossTrap(owner, nonce, value, proof);
        else if (room == Room.Guardian) _faceGuardian(owner, nonce, value, proof);
        else if (room == Room.Vault) {
            _collect(owner, nonce, value, proof);
            delete sessions[owner].key;
            delete sessions[owner].expires;
        } else if (room == Room.West || room == Room.East) {
            if (externalEuint8.unwrap(value) != 0 || proof.length != 0) revert InvalidInput();
            _moveAndScan(owner, nonce, room == Room.West ? Room.East : Room.Vault);
        } else revert WrongStep();
    }

    function _register(address owner) private {
        Player storage p = players[owner];
        if (p.room != Room.Unregistered) revert WrongStep();
        p.room = Room.Village;
        // Distinct ciphertext lineage even for identical initial values.
        euint8 salt = FHE.randEuint8();
        euint8 zero = FHE.sub(salt, salt);
        p.health = _personal(owner, FHE.add(zero, 3));
        p.experience = _personal(owner, FHE.asEuint16(zero));
        p.recovered = _personal(owner, FHE.add(p.experience, 0));
        p.nextLevel = _personal(owner, FHE.add(p.recovered, 1));
        p.cargo = _personal(owner, FHE.eq(zero, 1));
    }

    function _startRun(address owner, uint64 nonce) private {
        Player storage p = _step(owner, nonce, Room.Village, Room.Crossing);
        if (p.runs == MAX_RUNS) revert RunLimit();
        if (++p.runs == 1) {
            Layout storage layout = layouts[owner];
            layout.relic = FHE.randEuint8(8);
            layout.trap = FHE.randEuint8(4);
            layout.weakness = FHE.randEuint8(4);
            FHE.allowThis(layout.relic);
            FHE.allowThis(layout.trap);
            FHE.allowThis(layout.weakness);
        }
        p.eligible = FHE.and(FHE.eq(p.nextLevel, 1), FHE.eq(p.recovered, 0));
        FHE.allowThis(p.eligible);
        p.health = _personal(owner, FHE.select(p.eligible, FHE.asEuint8(3), p.health));
        p.signal = euint8.wrap(bytes32(0));
    }

    /// Only the four marked paths are legal. Invalid encrypted choices
    /// consume the step but disqualify the entire attempt.
    function _crossTrap(address owner, uint64 nonce, externalEuint8 path, bytes calldata proof) private {
        Player storage p = _step(owner, nonce, Room.Crossing, Room.Guardian);
        euint8 choice = _input(owner, path, proof);
        _encounter(owner, p, choice, FHE.eq(choice, layouts[owner].trap));
    }

    /// Matching the weakness wins. Otherwise Kairo evades at a cost of 1 HP.
    function _faceGuardian(address owner, uint64 nonce, externalEuint8 rune, bytes calldata proof) private {
        Player storage p = _step(owner, nonce, Room.Guardian, Room.West);
        euint8 choice = _input(owner, rune, proof);
        _encounter(owner, p, choice, FHE.ne(choice, layouts[owner].weakness));
    }

    /// Walking to each adjacent overlook consumes its only scan.
    /// 0 cold, 1 warm, 2 hot, 3 detected. No raw distance is authorized.
    function _moveAndScan(address owner, uint64 nonce, Room destination) private {
        bool leavingWest = destination == Room.East;
        if (!leavingWest && destination != Room.Vault) revert WrongStep();
        Player storage p = _step(owner, nonce, leavingWest ? Room.West : Room.East, destination);
        euint8 slot = layouts[owner].relic;
        uint8 anchor = leavingWest ? 2 : 5;
        euint8 distance = FHE.sub(FHE.max(slot, anchor), FHE.min(slot, anchor));
        euint8 band = FHE.sub(FHE.asEuint8(3), FHE.min(distance, 3));
        p.signal = _personal(owner, FHE.select(p.eligible, band, FHE.asEuint8(0)));
    }

    /// All eight shrines connect to the vault. One encrypted search per run.
    function _collect(address owner, uint64 nonce, externalEuint8 shrine, bytes calldata proof) private {
        Player storage p = _step(owner, nonce, Room.Vault, Room.Exit);
        euint8 choice = _input(owner, shrine, proof);
        // Equality with a bounded slot implies a valid adjacent shrine.
        p.cargo = _personal(owner, FHE.and(p.eligible, FHE.eq(choice, layouts[owner].relic)));
    }

    function extract(uint64 nonce) external {
        revoke();
        Player storage p = _step(msg.sender, nonce, Room.Exit, Room.Village);
        ebool win = FHE.and(p.cargo, FHE.eq(p.recovered, 0));
        p.recovered = _personal(msg.sender, FHE.select(win, FHE.asEuint16(1), p.recovered));
        p.experience = _personal(msg.sender, FHE.select(win, FHE.add(FHE.asEuint16(p.health), 97), p.experience));
        p.nextLevel = _personal(msg.sender, FHE.select(win, FHE.asEuint16(2), p.nextLevel));
        p.cargo = _personal(msg.sender, FHE.and(p.cargo, FHE.not(win)));
    }

    function _step(address owner, uint64 nonce, Room from, Room to) private returns (Player storage p) {
        p = players[owner];
        if (p.room != from || p.nonce != nonce) revert WrongStep();
        ++p.nonce;
        p.room = to;
    }

    function _input(address owner, externalEuint8 value, bytes calldata proof) private returns (euint8) {
        bytes32 handle = externalEuint8.unwrap(value);
        if (proof.length == 0 || consumed[handle]) revert InvalidInput();
        consumed[handle] = true;
        // Same executor and type as fromExternal, but proof belongs to the
        // authenticated player. Never grant the sponsor transient access.
        return euint8.wrap(IFHEVMExecutor(Impl.getCoprocessorConfig().CoprocessorAddress)
            .verifyInput(handle, owner, proof, FheType.Uint8));
    }

    function _encounter(address owner, Player storage p, euint8 choice, ebool hit) private {
        p.eligible = FHE.and(p.eligible, FHE.lt(choice, 4));
        FHE.allowThis(p.eligible);
        // Three starting HP and exactly two possible hits prevent underflow.
        ebool damage = FHE.and(p.eligible, hit);
        p.health = _personal(owner, FHE.sub(p.health, FHE.asEuint8(damage)));
    }

    function _personal(address owner, euint8 value) private returns (euint8) {
        FHE.allowThis(value);
        FHE.allow(value, owner);
        return value;
    }

    function _personal(address owner, euint16 value) private returns (euint16) {
        FHE.allowThis(value);
        FHE.allow(value, owner);
        return value;
    }

    function _personal(address owner, ebool value) private returns (ebool) {
        FHE.allowThis(value);
        FHE.allow(value, owner);
        return value;
    }
}
