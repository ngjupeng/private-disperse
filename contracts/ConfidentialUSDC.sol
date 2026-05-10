// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Minimal confidential ERC20-like token for the Private Disperse demo.
/// @notice Balances are stored as FHE-encrypted euint64 handles. Public mint is
///         enabled so bounty reviewers can faucet themselves. Operator pattern
///         mirrors ERC-7984 so PrivateDisperse can pull transfers on behalf of
///         the sender within a bounded time window.
contract ConfidentialUSDC is ZamaEthereumConfig {
    string public constant name = "Confidential USDC";
    string public constant symbol = "cUSDC";
    uint8 public constant decimals = 6;

    mapping(address => euint64) private _balances;
    mapping(address => mapping(address => uint48)) public operatorUntil;

    /// @notice Emitted on every transfer. `encAmount` is the ciphertext handle
    ///         of the transferred amount — only `from`, `to`, and addresses
    ///         they delegate to can decrypt it via the Zama relayer. Kept in
    ///         the event log so historical transfers remain auditable forever.
    event Transfer(address indexed from, address indexed to, bytes32 encAmount);
    event OperatorSet(address indexed owner, address indexed operator, uint48 until);
    event Mint(address indexed to, uint64 publicAmount);

    /// @notice Demo faucet. Mints `amount` tokens to `to`. The amount is public
    ///         on mint only, so reviewers can seed balances; all subsequent
    ///         transfers hide amounts.
    function mint(address to, uint64 amount) external {
        euint64 encAmt = FHE.asEuint64(amount);
        _balances[to] = FHE.add(_balances[to], encAmt);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[to], to);
        emit Mint(to, amount);
    }

    function balanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function setOperator(address operator, uint48 until) external {
        operatorUntil[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    function isOperator(address owner, address operator) public view returns (bool) {
        return operatorUntil[owner][operator] >= block.timestamp;
    }

    function confidentialTransfer(
        address to,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        euint64 amount = FHE.fromExternal(encAmount, inputProof);
        return _transfer(msg.sender, to, amount);
    }

    /// @notice Pull-transfer used by operators (e.g. PrivateDisperse). The
    ///         caller must be `from` or an active operator for `from`. The
    ///         `amount` handle must already be allowed for this contract.
    function confidentialTransferFrom(
        address from,
        address to,
        euint64 amount
    ) external returns (euint64) {
        require(msg.sender == from || isOperator(from, msg.sender), "not authorized");
        return _transfer(from, to, amount);
    }

    /// @dev Transfers `amount` from `from` to `to`, capped at `from`'s current
    ///      balance. If `amount` exceeds the balance, zero is moved. This keeps
    ///      the transfer silent and avoids leaking balance info via reverts.
    function _transfer(address from, address to, euint64 amount) internal returns (euint64 actualAmount) {
        euint64 fromBal = _balances[from];
        ebool ok = FHE.le(amount, fromBal);
        actualAmount = FHE.select(ok, amount, FHE.asEuint64(0));

        _balances[from] = FHE.sub(fromBal, actualAmount);
        _balances[to] = FHE.add(_balances[to], actualAmount);

        FHE.allowThis(_balances[from]);
        FHE.allow(_balances[from], from);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[to], to);
        FHE.allowThis(actualAmount);
        FHE.allow(actualAmount, from);
        FHE.allow(actualAmount, to);

        emit Transfer(from, to, euint64.unwrap(actualAmount));
    }
}
