import { pgTable, serial, timestamp, index, pgPolicy, uuid, text, integer, jsonb, foreignKey } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const healthCheck = pgTable("health_check", {
	id: serial().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

export const scripts = pgTable("scripts", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	title: text().notNull(),
	theme: text().notNull(),
	description: text().notNull(),
	category: text().notNull(),
	totalDuration: integer("total_duration").notNull(),
	tags: jsonb().notNull(),
	scenes: jsonb().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_scripts_category").using("btree", table.category.asc().nullsLast().op("text_ops")),
	index("idx_scripts_created_at").using("btree", table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_scripts_title").using("btree", table.title.asc().nullsLast().op("text_ops")),
	index("scripts_created_at_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	pgPolicy("Allow all access to scripts", { as: "permissive", for: "all", to: ["public"], using: sql`true`, withCheck: sql`true`  }),
]);

export const chatHistories = pgTable("chat_histories", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	scriptId: uuid("script_id").notNull(),
	page: text().notNull(),
	messages: jsonb().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("chat_histories_created_at_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	index("chat_histories_page_idx").using("btree", table.page.asc().nullsLast().op("text_ops")),
	index("chat_histories_script_id_idx").using("btree", table.scriptId.asc().nullsLast().op("uuid_ops")),
	index("idx_chat_histories_page").using("btree", table.page.asc().nullsLast().op("text_ops")),
	index("idx_chat_histories_script_id").using("btree", table.scriptId.asc().nullsLast().op("uuid_ops")),
	index("idx_chat_histories_updated_at").using("btree", table.updatedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.scriptId],
			foreignColumns: [scripts.id],
			name: "chat_histories_script_id_scripts_id_fk"
		}).onDelete("cascade"),
	pgPolicy("Allow all access to chat_histories", { as: "permissive", for: "all", to: ["public"], using: sql`true`, withCheck: sql`true`  }),
]);

export const scriptHistory = pgTable("script_history", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	title: text().notNull(),
	theme: text().notNull(),
	script: jsonb().notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
}, (table) => [
	index("idx_script_history_updated_at").using("btree", table.updatedAt.desc().nullsFirst().op("timestamptz_ops")),
	index("idx_script_history_created_at").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
]);
