// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Ownable2Step } from "@openzeppelin/contracts/access/Ownable2Step.sol";

import { IPriceOracle } from "../interfaces/IPriceOracle.sol";
import { IAggregatorV3 } from "../interfaces/IAggregatorV3.sol";

/**
 * @title ChainlinkPriceOracle
 * @notice USD prices (WAD) from Chainlink AggregatorV3 feeds with staleness, sign and
 *         L2 sequencer-uptime checks.
 * @dev Feeds are write-once: an asset's feed cannot be replaced after it is set. Changing a
 *      price source means deploying a new oracle and swapping it through the LendingPool's
 *      48h oracle timelock, so users always get notice before the price source changes.
 */
contract ChainlinkPriceOracle is IPriceOracle, Ownable2Step {
    struct FeedConfig {
        IAggregatorV3 feed;
        uint32 heartbeat; // max seconds between updates before the price counts as stale
        uint8 decimals;
    }

    /// @notice Time after the sequencer comes back up during which prices are rejected.
    uint256 public constant SEQUENCER_GRACE_PERIOD = 1 hours;
    uint256 public constant MIN_HEARTBEAT = 60;
    uint256 public constant MAX_HEARTBEAT = 7 days;

    /// @notice Chainlink L2 sequencer uptime feed; address(0) disables the check (L1s, testnets without one).
    IAggregatorV3 public immutable SEQUENCER_UPTIME_FEED;

    mapping(address asset => FeedConfig) public feeds;

    event FeedSet(address indexed asset, address indexed feed, uint32 heartbeat);

    error ZeroAddress();
    error FeedAlreadySet();
    error FeedNotSet();
    error InvalidHeartbeat();
    error InvalidFeedDecimals();
    error InvalidPrice();
    error StalePrice();
    error SequencerDown();
    error SequencerGracePeriod();

    constructor(address initialOwner, address sequencerUptimeFeed) Ownable(initialOwner) {
        SEQUENCER_UPTIME_FEED = IAggregatorV3(sequencerUptimeFeed);
    }

    /**
     * @notice Registers the price feed for an asset. Write-once.
     * @param asset The asset priced by the feed.
     * @param feed The Chainlink aggregator (asset / USD).
     * @param heartbeat Maximum age in seconds of a usable answer.
     */
    function setFeed(address asset, address feed, uint32 heartbeat) external onlyOwner {
        if (asset == address(0) || feed == address(0)) revert ZeroAddress();
        if (address(feeds[asset].feed) != address(0)) revert FeedAlreadySet();
        if (heartbeat < MIN_HEARTBEAT || heartbeat > MAX_HEARTBEAT) revert InvalidHeartbeat();

        uint8 feedDecimals = IAggregatorV3(feed).decimals();
        if (feedDecimals > 18) revert InvalidFeedDecimals();

        feeds[asset] = FeedConfig({ feed: IAggregatorV3(feed), heartbeat: heartbeat, decimals: feedDecimals });
        emit FeedSet(asset, feed, heartbeat);

        // Fail at configuration time rather than on the first user action.
        getAssetPrice(asset);
    }

    /// @inheritdoc IPriceOracle
    function getAssetPrice(address asset) public view returns (uint256) {
        FeedConfig memory cfg = feeds[asset];
        if (address(cfg.feed) == address(0)) revert FeedNotSet();

        _checkSequencer();

        (, int256 answer,, uint256 updatedAt,) = cfg.feed.latestRoundData();
        if (answer <= 0) revert InvalidPrice();
        if (updatedAt == 0 || updatedAt > block.timestamp) revert StalePrice();
        if (block.timestamp - updatedAt > cfg.heartbeat) revert StalePrice();

        // casting to uint256 is safe because answer > 0 was checked above
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint256(answer) * 10 ** (18 - cfg.decimals);
    }

    function _checkSequencer() internal view {
        if (address(SEQUENCER_UPTIME_FEED) == address(0)) return;
        (, int256 status, uint256 startedAt,,) = SEQUENCER_UPTIME_FEED.latestRoundData();
        // status: 0 = up, 1 = down
        if (status != 0) revert SequencerDown();
        if (startedAt == 0 || block.timestamp - startedAt <= SEQUENCER_GRACE_PERIOD) revert SequencerGracePeriod();
    }
}
