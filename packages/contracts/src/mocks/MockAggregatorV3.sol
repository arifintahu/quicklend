// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";

import { IAggregatorV3 } from "../interfaces/IAggregatorV3.sol";

/**
 * @title MockAggregatorV3
 * @notice Owner-controlled Chainlink-compatible feed for local chains and testnets without a real feed.
 * @dev With `autoFresh` the feed reports `updatedAt = block.timestamp`, so a local chain left running
 *      does not trip the oracle staleness check. Never use on a chain holding real value.
 */
contract MockAggregatorV3 is IAggregatorV3, Ownable {
    uint8 public immutable override decimals;
    string public override description;
    bool public autoFresh;

    int256 private _answer;
    uint256 private _updatedAt;
    uint80 private _roundId;

    event AnswerUpdated(int256 answer, uint80 roundId, uint256 updatedAt);

    constructor(
        address initialOwner,
        uint8 decimals_,
        string memory description_,
        int256 initialAnswer,
        bool autoFresh_
    ) Ownable(initialOwner) {
        decimals = decimals_;
        description = description_;
        autoFresh = autoFresh_;
        _setAnswer(initialAnswer, block.timestamp);
    }

    function setAnswer(int256 answer) external onlyOwner {
        _setAnswer(answer, block.timestamp);
    }

    /// @dev Test helper to simulate stale or future-dated rounds.
    function setRound(int256 answer, uint256 updatedAt) external onlyOwner {
        _setAnswer(answer, updatedAt);
    }

    function setAutoFresh(bool enabled) external onlyOwner {
        autoFresh = enabled;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        uint256 updatedAt = autoFresh ? block.timestamp : _updatedAt;
        return (_roundId, _answer, updatedAt, updatedAt, _roundId);
    }

    function _setAnswer(int256 answer, uint256 updatedAt) internal {
        _roundId++;
        _answer = answer;
        _updatedAt = updatedAt;
        emit AnswerUpdated(answer, _roundId, updatedAt);
    }
}
