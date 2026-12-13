CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"tx_hash" varchar(66) NOT NULL,
	"block_number" bigint NOT NULL,
	"log_index" integer NOT NULL,
	"event_name" varchar(50) NOT NULL,
	"user_address" varchar(42),
	"asset" varchar(42),
	"amount" numeric(78, 0),
	"data" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "indexer_state" (
	"id" serial PRIMARY KEY NOT NULL,
	"chain_id" integer NOT NULL,
	"last_processed_block" bigint NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "indexer_state_chain_id_unique" UNIQUE("chain_id")
);
--> statement-breakpoint
CREATE TABLE "liquidation_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"tx_hash" varchar(66) NOT NULL,
	"liquidator" varchar(42) NOT NULL,
	"user_liquidated" varchar(42) NOT NULL,
	"collateral_asset" varchar(42) NOT NULL,
	"debt_asset" varchar(42) NOT NULL,
	"debt_covered" numeric(78, 0),
	"collateral_seized" numeric(78, 0),
	"profit_usd" numeric(30, 18),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "market_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"asset" varchar(42) NOT NULL,
	"symbol" varchar(20),
	"total_supplied" numeric(78, 0),
	"total_borrowed" numeric(78, 0),
	"supply_rate" numeric(20, 18),
	"borrow_rate" numeric(20, 18),
	"utilization" numeric(20, 18),
	"price_usd" numeric(30, 18),
	"snapshot_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_address" varchar(42) NOT NULL,
	"telegram_chat_id" varchar(50),
	"email" varchar(255),
	"health_factor_threshold" numeric(5, 2) DEFAULT '1.2',
	"enable_liquidation_alerts" boolean DEFAULT true,
	"enable_supply_borrow_alerts" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "notification_preferences_user_address_unique" UNIQUE("user_address")
);
--> statement-breakpoint
CREATE TABLE "user_positions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_address" varchar(42) NOT NULL,
	"asset" varchar(42) NOT NULL,
	"symbol" varchar(20),
	"supplied_balance" numeric(78, 0) DEFAULT '0',
	"borrowed_balance" numeric(78, 0) DEFAULT '0',
	"is_collateral" boolean DEFAULT true,
	"health_factor" numeric(20, 18),
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "events_user_idx" ON "events" USING btree ("user_address");--> statement-breakpoint
CREATE INDEX "events_asset_idx" ON "events" USING btree ("asset");--> statement-breakpoint
CREATE INDEX "events_block_idx" ON "events" USING btree ("block_number");--> statement-breakpoint
CREATE INDEX "events_name_idx" ON "events" USING btree ("event_name");--> statement-breakpoint
CREATE INDEX "liquidations_user_idx" ON "liquidation_logs" USING btree ("user_liquidated");--> statement-breakpoint
CREATE INDEX "liquidations_time_idx" ON "liquidation_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "snapshots_asset_idx" ON "market_snapshots" USING btree ("asset");--> statement-breakpoint
CREATE INDEX "snapshots_time_idx" ON "market_snapshots" USING btree ("snapshot_at");--> statement-breakpoint
CREATE INDEX "positions_user_idx" ON "user_positions" USING btree ("user_address");--> statement-breakpoint
CREATE INDEX "positions_asset_idx" ON "user_positions" USING btree ("asset");