// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IConfidentialToken {
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64);
}

/// @title PrivateDisperse
/// @notice Batch confidential transfers. Same UX as disperse.app, but the
///         amounts are encrypted end-to-end: the sender encrypts every amount
///         client-side with the Zama relayer SDK, and only the sender and each
///         recipient can ever decrypt their own row.
/// @dev The sender must first call `token.setOperator(privateDisperse, until)`
///      so this contract can pull on their behalf. All amount handles are
///      decoded from one packed `inputProof`, so clients submit a single proof
///      regardless of recipient count.
contract PrivateDisperse is ZamaEthereumConfig {
    event Dispersed(address indexed sender, address indexed token, uint256 count);

    error LengthMismatch();
    error EmptyRecipients();

    function disperse(
        IConfidentialToken token,
        address[] calldata recipients,
        externalEuint64[] calldata encAmounts,
        bytes calldata inputProof
    ) external {
        uint256 n = recipients.length;
        if (n == 0) revert EmptyRecipients();
        if (n != encAmounts.length) revert LengthMismatch();

        for (uint256 i = 0; i < n; i++) {
            euint64 amt = FHE.fromExternal(encAmounts[i], inputProof);
            FHE.allowTransient(amt, address(token));
            token.confidentialTransferFrom(msg.sender, recipients[i], amt);
        }

        emit Dispersed(msg.sender, address(token), n);
    }
}
